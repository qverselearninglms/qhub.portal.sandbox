/**
 * What a session writes down on this device: what an ended one leaves behind,
 * how the server's refusal is named, and where the absolute cap is measured
 * from.
 *
 * Design of record: bundle 46 README §"Bundle 72" — "On expiry: the current
 * view + any open draft are written to localStorage 'qv-sx-{app}'; the sign-in
 * banner names the reason (idle / cap / refresh) and the screen. On the next
 * sign-in the app restores the view and drafts and clears the key. 'Sign out
 * now' clears it (a deliberate sign-out keeps nothing)."
 *
 * Two deliberate departures from the canvas record:
 *
 *  - The canvas writes `{ view, drafts, at }` and keeps the reason and the
 *    screen name in component state, because within one canvas the banner and
 *    the expiry are the same page. In production a server-refused refresh can
 *    land after a full reload, where component state is gone — so `reason` and
 *    `where` are written down too. A strict superset of the drawn shape.
 *  - The canvas collects drafts with a regex over all of its component state
 *    (`/Draft$|^nkTitle$|^nkBody$|^msgDraft$|^tDraft$/`). Production state is
 *    not one bag, and the portal page holds nothing matching that regex at
 *    all, so drafts arrive here already enumerated — by the shell, or by the
 *    composer that registered its own (./drafts). Never a regex over anything:
 *    a field nobody enumerated is a field silently lost while the banner still
 *    promises "with any open draft restored."
 *
 * Every storage access is wrapped, as the canvas wraps its own: in a private
 * window, or with site data blocked, a read can throw or come back empty, and
 * an unguarded read on the restore path would break signing in rather than
 * merely losing a draft.
 */

import { errorCode, errorEnvelope } from "@/lib/api-error"

import { type SessionApp, type SessionEndReason, sessionPolicy } from "./policy"

export interface SessionEndRecord {
  /** The screen the session ended on, as the shell's own view key or path. */
  readonly view: string | null
  /** Open drafts, enumerated by the shell. Non-empty strings only. */
  readonly drafts: Record<string, string>
  /** When the session ended, as epoch ms. */
  readonly at: number
  /** Why it ended, for the banner title. */
  readonly reason: SessionEndReason | null
  /** The drawn label of that screen, for the banner body. */
  readonly where: string | null
  /**
   * WHOSE session ended — the account's own id, as the server issued it.
   *
   * Absent, not null, when the writer did not know: the canvas's shape has no
   * such field, and neither does the refused-refresh path, which knows why the
   * server said no and nothing about who was signed in. A shell that knows
   * supplies it (`useSessionTimeout`'s `account`).
   *
   * The reason it is here at all is the ruling's own reason for the 60-minute
   * rule — "so a shared registry PC doesn't stay signed in". The device is
   * shared, so the NEXT sign-in on it need not be the same person, and
   * `drafts` is somebody's unsaved words: a fee amount half-typed by the
   * registrar, a reply half-written to a student. Restored under a different
   * name that is a leak, not a courtesy. `view` and `where` are not — they
   * name a screen, and the shell gates those on the role that can reach it.
   *
   * So a reader restoring drafts matches this against the account that just
   * signed in and drops them otherwise, and a record whose account is unknown
   * fails closed: unknown is not a match.
   */
  readonly account?: string
}

/**
 * Whether two records — or a record and a live session — belong to one person,
 * for the WRITE side of the merge.
 *
 * Deliberately lenient where the restore side is strict: an absent account is
 * "nobody wrote one down", which is the canvas's own shape and every record the
 * refused-refresh path leaves, and refusing to merge with those would drop the
 * drafts of the very tab that then ends — a wifi blip writing a reason-only
 * record, and the idle ticker arriving a minute later with the real one.
 *
 * Two accounts that are both named and differ is the case that matters: two
 * tabs of this app signed in as two different people on one machine. Neither
 * one's words join the other's record.
 */
export const sameSessionAccount = (
  a: string | null | undefined,
  b: string | null | undefined
): boolean => !a || !b || a === b

const REASONS: readonly SessionEndReason[] = ["idle", "cap", "refresh"]

const isReason = (value: unknown): value is SessionEndReason =>
  typeof value === "string" && REASONS.includes(value as SessionEndReason)

/** Only non-empty strings survive, matching the canvas's `draftKeys` filter. */
export const sessionDrafts = (
  drafts: Record<string, unknown> | null | undefined
): Record<string, string> => {
  const out: Record<string, string> = {}
  if (!drafts) return out

  for (const [key, value] of Object.entries(drafts)) {
    if (typeof value === "string" && value) out[key] = value
  }

  return out
}

