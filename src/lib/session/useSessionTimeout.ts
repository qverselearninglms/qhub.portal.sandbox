"use client"

/**
 * The session engine, as one hook the three shells mount.
 *
 * Design of record: bundle 46 README §"Bundle 72 (session engine — built in all
 * three canvases)" — "`sxVals` in each canvas; port it as a hook". This is that
 * port. The rules themselves live in ./policy, pure and clock-injected; what is
 * here is only the browser plumbing the ruling names: the activity listeners
 * and their one-second throttle, the per-app broadcast channel that carries
 * activity and sign-out across tabs, and the one-second ticker.
 *
 * It returns the canvas's own value names, so the lifted components bind to
 * what they were drawn against: `sxWarnOn`, `sxLeft`, `sxBody`, `sxStay`,
 * `sxNow`.
 *
 * Five things the canvas gets away with and this does not:
 *
 *  1. The canvas binds its listeners once behind a `_sxBound` flag and never
 *     unbinds; both of its intervals run forever. Here everything is undone on
 *     unmount, so React StrictMode's double-invoke cannot leave two tickers
 *     racing on one cap — which in the route-based console would expire a
 *     session early.
 *  2. `BroadcastChannel` and `localStorage` are both guarded. With site data
 *     blocked, or in a private window, the engine degrades to same-tab-only
 *     rather than throwing.
 *  3. Drafts are enumerated rather than matched: handed in by the shell, or
 *     registered by the composer that holds them (./drafts). The canvas's
 *     regex over all component state has nothing to run against in production.
 *  4. Session start is reset on sign-out as well as sign-in. The canvas's
 *     avatar/header sign-out leaves `_sxAt` stamped, so the NEXT session in
 *     that tab would measure its cap from the first sign-in.
 *  5. A sign-out arriving over the channel is not re-broadcast, so two tabs
 *     cannot bounce the message between them.
 *
 * The session start is persisted (see ./store, `readSessionStart`) rather than
 * held in this hook's refs, so a reload or a shell remount resumes the existing
 * clock instead of granting a fresh eight hours — or, on the student app, a
 * fresh thirty days. The authority for both is still the server's: a signed
 * `sat` claim carried across every refresh rotation, and a refresh token whose
 * own lifetime is the 30 days. This is the courtesy that signs the tab out, and
 * names the reason, before the API has to refuse it.
 *
 * One limit worth naming: the stamp is cleared where this hook can see a session
 * end — either expiry, `sxNow`, `signOutEverywhere`. A shell whose own Sign out
 * tears down its tokens without calling `signOutEverywhere` leaves the stamp
 * behind, and the next sign-in in that browser inherits the last session's cap.
 * Route every shell's sign-out through `signOutEverywhere`; it is what makes the
 * ruling's "a sign-out in one tab signs out every tab" true as well.
 *
 * The open composers are written down too, once a second and only when they have
 * changed (bundle 47 README §"Bundle 73", `{KEY}-drafts`), so what a session was
 * in the middle of typing survives a crash, a closed tab or a reload and not only
 * an expiry. Read back where the expiry snapshot is read back — on the way in,
 * which is also the reload path — merged with it, and account-scoped, since the
 * device is shared. Removed by every teardown: §73's "any sign-out that isn't an
 * expiry removes `{KEY}`, `{KEY}-at` and `{KEY}-drafts`". THREE paths do that in
 * production, not the canvas's two — the two in this hook, marked TEARDOWN 1 and
 * 2 below, plus PlatformShell's forbidden handler, which ends a session without
 * passing through either sign-out.
 *
 * The device is not only `localStorage`. Drafts a restore hands back wait in a
 * MODULE-LEVEL registry (./drafts, `seedSessionDrafts`) until the card that owns
 * them is opened, and nothing unmounts THAT the way a composer's own effect
 * cleanup unmounts the open half. Both shipped shells sign out and in again
 * without a reload, so a restored-but-unclaimed draft would outlive the session
 * it belonged to and be re-persisted under the next account's name — the very
 * leak the account scoping exists to stop, through the helper added to serve it.
 * So every path here that ends a session empties the registry
 * (`resetKeptSessionDrafts`), and the sign-in transition empties it again before
 * it seeds anything: that is the clear that holds however the last session ended,
 * including at a shell this hook never hears from.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import {
  readKeptSessionDrafts,
  readSessionDrafts,
  resetKeptSessionDrafts,
  seedSessionDrafts,
} from "./drafts"
import {
  armSession,
  endSession,
  formatSessionCountdown,
  idleSession,
  noteSessionActivity,
  type SessionApp,
  type SessionEndReason,
  type SessionEngine,
  sessionArms,
  sessionExpiredBody,
  sessionExpiredTitle,
  sessionKeepsStart,
  sessionPolicy,
  sessionTick,
  SESSION_WARNING_SECONDS,
  sessionWarningBody,
  sessionWatchesActivity,
} from "./policy"
import {
  clearSessionEnd,
  clearSessionLiveDrafts,
  clearSessionStart,
  readSessionEnd,
  readSessionLiveDrafts,
  readSessionStart,
  sameSessionAccount,
  sessionDrafts,
  sessionDraftsAreMine,
  type SessionEndRecord,
  takeSessionEnd,
  takeSessionView,
  writeSessionEnd,
  writeSessionView,
  writeSessionLiveDrafts,
  writeSessionStart,
} from "./store"

/** The two message types the channel carries, as the canvas posts them. */
type SessionMessage =
  | { readonly t: "act"; readonly at: number }
  | { readonly t: "out"; readonly reason: SessionEndReason | null }

