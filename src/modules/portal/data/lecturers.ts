import type { LecturerAccountStatus, Tutor } from "@/types/users"
import type { Lecturer } from "@/modules/portal/seed"

/**
 * Teaching staff, from the real API onto the lifted table — and the
 * invitation state each row carries (IP39:616-628, IP39:2923-2933; bundle 61
 * REVOKED rows).
 *
 * Two columns the canvas draws have no source in the list response, and both
 * go to Design.
 *
 * TEACHING and STUDENTS. The canvas shows each lecturer's course codes and
 * their student count. `GET /users/tutors` returns neither. There is a
 * per-tutor `getTutorCourses`, but calling it once per row is N+1 — against
 * this institution's 3,414 teaching staff that is 3,414 requests to fill two
 * columns. Both show an em-dash until the list response carries them.
 *
 * INVITED is no longer a guess. It used to be read off `is_active`, which is
 * a different fact: an inactive account is not necessarily an invited one.
 * `GET /users/lecturers` now sends `accountStatus`, and the row renders what
 * it says and nothing else.
 */

/** IP39:621 — the INVITED/EXPIRED row's first control. */
export const RESEND = "Resend"

/** IP39:622 — its second. */
export const REVOKE = "Revoke"

/** IP39:626 — the REVOKED row's only control. */
export const INVITE_AGAIN = "Invite again"

/**
 * The bell line after each of the three (IP39:2929, 2931, 2933), split at the
 * address the canvas concatenates into them.
 *
 * The row's Resend line is NOT the invite modal's (IP39:2941, "Invitation
 * resent to … — expires in 7 days"). Two drawn sentences, two places; the
 * modal's is `resentNotice` in ./inviteLecturer.
 */
const NOTICE_REINVITED = [
  "Invited again — a fresh 7-day invitation went to ",
  "; the revoked one stays dead",
] as const
const NOTICE_RESENT = [
  "Invitation resent to ",
  " — the old link is dead; the new one expires in 7 days",
] as const
const NOTICE_REVOKED = [
  "Invitation revoked for ",
  " — the link is dead; the email and staff number are free to invite again",
] as const

/** IP39:2929 — after "Invite again". */
export function reinvitedNotice(email: string): string {
  return `${NOTICE_REINVITED[0]}${email}${NOTICE_REINVITED[1]}`
}

/** IP39:2931 — after the row's Resend. */
export function rowResentNotice(email: string): string {
  return `${NOTICE_RESENT[0]}${email}${NOTICE_RESENT[1]}`
}

/** IP39:2933 — after Revoke. */
export function revokedNotice(email: string): string {
  return `${NOTICE_REVOKED[0]}${email}${NOTICE_REVOKED[1]}`
}

/**
 * The bell line after a row's Resend or "Invite again", or null.
 *
 * Both call the resend endpoint, which answers 200 whether or not the email
 * could be queued and says which in `invitationSent`. The drawn lines
 * (IP39:2929, 2931) say a fresh invitation went out, so they are only true
 * when it did. When it did not, nothing is said: the one drawn failure line
 * (IP39:2966, "Account created for … — the invitation email FAILED to send")
 * is the invite modal's, about an account that was just created, and whether
 * it fits a resend is Design's call (design gap). The row itself still
 * redraws — the old link is dead either way.
 */
export function rowResendNotice(
  control: "resend" | "reinvite",
  email: string,
  invitationSent: boolean
): string | null {
  if (!invitationSent) return null

  return control === "resend" ? rowResentNotice(email) : reinvitedNotice(email)
}

/**
 * The STATUS pill's colours (IP39:2925-2926), verbatim from the canvas's own
 * table: ACTIVE accent · EXPIRED neg · REVOKED muted · INVITED warn.
 *
 * INVITED is the canvas's fall-through branch rather than a named one, so
 * anything the API sends that is not one of the other three reads as INVITED
 * here too — exactly what the drawn expression does.
 */