/** Parse a stored record defensively — anything unrecognised reads as absent. */
export const parseSessionEnd = (
  raw: string | null
): SessionEndRecord | null => {
  if (!raw) return null

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }

  if (!parsed || typeof parsed !== "object") return null

  const record = parsed as Record<string, unknown>
  const at = typeof record.at === "number" ? record.at : 0
  // Absent rather than null when it is not there, so the canvas's own three-key
  // shape reads back as exactly what it was: nobody wrote an account down.
  const account =
    typeof record.account === "string" && record.account ? record.account : null

  return {
    view: typeof record.view === "string" && record.view ? record.view : null,
    drafts: sessionDrafts(record.drafts as Record<string, unknown> | null),
    at,
    reason: isReason(record.reason) ? record.reason : null,
    where:
      typeof record.where === "string" && record.where ? record.where : null,
    ...(account === null ? {} : { account }),
  }
}

export const readSessionEnd = (app: SessionApp): SessionEndRecord | null => {
  if (typeof window === "undefined") return null

  try {
    return parseSessionEnd(localStorage.getItem(sessionPolicy(app).key))
  } catch {
    return null
  }
}

export const writeSessionEnd = (
  app: SessionApp,
  record: SessionEndRecord
): void => {
  if (typeof window === "undefined") return

  try {
    localStorage.setItem(sessionPolicy(app).key, JSON.stringify(record))
  } catch {
    // Storage can be blocked. Losing the draft is survivable; throwing here,
    // in the middle of signing someone out, is not.
  }
}

/** What "Sign out now" does: a deliberate sign-out keeps nothing. */
export const clearSessionEnd = (app: SessionApp): void => {
  if (typeof window === "undefined") return

  try {
    localStorage.removeItem(sessionPolicy(app).key)
  } catch {
    // Same reasoning as writeSessionEnd.
  }

  // The per-tab screen goes with it, or "Sign out now keeps nothing" would be
  // false for the one thing this tab kept on its own.
  clearSessionViewUnsafe(app)
}

/**
 * Declared separately because `clearSessionEnd` is defined above
 * `clearSessionView` and a const is not hoisted — a direct call would be a
 * TDZ error at module evaluation if anything cleared during import.
 */
function clearSessionViewUnsafe(app: SessionApp): void {
  try {
    sessionStorage.removeItem(`${sessionPolicy(app).key}-view`)
  } catch {
    // Same reasoning as clearSessionEnd.
  }
}

/* --------------------------------------------- the screen, PER TAB -------- */

/**
 * WHERE THIS TAB WAS, kept apart from the shared record — and the reason it
 * has to be.
 *
 * `SessionEndRecord` lives in localStorage, which every tab of an app shares,
 * and `expire()` keeps the FIRST view written. That is right for `reason` (a
 * network blip must not overwrite a real cap) and wrong for the screen: a
 * console operator with the estate list in one tab and an institution open in
 * another was restored to whichever tab expired first. QHub staff reported it
 * as "on the Institution drawer, if I spend some time without being active
 * there, I would be redirected to the home page that lists out all the
 * institutions" — the list is the likelier first writer, because it is where
 * every session starts.
 *
 * sessionStorage IS the per-tab store, by specification: a value written here
 * is visible to this tab alone and dies with it. So the screen is written here
 * and the drafts stay shared, which is what the ruling asks for on both counts
 * — "the app RETURNS to that screen" is about the tab somebody is looking at,
 * while a kept draft belongs to the person wherever they reopen it.
 *
 * A tab that never expired has nothing here and falls back to the shared
 * record's view, which is the old behaviour and the right one for the
 * single-tab case.
 */
export const sessionViewKey = (app: SessionApp): string =>
  `${sessionPolicy(app).key}-view`

export const writeSessionView = (
  app: SessionApp,
  view: string | null,
  where: string | null
): void => {
  if (typeof window === "undefined") return
  // Nothing to say is said by staying silent: a view-less tab must not blank
  // the record's own view on the way back in.
  if (!view) return

  try {
    sessionStorage.setItem(sessionViewKey(app), JSON.stringify({ view, where }))
  } catch {
    // Same reasoning as writeSessionEnd: losing the screen is survivable.
  }
}

/** @returns this tab's own screen, or null when it has none. */
export const readSessionView = (
  app: SessionApp
): { view: string; where: string | null } | null => {
  if (typeof window === "undefined") return null

  try {
    const raw = sessionStorage.getItem(sessionViewKey(app))
    if (!raw) return null

    const parsed = JSON.parse(raw) as unknown
    if (typeof parsed !== "object" || parsed === null) return null

    const { view, where } = parsed as { view?: unknown; where?: unknown }
    if (typeof view !== "string" || view === "") return null

    return { view, where: typeof where === "string" ? where : null }
  } catch {
    return null
  }
}