/** Drawn: the five listeners, on `window`, passive. MI:5010 · IP:2043 · SA:1369. */
const ACTIVITY_EVENTS = [
  "pointerdown",
  "keydown",
  "touchstart",
  "wheel",
  "mousemove",
] as const

export interface SessionTimeoutOptions {
  /** Which app's policy to enforce. */
  readonly app: SessionApp
  /** Whether a session is live right now. */
  readonly authed: boolean
  /** The screen to come back to — a view key or a pathname. */
  readonly view?: string | null
  /** That screen's drawn label, for the banner body. */
  readonly where?: string | null
  /**
   * Open drafts to keep, enumerated by the shell — for a shell that holds its
   * composers' text itself. A composer mounted too deep for the shell to see
   * registers its own instead (./drafts, `useSessionDraft`), and both are kept:
   * these win on a key collision, being the more specific of the two.
   */
  readonly drafts?: Record<string, string>
  /**
   * WHO is signed in — the account's own id, written into the record so a
   * reader can tell whether the drafts it is about to restore are the signing-in
   * account's own (see ./store, `SessionEndRecord.account`).
   *
   * Supplied by a shell that keeps drafts on a device other people sign in on,
   * which the ruling's 60-minute rule says the institution portal is. The shell
   * makes the match at `onRestore`: this hook cannot, because the account that
   * signs in next is not one it is told about until that render.
   */
  readonly account?: string | null
  /**
   * The session ended: tear it down exactly as the shell's own sign-out does.
   * `reason` is null when this was a deliberate sign-out in another tab, which
   * leaves no banner behind.
   */
  readonly onEnd: (reason: SessionEndReason | null) => void
  /** Signing in after an expiry: the view and drafts that were kept. */
  readonly onRestore?: (record: SessionEndRecord) => void
  /** Off entirely — for tests and for surfaces with no session to govern. */
  readonly enabled?: boolean
}

export interface SessionTimeoutVals {
  /** Whether the warning modal is up. */
  readonly sxWarnOn: boolean
  /** The countdown as drawn: "2:00" down to "0:00". */
  readonly sxLeft: string
  /** The warning body, naming the policy and the why. */
  readonly sxBody: string
  /** "Stay signed in" — and any activity does the same. */
  readonly sxStay: () => void
  /** "Sign out now" — ends this session everywhere, keeping nothing. */
  readonly sxNow: () => void
  /**
   * For the shell's own Sign out control: ends the session in every other tab
   * of this app and keeps nothing. The caller's existing handler still does
   * its own teardown, so this does not call `onEnd`.
   */
  readonly signOutEverywhere: () => void
}