export function statusTone(status: string): {
  color: string
  background: string
} {
  if (status === "ACTIVE") {
    return { color: "var(--accent)", background: "var(--accent-soft)" }
  }
  if (status === "EXPIRED") {
    return { color: "var(--neg)", background: "var(--neg-bg)" }
  }
  if (status === "REVOKED") {
    return { color: "var(--txt4)", background: "var(--panel)" }
  }

  return { color: "var(--warn)", background: "var(--warn-bg)" }
}

/**
 * Which of the three branches the LAST ACTIVE cell draws (IP39:2927, drawn at
 * IP39:616-627).
 *
 * "last" is the date; "invitation" is Resend + Revoke; "reinvite" is the
 * single "Invite again". The cell is one slot with three contents — the
 * controls are not a fourth column.
 */
export type LastCell = "last" | "invitation" | "reinvite"

export function lastCell(status: string): LastCell {
  if (status === "ACTIVE") return "last"
  if (status === "REVOKED") return "reinvite"
  if (status === "INVITED" || status === "EXPIRED") return "invitation"

  // Nothing else is drawn. A status the canvas has no branch for keeps the
  // date slot rather than gaining a control the row was never given.
  return "last"
}

/**
 * What the row renders in the STATUS pill.
 *
 * A null `accountStatus` is an account the API cannot place — neither a
 * password nor an invitation, a registry-created row that predates
 * invitations. The canvas has no state for it, and the resource's own comment
 * says the portal keeps its existing ACTIVE rendering, so that is what
 * happens: ACTIVE, with the date in LAST ACTIVE and no invitation controls.
 */
export function rowStatus(
  status: LecturerAccountStatus | null
): LecturerAccountStatus {
  return status ?? "ACTIVE"
}

/**
 * A row of the lifted table.
 *
 * `id` is the Lecturer id the resend and revoke endpoints take; the seed
 * shape has no identity of its own because the canvas keyed its demo rows by
 * email.
 */
export type StaffRow = Lecturer & { faculty: string; id: number }

export function toStaffRow(t: Tutor): StaffRow {
  const name = [t.user.first_name, t.user.last_name]
    .filter((p) => (p ?? "").trim() !== "")
    .join(" ")

  return {
    id: t.id,
    // No title field exists — the canvas's "Dr." came from a seed string, and
    // inventing one from `designation` (an academic rank, not an honorific)
    // would put the wrong word in front of somebody's name.
    name: name.trim() !== "" ? name : t.user.email,
    email: t.user.email,
    dept: t.department_name,
    codes: [],
    students: 0,
    status: rowStatus(t.account_status),
    last: "—",
    faculty: t.faculty_name,
  }
}

/**
 * The list with one row replaced by the one an invitation call just answered.
 *
 * Resend and Revoke both return the whole lecturer, so the row redraws from
 * the API's answer rather than from a locally guessed next state — a resend
 * on an EXPIRED row becomes INVITED because the API says so, not because the
 * portal decided it would.
 */
export function replaceRow(
  rows: readonly StaffRow[],
  updated: StaffRow
): StaffRow[] {
  return rows.map((r) => (r.id === updated.id ? updated : r))
}

/**
 * The Lecturers list: the rows invited in this session, then the API's page.
 *
 * Every invited row is a real row, so once the list refetches it is in BOTH
 * lists. Joined as they were, it drew twice under one key, and the session
 * copy went stale the moment the server's changed (a 409, a change made
 * elsewhere) — still offering Resend and Revoke on an account that no longer
 * had an invitation to act on.
 *
 * So a row the API's page holds is drawn once, from the API's copy. It keeps
 * its place at the top of the list, as the canvas keeps `lcMade` ahead of its
 * seed, until the session ends; a row the page does not hold yet (the refetch
 * has not landed) is drawn from the session copy.
 */
export function mergeStaffRows(
  session: readonly StaffRow[],
  server: readonly StaffRow[]
): StaffRow[] {
  const byId = new Map(server.map((r) => [r.id, r]))
  const sessionIds = new Set(session.map((r) => r.id))

  return [
    ...session
      .filter((r, i) => session.findIndex((o) => o.id === r.id) === i)
      .map((r) => byId.get(r.id) ?? r),
    ...server.filter((r) => !sessionIds.has(r.id)),
  ]
}