export const clearSessionView = (app: SessionApp): void => {
  if (typeof window === "undefined") return

  try {
    sessionStorage.removeItem(sessionViewKey(app))
  } catch {
    // Same reasoning as clearSessionEnd.
  }
}

/** Read this tab's screen and clear it, so it is restored exactly once. */
export const takeSessionView = (
  app: SessionApp
): { view: string; where: string | null } | null => {
  const own = readSessionView(app)
  if (own) clearSessionView(app)

  return own
}

/**
 * The sign-in transition: read the record and clear it in one go, so the view
 * and the drafts are restored exactly once.
 */
export const takeSessionEnd = (app: SessionApp): SessionEndRecord | null => {
  const record = readSessionEnd(app)
  if (record) clearSessionEnd(app)

  return record
}

/* ------------------------------------------------- the server's refusals -- */

/**
 * THE code the backend answers every refused refresh with, in the
 * `{ error: { code } }` envelope `errorCode()` reads.
 *
 * Design of record: bundle 47 README §"Bundle 73" — "return 401
 * `SESSION_EXPIRED` with reason `cap|idle|refresh` so the client banner can
 * name it." Pinned against the shipped constant, not guessed: AuthTokenService
 * `CODE_SESSION_EXPIRED`, which the platform refresh route and the platform
 * enrolment gate both refuse through rather than inventing their own.
 */
export const SESSION_EXPIRED_CODE = "SESSION_EXPIRED"

/**
 * The two codes the backend answered with BEFORE the reason existed.
 *
 * Kept, and read, because the two repos deploy separately: an API that has not
 * yet shipped the reason still sends these, and dropping them would turn every
 * capped session on a portal that HAS shipped into an ordinary "your session
 * ended" — the one banner the ruling draws its own sentence for. They are also
 * still the API's internal grounds (AuthTokenService keeps both constants and
 * picks the reason from them), so they are not strings that vanish on a deploy.
 *
 * Idleness has never had a code for the same reason it has no reason on the
 * wire: see `SERVER_SESSION_REASONS`.
 */
export const SESSION_CAP_CODE = "SESSION_CAP_REACHED"
export const REFRESH_TOKEN_INVALID_CODE = "REFRESH_TOKEN_INVALID"

/**
 * The reasons a SERVER is allowed to name — and `idle` is not one of them.
 *
 * The banner names three (idle / cap / refresh) and `SessionEndReason` carries
 * all three, because the first is the ending this client detects and names by
 * itself (./policy's `sessionTick`, off pointer and key events on this device).
 * The API cannot observe it: it sees a refresh arrive or not arrive, and one
 * that never arrives produces no response to put a reason in.
 *
 * So a refusal claiming `idle` is a refusal claiming something the sender
 * cannot know, and this is a positive allow-list rather than a comment saying
 * the same thing: such a value falls through to the code below and is named
 * from what the code says, which is the honest answer — something ended the
 * session on the server, and only the cap gets its own sentence.
 */
export const SERVER_SESSION_REASONS: readonly SessionEndReason[] = [
  "cap",
  "refresh",
]

const isServerReason = (value: unknown): value is SessionEndReason =>
  typeof value === "string" &&
  SERVER_SESSION_REASONS.includes(value as SessionEndReason)

/**
 * Which banner a refused refresh earns when all we have is its code — the
 * fallback for an API that has not shipped the reason yet.
 *
 * Anything other than the cap — an expired window, a revoked token, a token
 * that never parsed — is the ordinary "refresh" reason, which is what the
 * student app's 30-day window eventually produces. That also makes
 * SESSION_EXPIRED itself read as "refresh", which is exactly right: a reason
 * was sent and it is the reason, not the code, that names a cap.
 */
export const sessionEndReasonFromCode = (
  code: string | null
): SessionEndReason => (code === SESSION_CAP_CODE ? "cap" : "refresh")

/**
 * Which banner a refused refresh earns — the reason it carried, or its code.
 *
 * The reason FIRST, because it is the thing the server actually decided:
 * mapping a code to a banner meant this file had to know that
 * SESSION_CAP_REACHED was the cap and that every other string the API might
 * ever refuse with was not, and a ground added on the server would have arrived
 * here silently renamed. `error.reason` moves that decision to the side that
 * makes it.
 *
 * The code SECOND, and not as a tidiness: the API and this app deploy
 * separately, so an API still on the two-code contract answers with no reason
 * at all, and a capped staff session on that pair has to keep reaching its own
 * banner rather than the ordinary one.
 */