export function useSessionTimeout(
  options: SessionTimeoutOptions
): SessionTimeoutVals {
  const { account = null, app, authed, enabled = true } = options
  const policy = sessionPolicy(app)

  const engineRef = useRef<SessionEngine>(idleSession())
  const channelRef = useRef<BroadcastChannel | null>(null)
  const throttleRef = useRef(0)
  /**
   * What the live autosave last wrote, as its own JSON — the canvas's `_sxDr`
   * (MI:5026 · IP:2059 · SA:1385). The ruling is "written … when they change",
   * and a composer changes on every keystroke while the ticker runs once a
   * second, so without this the key would be re-serialised and re-written every
   * second of every session whether or not a character had been typed.
   *
   * Empty string means "nothing written down". It is reset to that in exactly
   * ONE place — the sign-in transition below — and that is enough rather than
   * thrifty: the autosave only runs against an ARMED engine, and the only thing
   * that arms one is that same transition. So a second session in this tab
   * always starts with an empty ref, and its identical first draft is written
   * down instead of being read as unchanged since the last session's.
   */
  const savedDraftsRef = useRef("")
  /**
   * Whether the live-draft restore has been DECIDED for this session.
   *
   * Not "has run": deciding needs an account, and a shell may resolve one a
   * commit later than it flips `authed`. Until it does the stored words can be
   * neither handed back — they cannot be shown to be this person's — nor thrown
   * away, since they may well be. So the restore is RETRIED: the sign-in effect
   * re-runs on every change of `account` until this reads true.
   */
  const liveRestoredRef = useRef(false)
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null)

  // The ticker and the channel handler run outside React's render, so they
  // read the newest view, label, drafts and callbacks through a ref. Synced in
  // an effect, not during render, and declared FIRST so every effect below it
  // sees the current options.
  const latest = useRef(options)
  useEffect(() => {
    latest.current = options
  })

  const post = useCallback((message: SessionMessage) => {
    const channel = channelRef.current
    if (!channel) return

    try {
      channel.postMessage(message)
    } catch {
      // A closed or unavailable channel is same-tab-only, not a failure.
    }
  }, [])

  /**
   * Every draft this device is keeping, from the three places they live: the
   * ones a restore seeded and no composer has claimed yet, the ones open in this
   * tab, and the ones a shell enumerated itself. The shell's win a collision,
   * being the most specific of the three, and a restored-but-unclaimed draft
   * loses to the composer that has since claimed it.
   *
   * One function because the expiry snapshot and the live autosave must not
   * disagree about what "open drafts are kept on this device" covers: the
   * autosave removes `{KEY}-drafts` at the moment the expiry writes `{KEY}`, so
   * anything the two sets differed by would be words that existed in the key
   * being deleted and not in the one replacing it.
   *
   * The kept half is the one with no owner to close it, so this hook closes it:
   * every session boundary below empties the registry, and without that a draft
   * restored and never claimed would still be here — and still be gathered by
   * this function — for the NEXT account's autosave to write down as theirs.
   */
  const openDrafts = useCallback(
    () =>
      sessionDrafts({
        ...readKeptSessionDrafts(app),
        ...readSessionDrafts(app),
        ...latest.current.drafts,
      }),
    [app]
  )

  /**
   * The live autosave: §73's "every tick (1s), open composer drafts … are
   * written to `{KEY}-drafts` when they change and removed when empty — so a
   * crash, closed tab or reload keeps them, not only an expiry."
   *
   * FAILS CLOSED when the shell cannot say whose words these are. The key is
   * scoped to an account because the device is shared (./store,
   * `SessionLiveDrafts`), and a record nobody signed could never be restored
   * under that rule — so rather than write words that will never be handed back,
   * nothing is written at all, and anything written earlier in this session goes.
   * The console is the shell this describes today: it passes no `account`, so it
   * keeps no live drafts. Closing that is the console's own line to add, not a
   * reason to keep unattributable text on a staff machine.
   */
  const autosave = useCallback(() => {
    const account = latest.current.account ?? null

    // Answered BEFORE the drafts are gathered, not after. This runs once a
    // second for the whole of a session — twelve hours of them on the portal,
    // thirty days of them on the student app — and gathering three objects and
    // serialising them only to throw the result away is work done every second
    // of every session a shell names no account for.
    if (account === null) {
      if (savedDraftsRef.current === "") return

      savedDraftsRef.current = ""
      clearSessionLiveDrafts(app)

      return
    }

    const drafts = openDrafts()
    const next = JSON.stringify(drafts)
    if (next === savedDraftsRef.current) return

    // An empty set REMOVES the key, which is the ruled "removed when empty" and
    // is there so text somebody deliberately cleared does not come back. But
    // only once this session has written something down: before that the key
    // holds what the LAST run of this app left, and this session having no
    // composer open yet is not the same fact as a composer having been cleared.
    //
    // Without this, the first tick after arming would serialise "{}" and delete
    // words the restore had declined to hand over — a shell whose account
    // resolves a commit late, or one signing in beside another account's kept
    // words — one second after arming, neither restoring them nor keeping them.
    // `savedDraftsRef` is emptied at arming, so "" is exactly "this session has
    // written nothing".
    if (Object.keys(drafts).length === 0 && savedDraftsRef.current === "") {
      return
    }

    savedDraftsRef.current = next
    // `writeSessionLiveDrafts` removes the key when `drafts` is empty, which is
    // the ruled "removed when empty".
    writeSessionLiveDrafts(app, { account, drafts })
  }, [app, openDrafts])

  /**
   * The live drafts handed back: §73's "Restored on the next sign-in (or on
   * reload) and merged with the expiry snapshot in `{KEY}`."
   *
   * Answers whether the restore is DECIDED, which is what the sign-in effect
   * records. Three outcomes, and the third is the reason this returns anything:
   *
   *  - nothing stored — decided, with nothing to do.
   *  - stored and the account known — decided either way. Seeded on the STRICT
   *    match (./store, `sessionDraftsAreMine`), refused otherwise, and refused
   *    for good. A refusal leaves the words WHERE THEY ARE rather than deleting
   *    them: they are somebody else's, which is the reason they are not handed
   *    over and equally the reason they are not this session's to destroy. The
   *    first thing this account actually types replaces the record anyway.
   *  - stored and the shell cannot yet say whose session this is — NOT decided.
   *    The caller retries on the next `account`. Nothing is restored and,
   *    because the autosave will not remove a key this session never wrote,
   *    nothing is destroyed while we wait.
   *
   * Gated here rather than at the shell because this hook owns the key.
   *
   * Seeded into the registry rather than into the record, and AFTER the shell's
   * own `onRestore`, so the live key wins a collision — it is the later write of
   * the two wherever they can both exist. The canvas falls back from one key to
   * the other (`JSON.parse(getItem(KEY)) || (getItem(DR) ? … : null)`, MI:5018 ·
   * IP:2051 · SA:1377) and the README says merged; merged is strictly better and
   * loses nothing, since the two keys can only differ by words one of them does
   * not have. Both existing at once means the `{KEY}` was written by
   * `noteRefusedRefresh` (lib/auth/backendAuth) from a background rotation while
   * the session was still live and typing, which is strictly earlier — and that
   * path writes `drafts: {}`, so in practice there is nothing there to beat.
   *
   * The key is NOT consumed. `{KEY}` is, because restoring a screen twice would
   * be wrong; this is the crash net, and a reload between the seed and the moment
   * the owning card is opened must find it still there. The autosave keeps it
   * true from the next tick on — `openDrafts` counts what was seeded and not yet
   * claimed for exactly that reason — and the teardowns are what take it away.
   */
  const restoreLiveDrafts = useCallback(
    (signedInAs: string | null): boolean => {
      const live = readSessionLiveDrafts(app)
      if (!live) return true

      if (signedInAs === null) return false

      if (sessionDraftsAreMine(live.account, signedInAs)) {
        seedSessionDrafts(app, live.drafts)
      }

      return true
    },
    [app]
  )

  /**
   * The session ends, here or because another tab said so.
   *
   * The record is MERGED, not replaced, because every tab of the app runs this:
   * the one whose ticker reached the deadline, and then every tab that hears its
   * `{t:"out"}`. They all reach the deadline in the same second — they share
   * `lastActivityAt` — so a plain write would leave whichever tab ran last, and
   * the others' drafts would be silently dropped while the banner still promises
   * "open drafts are kept on this device." Multi-tab is the ruling's central
   * case, not an edge: a shared registry PC with the portal open twice.
   *
   * So the FIRST writer — the tab that actually reached its deadline — keeps the
   * `view`, `where`, `at` and `reason`, since that is the screen the user was
   * last on and returning them to a sibling tab's screen with a sibling tab's
   * draft keys would be its own bug. Only the drafts union.
   *
   * But that deference is scoped to a record that NAMES A SCREEN, because only
   * a tab that reached its own deadline can write one: `view` is the shell's
   * current path. A record without one was written by something that knew why
   * the session was refused and nothing about where the person was — today
   * that is `performPlatformRefresh`, which reads the server's refusal code on
   * a failed rotation and cannot see the console at all. Deferring to THAT
   * would title the banner with a network blip's reason and, having no view,
   * silently drop the ruling's "after sign-in the app RETURNS to that screen".
   * So a view-less record hands over its drafts and nothing else.
   *
   * Drafts come from two places: whatever the shell enumerated in its options,
   * and the composers that registered their own (./drafts). The console's live
   * in dialogs the shell cannot see, so the registry is the half that makes the
   * warning's "open drafts are kept on this device" true there.
   */
  const expire = useCallback(
    (reason: SessionEndReason, broadcast: boolean) => {
      engineRef.current = endSession(reason)
      setSecondsLeft(null)
      clearSessionStart(app)

      const first = readSessionEnd(app)
      const account = latest.current.account ?? null
      const mine = openDrafts()
      // The union is over ONE person's tabs. Two tabs of this app signed in as
      // two different accounts — a registrar's and a bursar's on one registry
      // PC — is the case the account exists for, and in it neither one's
      // half-typed words join a record kept under the other's name. The record
      // belongs to whoever wrote it first, so this tab contributes nothing to
      // somebody else's and inherits nothing from it.
      const drafts = sameSessionAccount(first?.account, account)
        ? { ...(first?.drafts ?? {}), ...mine }
        : (first?.drafts ?? {})

      // THIS TAB'S OWN SCREEN, before the shared record — which keeps the
      // first view written, so a tab that expires second would otherwise be
      // restored to another tab's screen. See `writeSessionView` for the
      // report that prompted this.
      writeSessionView(
        app,
        latest.current.view ?? null,
        latest.current.where ?? null
      )

      writeSessionEnd(
        app,
        first && first.view
          ? { ...first, drafts }
          : {
              view: latest.current.view ?? null,
              drafts,
              at: Date.now(),
              reason,
              where: latest.current.where ?? null,
              // Only when there is one: an absent account has to stay absent,
              // which is what makes the restore side's match fail closed.
              ...(account === null ? {} : { account }),
            }
      )

      // The words are in `{KEY}` now, so the key that was holding them a second
      // at a time goes — as the canvas's own `expire` does (`removeItem(AT);
      // removeItem(DR)`, MI:5000 · IP:2033 · SA:1359). It is also what makes the
      // merge on the way back in unambiguous, since it means a session that
      // ENDED leaves one key or the other and not both.
      clearSessionLiveDrafts(app)
      // And the in-memory half on the same argument. The words were gathered
      // into `{KEY}` a statement ago, where the next sign-in reads them back
      // through the account gate; left in the registry they would be read back
      // around it, since nothing else unmounts a restored-but-unclaimed draft.
      resetKeptSessionDrafts(app)

      if (broadcast) post({ t: "out", reason })
      latest.current.onEnd(reason)
    },
    [app, openDrafts, post]
  )

  /**
   * TEARDOWN 1 of 3. §73: "any sign-out that isn't an expiry removes `{KEY}`,
   * `{KEY}-at` and `{KEY}-drafts`." This is the path `sxNow` and every shell's
   * own Sign out control take.
   */
  const signOutEverywhere = useCallback(() => {
    engineRef.current = endSession(null)
    setSecondsLeft(null)
    clearSessionEnd(app)
    clearSessionStart(app)
    clearSessionLiveDrafts(app)
    // Including the words held only in memory. A deliberate sign-out keeps
    // nothing, and a tab left sitting on the sign-in card must not still be
    // holding the last person's half-typed reply for the next one to inherit.
    resetKeptSessionDrafts(app)
    post({ t: "out", reason: null })
  }, [app, post])

  const sxNow = useCallback(() => {
    signOutEverywhere()
    latest.current.onEnd(null)
  }, [signOutEverywhere])

  const sxStay = useCallback(() => {
    const now = Date.now()
    throttleRef.current = now
    engineRef.current = noteSessionActivity(engineRef.current, now)
    setSecondsLeft(null)
    // Other tabs showing the same warning drop it too — the canvas relies on
    // the pointerdown that pressed the button to do this; saying it outright
    // means a keyboard press dismisses them as well.
    post({ t: "act", at: now })
  }, [post])

  /**
   * Sign-in stamps the session start the cap is measured from and restores
   * whatever the last expiry kept; sign-out clears it. Both directions, which
   * is the fix for the canvas's stale `_sxAt`.
   *
   * The stamp is persisted, and a persisted one is adopted rather than
   * overwritten, because this effect runs on every MOUNT — and a mount is not a
   * sign-in. A reload, a hard navigation, or a shell that remounts on a route
   * change would each stamp a new start and hand out a fresh eight hours, which
   * is the cap not being enforced at all. The ruling measures it from sign-in.
   *
   * A stamp in the future is discarded: a clock moved backwards must not push
   * the cap out of reach. A stamp already past the cap is NOT discarded — that
   * is the case this exists for, and the next tick signs the tab out.
   *
   * Nothing here touches React state: the warning is reported as
   * `secondsLeft !== null && authed`, so signing out closes it without a
   * second render, and the ticker settles the counter itself.
   *
   * TWO jobs, and only the first is once-per-session. Arming, the stamp and the
   * `{KEY}` restore happen on the transition; the live-draft restore sits outside
   * that block and is retried on every change of `account`, because it is the one
   * thing here that needs to know WHO signed in and a shell may not say so in the
   * same commit. It stops being retried when it is decided, not when it has run.
   */
  useEffect(() => {
    if (!enabled) return

    if (!authed) {
      engineRef.current = idleSession()

      // The stamp is deliberately left alone. Signing in is asynchronous, so a
      // reload's first render is unauthenticated, and clearing here would undo
      // the resume this whole effect exists for. It is cleared where a session
      // actually ends instead — the two expiries and both sign-outs.
      return
    }

    if (engineRef.current.signedInAt === null) {
      const now = Date.now()
      // Every app that measures a rule from sign-in keeps a start: the cap on
      // the console and the portal, the 30-day refresh window on the student
      // app. The student's is the one a reload most easily defeats — 30 days is
      // a great many reloads — so it is written down exactly like the others.
      const keepsStart = sessionKeepsStart(policy)
      const stored = keepsStart ? readSessionStart(app) : null
      const startedAt = stored !== null && stored <= now ? stored : now
      if (keepsStart && startedAt !== stored) {
        writeSessionStart(app, startedAt)
      }

      engineRef.current = armSession(now, startedAt)
      throttleRef.current = now
      // A session writes its own drafts down from scratch, whatever the last one
      // in this tab had got as far as saving.
      savedDraftsRef.current = ""
      liveRestoredRef.current = false

      /*
       * THE CLEAR THAT HOLDS WHATEVER ENDED THE LAST SESSION.
       *
       * The kept-drafts registry is module state, so it is per PAGE INSTANCE and
       * not per session — and both shipped shells sign out in place, without a
       * reload: the portal drops `role`/`meId`, /learn drops `session`. So a
       * draft a restore handed back and no composer ever claimed is still sitting
       * here when the next person signs in at the same machine, where
       * `openDrafts` would gather it and the autosave would write it down under
       * THEIR account — at which point the strict gate passes, because the record
       * now truthfully names them, and the registrar's half-typed fee amount
       * opens in the bursar's composer. That is the leak the scoping exists to
       * stop, arriving through the helper that serves it.
       *
       * Every session boundary this hook can see empties the registry as it goes.
       * This clear is the one that does not depend on which boundary that was: a
       * session ended at a shell — /learn's 401 handler, the console's MFA
       * refusal — passes through none of them, and a page that reloaded starts
       * with an empty module and loses nothing by clearing it again.
       *
       * BEFORE `takeSessionEnd`, necessarily: what follows seeds this registry.
       */
      resetKeptSessionDrafts(app)

      // THIS TAB'S SCREEN FIRST, AND THE ORDER IS LOAD-BEARING.
      // `takeSessionEnd` clears the shared record through `clearSessionEnd`,
      // which also clears this tab's screen — so "Sign out now keeps nothing"
      // stays true. Reading the record first therefore destroys the very thing
      // the next line wants, which is how this was first written and what the
      // regression test caught.
      const own = takeSessionView(app)
      const kept = takeSessionEnd(app)

      if (kept) {
        latest.current.onRestore?.(
          own ? { ...kept, view: own.view, where: own.where } : kept
        )
      }
    }

    /*
     * And the live autosave, which is the half that makes §73's "a crash, closed
     * tab or reload keeps them, not only an expiry" true. THIS EFFECT IS THE
     * RELOAD PATH as well as the sign-in one: it runs whenever `authed` goes
     * true, and after a reload that is the shell rebuilding a live session from a
     * bearer that outlived the page (/learn's rehydrate, the console's NextAuth
     * cookie) — no expiry happened, so `takeSessionEnd` finds nothing and
     * `{KEY}-drafts` is the only thing left holding the open composers.
     *
     * OUTSIDE the arming block, and with `account` in this effect's deps, because
     * the restore needs something arming does not: a known account. Both shipped
     * shells happen to name theirs in the same commit that flips `authed` — the
     * portal sets `meId` and `role` in one callback, /learn derives `signedIn`
     * and `studentId` from one piece of state — but that is an accident of two
     * call sites, not a property of this hook. A shell that resolves its account
     * a commit later used to have its words refused once and never re-offered.
     * Now the attempt is repeated until it is DECIDED (`restoreLiveDrafts`), and
     * the autosave will not delete a key this session has not written, so the
     * words survive the wait either way.
     */
    if (!liveRestoredRef.current) {
      liveRestoredRef.current = restoreLiveDrafts(account)
    }
  }, [account, app, authed, enabled, policy, restoreLiveDrafts])

  /** Listeners, channel and ticker — created together, undone together. */
  useEffect(() => {
    if (!enabled || typeof window === "undefined") return

    let channel: BroadcastChannel | null = null
    try {
      if (typeof BroadcastChannel !== "undefined") {
        channel = new BroadcastChannel(policy.key)
      }
    } catch {
      channel = null
    }
    channelRef.current = channel

    const settle = () => {
      const tick = sessionTick(engineRef.current, policy, Date.now())
      if (tick.kind === "expired") {
        expire(tick.reason, true)

        return
      }

      // Drawn inside the ticker, after the cap and the refresh-window branches
      // and before the idle one (MI:5026 · IP:2059 · SA:1385). Guarded on a live
      // session: the ticker runs while the shell is mounted, and a signed-out tab
      // has no composer whose text is anybody's to keep.
      if (engineRef.current.signedInAt !== null) autosave()

      setSecondsLeft(tick.kind === "warn" ? tick.secondsLeft : null)
    }

    if (channel) {
      channel.onmessage = (event: MessageEvent<SessionMessage>) => {
        const message = event.data
        if (!message) return

        if (message.t === "act") {
          engineRef.current = noteSessionActivity(engineRef.current, message.at)
          settle()

          return
        }

        if (message.t === "out") {
          // Only a tab with a live session has anything to end, and it never
          // answers with a broadcast of its own.
          if (engineRef.current.signedInAt === null) return

          if (message.reason) {
            expire(message.reason, false)

            return
          }

          // TEARDOWN 2 of 3: a deliberate sign-out in ANOTHER tab. It keeps
          // nothing either — the person pressed Sign out, and which tab they
          // happened to press it in is not something their drafts survive.
          engineRef.current = endSession(null)
          setSecondsLeft(null)
          clearSessionEnd(app)
          clearSessionStart(app)
          clearSessionLiveDrafts(app)
          resetKeptSessionDrafts(app)
          latest.current.onEnd(null)
        }
      }
    }

    // Two separate questions, deliberately. `armed` is whether anything is
    // enforced on a clock, which decides the ticker; `watches` is whether
    // idleness is one of those things, which decides the activity listeners and
    // with them the "Still there?" warning. The student app is the reason they
    // are not one flag: it ticks, because its 30-day refresh window is measured
    // from sign-in, and it watches nothing, because the ruling gives a phone no
    // idle timeout. Collapse them and the student either gets an undrawn idle
    // dialog or gets 30 days nothing enforces.
    const armed = sessionArms(policy)
    const watches = sessionWatchesActivity(policy)

    const bump = () => {
      const now = Date.now()
      if (now - throttleRef.current < 1000) return
      throttleRef.current = now
      engineRef.current = noteSessionActivity(engineRef.current, now)
      post({ t: "act", at: now })
      // Settled here, not left to the next tick. The channel handler settles
      // the moment ANOTHER tab reports activity, so without this the tab you
      // are actually touching is the slowest to dismiss its own warning — up
      // to a second of a countdown still running under your hand, which reads
      // as the dialog ignoring you. The ruling's "any activity also dismisses"
      // means the press you just made, in the tab you made it in.
      settle()
    }

    if (watches) {
      for (const event of ACTIVITY_EVENTS) {
        window.addEventListener(event, bump, { passive: true })
      }
    }

    const ticker = armed ? window.setInterval(settle, 1000) : null

    return () => {
      if (watches) {
        for (const event of ACTIVITY_EVENTS) {
          window.removeEventListener(event, bump)
        }
      }

      if (ticker !== null) window.clearInterval(ticker)

      if (channel) {
        channel.onmessage = null
        try {
          channel.close()
        } catch {
          // Already closed.
        }
      }

      channelRef.current = null
    }
  }, [app, autosave, enabled, expire, policy, post])

  const sxBody = useMemo(() => sessionWarningBody(policy), [policy])

  return {
    sxWarnOn: secondsLeft !== null && authed,
    sxLeft: formatSessionCountdown(secondsLeft ?? SESSION_WARNING_SECONDS),
    sxBody,
    sxStay,
    sxNow,
    signOutEverywhere,
  }
}

