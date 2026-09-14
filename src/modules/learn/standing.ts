import { fmtDay, watDay, weekdayOf } from "@/modules/portal/data/calendar"

/**
 * The line under the student's name on the home banner.
 *
 * Lifted from the bundle 27 canvas, including the detail that makes it work:
 * every part carries its own leading separator and empty parts are dropped
 * *before* joining. A field the backend has nothing for therefore disappears
 * along with its separator, rather than leaving "200L ·  · Friday" behind.
 *
 * The result starts with a separator, because the matric number is rendered
 * outside this string — in its own mono span — exactly as the canvas does it.
 */

const DAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
]

/**
 * "Friday, 4 Sep" — the canvas's weekday and comma, then the day first as
 * bundle 60 rules, no leading zero. The day is Lagos's, never the browser's.
 */
export function standingDate(date: Date): string {
  const day = watDay(date)

  return `${DAYS[weekdayOf(day)]}, ${fmtDay(day)}`
}

/**
 * "100L" — the institution's vocabulary, which the canvas uses in place of
 * the "Year 2" its earlier draft had. A level with no number recorded is
 * dropped from the line rather than guessed at.
 */
export function levelLabel(
  level: { numericValue: number } | null | undefined
): string | undefined {
  return level ? `${level.numericValue}L` : undefined
}

/**
 * "week 6 of 13", or "session break" when there is no active semester.
 *
 * The canvas names that second state in a comment; it is the honest answer
 * between sessions, where a week number would be a fiction.
 */
export function weekLabel(
  week: { current: number; total: number } | null | undefined
): string {
  return week ? `week ${week.current} of ${week.total}` : "session break"
}

export function standingLine({
  level,
  programme,
  date = new Date(),
  week,
}: {
  /** "200L" — the institution's vocabulary, not "Year 2". */
  level?: string | undefined
  programme?: string | undefined
  date?: Date | undefined
  /** "week 6 of 13", or "session break" between sessions. */
  week?: string | undefined
}): string {
  return [level, programme, standingDate(date), week]
    .filter((part) => part !== undefined && part !== "")
    .map((part) => ` · ${part}`)
    .join("")
}