export const sessionEndReasonFromRefusal = (
  error: unknown
): SessionEndReason => {
  const reason = errorEnvelope<{ reason?: unknown }>(error)?.reason

  return isServerReason(reason)
    ? reason
    : sessionEndReasonFromCode(errorCode(error))
}

/* ------------------------------------------- the session start's clock -- */

/**
 * Where the rules measured from sign-in are measured from, kept per app: the
 * absolute cap (console, portal) and the student's 30-day refresh window.
 *
 * The ruling is explicit that the cap runs from SIGN-IN — "8h absolute ...
 * measured from sign-in" — and the cap is the one ending drawn with no warning
 * before it, so it is the rule least able to absorb being wrong. Held only in
 * the hook's refs it would not survive a reload: F5, a hard navigation, or a
 * route change that remounts the shell would each stamp a new start and grant a
 * fresh eight (or twelve) hours, which is the cap not being enforced at all.
 * So it is written down, beside the end record and under a sibling key.
 *
 * Deliberately NOT a field on `SessionEndRecord`: that record is taken and
 * cleared on the next sign-in, and this has to outlive exactly the moment the
 * record does not — a reload in the middle of a live session.
 *
 * THE KEY IS `{app key}-at`, which is the ruled and drawn name: bundle 47
 * README §"Bundle 73" ("`{KEY}-at` is written at sign-in"), and `const AT = KEY
 * + "-at"` in all three canvases (MI:4990 · IP:2023 · SA:1349). It shipped
 * briefly as `-sat`, after the server's `sat` claim rather than after the
 * drawing. Renaming it has one consequence, accepted rather than worked
 * around: a browser holding a live `-sat` stamp right now does not carry it
 * over. That session loses its start ONCE, re-stamps from the next mount, and
 * so gets at most one extended cap before the server — which never read this
 * key — refuses the rotation anyway. Migrating the old name would mean
 * shipping a read of a key that is not the drawn one, to buy one session's
 * worth of precision on a rule the API also enforces.
 *
 * The server holds the authority: `sat` is stamped at sign-in and carried
 * forward by every rotation (AuthTokenService), so a session in flight already
 * carries the start its cap will be measured from. That claim rides the REFRESH
 * token, not the 15-minute access token, so it is not a value this client can
 * read — this is the courtesy that signs the tab out before the API has to
 * refuse it, and the server remains the thing that cannot be lied to.
 */
export const sessionStartKey = (app: SessionApp): string =>
  sessionPolicy(app).key + "-at"

/** The stored session start, or null when there is no usable one. */
export const readSessionStart = (app: SessionApp): number | null => {
  if (typeof window === "undefined") return null

  try {
    const raw = localStorage.getItem(sessionStartKey(app))
    if (!raw) return null

    const at = Number(raw)

    return Number.isFinite(at) && at > 0 ? at : null
  } catch {
    return null
  }
}

export const writeSessionStart = (app: SessionApp, at: number): void => {
  if (typeof window === "undefined") return

  try {
    localStorage.setItem(sessionStartKey(app), String(at))
  } catch {
    // Same reasoning as writeSessionEnd: with storage blocked the cap degrades
    // to this mount's own clock, which is where it started.
  }
}

/**
 * Forget the session start, so the NEXT sign-in measures its own eight hours.
 * Every path that ends a session calls this — the two expiries and both
 * deliberate sign-outs. A shell whose own Sign out bypasses
 * `signOutEverywhere` leaves this behind, and the next session inherits the
 * cap of the last one.
 */
export const clearSessionStart = (app: SessionApp): void => {
  if (typeof window === "undefined") return

  try {
    localStorage.removeItem(sessionStartKey(app))
  } catch {
    // Same reasoning as clearSessionEnd.
  }
}

/* ------------------------------------------- the live draft autosave -- */

