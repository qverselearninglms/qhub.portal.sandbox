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
 * The cap's start is persisted (see ./store, `readSessionStart`) rather than
 * held in this hook's refs, so a reload or a shell remount resumes the existing
 * cap instead of granting a fresh eight hours. The authoritative cap is still
 * the server's — a signed `sat` claim carried across every refresh rotation —
 * and this is the courtesy that signs the tab out before the API has to refuse
 * it.
 *
 * One limit worth naming: the stamp is cleared where this hook can see a session
 * end — either expiry, `sxNow`, `signOutEverywhere`. A shell whose own Sign out
 * tears down its tokens without calling `signOutEverywhere` leaves the stamp
 * behind, and the next sign-in in that browser inherits the last session's cap.
 * Route every shell's sign-out through `signOutEverywhere`; it is what makes the
 * ruling's "a sign-out in one tab signs out every tab" true as well.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { readSessionDrafts } from "./drafts"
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
  sessionPolicy,
  sessionTick,
  SESSION_WARNING_SECONDS,
  sessionWarningBody,
} from "./policy"
import {
  clearSessionEnd,
  clearSessionStart,
  readSessionEnd,
  readSessionStart,
  sameSessionAccount,
  type SessionEndRecord,
  sessionDrafts,
  takeSessionEnd,
  writeSessionEnd,
  writeSessionStart,
} from "./store"

/** The two message types the channel carries, as the canvas posts them. */
type SessionMessage =
  | { readonly t: "act"; readonly at: number }
  | { readonly t: "out"; readonly reason: SessionEndReason | null }

/** Drawn: the five listeners, on `window`, passive. MI:4981-4984. */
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
  const { app, authed, enabled = true } = options
  const policy = sessionPolicy(app)

  const engineRef = useRef<SessionEngine>(idleSession())
  const channelRef = useRef<BroadcastChannel | null>(null)
  const throttleRef = useRef(0)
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
      const mine = sessionDrafts({
        ...readSessionDrafts(app),
        ...latest.current.drafts,
      })
      // The union is over ONE person's tabs. Two tabs of this app signed in as
      // two different accounts — a registrar's and a bursar's on one registry
      // PC — is the case the account exists for, and in it neither one's
      // half-typed words join a record kept under the other's name. The record
      // belongs to whoever wrote it first, so this tab contributes nothing to
      // somebody else's and inherits nothing from it.
      const drafts = sameSessionAccount(first?.account, account)
        ? { ...(first?.drafts ?? {}), ...mine }
        : (first?.drafts ?? {})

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

      if (broadcast) post({ t: "out", reason })
      latest.current.onEnd(reason)
    },
    [app, post]
  )

  const signOutEverywhere = useCallback(() => {
    engineRef.current = endSession(null)
    setSecondsLeft(null)
    clearSessionEnd(app)
    clearSessionStart(app)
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

    if (engineRef.current.signedInAt !== null) return

    const now = Date.now()
    // Only a capped app has a start worth keeping; the student app has no cap.
    const stored = policy.capHours ? readSessionStart(app) : null
    const startedAt = stored !== null && stored <= now ? stored : now
    if (policy.capHours && startedAt !== stored) {
      writeSessionStart(app, startedAt)
    }

    engineRef.current = armSession(now, startedAt)
    throttleRef.current = now

    const kept = takeSessionEnd(app)
    if (kept) latest.current.onRestore?.(kept)
  }, [app, authed, enabled, policy])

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

          engineRef.current = endSession(null)
          setSecondsLeft(null)
          clearSessionEnd(app)
          clearSessionStart(app)
          latest.current.onEnd(null)
        }
      }
    }

    // The student app arms neither rule, so it binds no listeners and runs no
    // ticker — it keeps only the channel, for cross-tab sign-out.
    const armed = sessionArms(policy)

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

    if (armed) {
      for (const event of ACTIVITY_EVENTS) {
        window.addEventListener(event, bump, { passive: true })
      }
    }

    const ticker = armed ? window.setInterval(settle, 1000) : null

    return () => {
      if (armed) {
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
  }, [app, enabled, expire, policy, post])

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