export interface SessionEndBannerVals {
  /** Whether the expired banner shows on the sign-in screen. */
  readonly sxExpOn: boolean
  /** "You were signed out after 30 minutes idle" and its siblings. */
  readonly sxExpTitle: string
  /** "Nothing you'd saved was lost. Sign in and you'll land back on …" */
  readonly sxExpBody: string
  /** The record itself, for a caller that needs the screen or the drafts. */
  readonly record: SessionEndRecord | null
}

/**
 * The other half, for the sign-in surface: the banner an ended session leaves.
 *
 * The record is read in an effect rather than during render, because the server
 * renders this page too and `localStorage` does not exist there. So the first
 * paint carries no banner and the second does — which is also true of the
 * canvas, where the banner arrives with a `setState`.
 */
export function useSessionEndBanner(app: SessionApp): SessionEndBannerVals {
  const policy = sessionPolicy(app)
  const [record, setRecord] = useState<SessionEndRecord | null>(null)

  useEffect(() => {
    setRecord(readSessionEnd(app))
  }, [app])

  return {
    sxExpOn: record !== null,
    sxExpTitle: sessionExpiredTitle(policy, record?.reason ?? null),
    sxExpBody: sessionExpiredBody(
      record?.where ?? null,
      record?.reason ?? null
    ),
    record,
  }
}