/**
 * Where the composers open RIGHT NOW leave their text, a second at a time.
 *
 * Design of record: bundle 47 README §"Bundle 73" — "LIVE DRAFT AUTOSAVE: every
 * tick (1s), open composer drafts (…Draft, nkTitle, nkBody, msgDraft, tDraft)
 * are written to `{KEY}-drafts` when they change and removed when empty — so a
 * crash, closed tab or reload keeps them, not only an expiry." Drawn as `const
 * DR = KEY + "-drafts"` in all three canvases (MI:4990 · IP:2023 · SA:1349).
 *
 * A third key rather than a field on either sibling, for the reason each of
 * those exists. `{KEY}` is written only when a session ENDS, and is taken and
 * cleared by the next sign-in; `{KEY}-at` is a number. This has to be written
 * while the session is still RUNNING, and to outlive a tab that never got to
 * end — a crash, a closed tab, a reload — which is the whole case it covers and
 * the one an expiry snapshot cannot reach.
 *
 * ACCOUNT-SCOPED, exactly as `SessionEndRecord.account` is and for the same
 * reason. The ruling's own argument for the portal's 60 minutes is "so a shared
 * registry PC doesn't stay signed in", so the next person at that machine need
 * not be this one, and `drafts` is somebody's unsaved words — a fee amount
 * half-typed by the registrar, a reply half-written to a student. Unscoped, this
 * key would hand them to whoever signs in next, pre-filled under their name. So
 * whose they are is written down beside them and `sessionDraftsAreMine` is the
 * match every restore is gated on.
 *
 * Every access is wrapped like the two keys above it: in a private window, or
 * with site data blocked, a read can throw or come back empty, and this one is
 * written once a second — an unguarded write would throw a second at a time.
 */
export interface SessionLiveDrafts {
  /**
   * WHOSE words these are, as the server issued the id — or null when the
   * writer could not say. Null is not a match on the read side: see
   * `sessionDraftsAreMine`.
   */
  readonly account: string | null
  /** Open drafts, enumerated by the engine. Non-empty strings only. */
  readonly drafts: Record<string, string>
}

/** `{KEY}-drafts`, the drawn sibling name. */
export const sessionLiveDraftsKey = (app: SessionApp): string =>
  sessionPolicy(app).key + "-drafts"

/**
 * Whether stored words belong to the account signing in NOW.
 *
 * The strict counterpart of `sameSessionAccount`. That one is lenient because
 * it answers the WRITE question — whether two records may be merged, where an
 * absent account means "nobody wrote one down" and refusing would drop the
 * drafts of the very tab that is ending. This answers the read question, where
 * unknown has to mean no: a record nobody signed cannot be SHOWN to be this
 * person's, and on a machine other people sign in on, "cannot be shown" is the
 * whole of the answer.
 */
export const sessionDraftsAreMine = (
  recorded: string | null | undefined,
  account: string | null | undefined
): boolean => !!recorded && !!account && recorded === account

/**
 * Parse defensively, like `parseSessionEnd`. A record whose drafts all filter
 * away reads as ABSENT rather than as an empty one: the key is removed when the
 * composers are empty, so an empty record is not a state this writes, and every
 * caller would otherwise have to re-ask whether there was anything in it.
 */
export const parseSessionLiveDrafts = (
  raw: string | null
): SessionLiveDrafts | null => {
  if (!raw) return null

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }

  if (!parsed || typeof parsed !== "object") return null

  const record = parsed as Record<string, unknown>
  const drafts = sessionDrafts(record.drafts as Record<string, unknown> | null)
  if (Object.keys(drafts).length === 0) return null

  return {
    account:
      typeof record.account === "string" && record.account
        ? record.account
        : null,
    drafts,
  }
}

export const readSessionLiveDrafts = (
  app: SessionApp
): SessionLiveDrafts | null => {
  if (typeof window === "undefined") return null

  try {
    return parseSessionLiveDrafts(
      localStorage.getItem(sessionLiveDraftsKey(app))
    )
  } catch {
    return null
  }
}

/**
 * Written when they have changed — and REMOVED when they are all empty, which
 * is the ruled behaviour ("removed when empty") and not merely a tidiness: a
 * key left holding the last thing typed before a composer was cleared would
 * restore text the person had deleted on purpose.
 */
export const writeSessionLiveDrafts = (
  app: SessionApp,
  record: SessionLiveDrafts
): void => {
  if (typeof window === "undefined") return

  const drafts = sessionDrafts(record.drafts)

  try {
    if (Object.keys(drafts).length === 0) {
      localStorage.removeItem(sessionLiveDraftsKey(app))

      return
    }

    localStorage.setItem(
      sessionLiveDraftsKey(app),
      JSON.stringify({ account: record.account, drafts })
    )
  } catch {
    // Same reasoning as writeSessionEnd, and more pressing: this runs once a
    // second, so an unguarded write would throw once a second.
  }
}

/**
 * The third thing a deliberate sign-out removes: §73's "any sign-out that isn't
 * an expiry removes `{KEY}`, `{KEY}-at` and `{KEY}-drafts`."
 */
export const clearSessionLiveDrafts = (app: SessionApp): void => {
  if (typeof window === "undefined") return

  try {
    localStorage.removeItem(sessionLiveDraftsKey(app))
  } catch {
    // Same reasoning as clearSessionEnd.
  }
}
