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
 * The two codes the backend answers a refused refresh with, in the
 * `{ error: { code } }` envelope `errorCode()` reads.
 *
 * Pinned against the shipped constants, not guessed: AuthTokenService
 * `CODE_SESSION_CAP_REACHED` and `CODE_REFRESH_TOKEN_INVALID`, which the
 * platform refresh route reuses rather than inventing its own. Idleness has
 * no code because no server enforces it — idleness is a client fact, decided
 * by ./policy's `sessionTick`.
 */
export const SESSION_CAP_CODE = "SESSION_CAP_REACHED"
export const REFRESH_TOKEN_INVALID_CODE = "REFRESH_TOKEN_INVALID"

/**
 * Which banner a refused refresh earns. Anything other than the cap — an
 * expired window, a revoked token, a token that never parsed — is the
 * ordinary "refresh" reason, which is what the student app's 30-day window
 * eventually produces.
 */
export const sessionEndReasonFromCode = (
  code: string | null
): SessionEndReason => (code === SESSION_CAP_CODE ? "cap" : "refresh")

/* -------------------------------------------- the absolute cap's clock -- */

/**
 * Where the absolute cap is measured from, kept per app.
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
 * The server holds the authority: `sat` is stamped at sign-in and carried
 * forward by every rotation (AuthTokenService), so a session in flight already
 * carries the start its cap will be measured from. That claim rides the REFRESH
 * token, not the 15-minute access token, so it is not a value this client can
 * read — this is the courtesy that signs the tab out before the API has to
 * refuse it, and the server remains the thing that cannot be lied to.
 */
export const sessionStartKey = (app: SessionApp): string =>
  sessionPolicy(app).key + "-sat"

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
 * Forget the cap's start, so the NEXT sign-in measures its own eight hours.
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
