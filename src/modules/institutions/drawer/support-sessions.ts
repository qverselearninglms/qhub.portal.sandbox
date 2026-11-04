import { clockWat, relDayTimeWat } from "@/lib/datetime"

/**
 * One session QHub staff opened into an institution's own portal, as
 * GET /platform/tenants/{tenant}/support-sessions serves it
 * (PlatformTenantControlController::supportSessions).
 */
export type SupportSessionRow = {
  id: number
  reference: string
  by: string | null
  reason: string
  readOnly: boolean
  startedAt: string | null
  expiresAt: string | null
  endedAt: string | null
  live: boolean
  ip: string | null
}

/**
 * The four columns the card draws, in the drawn order and widths
 * (ssHist's header row, MI:3772-3774).
 */
export const SUPPORT_SESSION_COLUMNS =
  "minmax(0,1fr) minmax(0,1.8fr) 150px 110px"

/** Their labels, drawn uppercase and letter-spaced (MI:3773). */
export const SUPPORT_SESSION_HEADS = [
  "WHO",
  "REASON GIVEN",
  "WHEN",
  "DURATION",
] as const

/**
 * What every name in this card is suffixed with (ssHist, MI:7723-7725).
 *
 * Drawn on each row rather than once in the heading because the point of the
 * card — read by the institution as much as by us — is that each of these
 * people is ours, not theirs. A row that named "A. Rivera" alone would read
 * as one of their own registrars.
 */
export const SUPPORT_SESSION_SUFFIX = "(QHub Support)"

/**
 * Who opened the session, as the WHO column names them.
 *
 * The endpoint's `by` is already the staff member's own name, falling back to
 * their username (PlatformTenantControlController::supportSessions); it is
 * null only where the staff row itself has gone. There the suffix stands
 * alone, because "(QHub Support)" with nothing in front of it reads as a
 * rendering fault rather than as an unnamed colleague.
 */
export function supportWho(s: Pick<SupportSessionRow, "by">): string {
  const by = (s.by ?? "").trim()

  return by === "" ? "QHub Support" : `${by} ${SUPPORT_SESSION_SUFFIX}`
}

/**
 * When it was opened, as the WHEN column reads it.
 *
 * "Today · 09:12", "Yesterday · 15:40", "21 Aug · 11:05" — the drawn
 * Today/Yesterday/absolute ladder in the console's own day-first Lagos form
 * (bundle 63 ruling 8), which is the form the sibling Support access card in
 * this same pane already renders. The canvas's demo literals are written
 * "Aug 21, 11:05"; the ladder is the drawing, the comma and the month-first
 * order are the sample strings.
 */
export function supportWhen(
  s: Pick<SupportSessionRow, "startedAt">,
  now: Date = new Date()
): string {
  return s.startedAt === null ? "" : relDayTimeWat(s.startedAt, now)
}

/**
 * How long the session ran, or when the one running now ends.
 *
 * A live session is drawn as "LIVE · ends 09:42" rather than as minutes
 * elapsed (README 1518-1519, ssHist MI:7723): the question somebody reading
 * their own tenant's log has is how much longer we are in there, and a
 * counter that has been running six minutes does not answer it.
 */
export function supportDuration(s: SupportSessionRow): string {
  if (s.live) {
    const ends = s.expiresAt === null ? "" : clockWat(s.expiresAt)

    // An expiry we cannot read is not one to print half of.
    return ends === "" ? "LIVE" : `LIVE · ends ${ends}`
  }

  if (s.startedAt === null) return "—"

  const start = new Date(s.startedAt).getTime()
  const end = s.endedAt ? new Date(s.endedAt).getTime() : Date.now()
  const mins = Math.max(0, Math.round((end - start) / 60000))

  return `${mins}m`
}

/**
 * The colour the DURATION cell is drawn in (s.durColor, MI:7723-7725).
 *
 * One live session is the only thing on this card that wants looking at, and
 * it carries the red dot in the WHO cell as well — the colour and the dot are
 * the same fact drawn twice, so they are derived from the same field.
 */
export function supportDurationColor(
  s: Pick<SupportSessionRow, "live">
): string {
  return s.live ? "var(--neg)" : "var(--txt3)"
}
