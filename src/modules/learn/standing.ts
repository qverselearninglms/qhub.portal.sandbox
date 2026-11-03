import { weekdayDayWat } from "@/modules/portal/data/calendar"

/**
 * The line under the student's name on the home banner.
 *
 * Lifted from the bundle 27 canvas, including the detail that makes it work:
 * every part carries its own leading separator and empty parts are dropped
 * *before* joining. A field the backend has nothing for therefore disappears
 * along with its separator, rather than leaving "200L ·  · Fri 4 Sep" behind.
 *
 * The result starts with a separator, because the matric number is rendered
 * outside this string — in its own mono span — exactly as the canvas does it.
 */

/**
 * "Fri 4 Sep" — the weekday form: three letters, no comma, then the day first
 * with no leading zero (README bundle 63, which turns the canvas's "Friday,
 * Sep 4" into this). The day is Lagos's, never the browser's.
 */
export function standingDate(date: Date): string {
  return weekdayDayWat(date)
}

/**
 * "100L" — the institution's vocabulary, which the canvas uses in place of
 * the "Year 2" its earlier draft had. A level with no number recorded is
 * dropped from the line rather than guessed at.
 *
 * EXCEPT WHERE THE PROGRAMME NAMES ITS OWN RUNGS — B160 §6: "Bundle 28
 * stands. Non-polytechnic schools show '200L'. A programme with NAMED rungs
 * shows its rung's own name. That is the only exception." A polytechnic's ND
 * and HND are both two years, so both would otherwise read "100L, 200L" and
 * one of the two ladders would be wrong on screen.
 *
 * `isNamedRung` AND NOT "the level has a name". This function used to be
 * handed `{ numericValue }` alone, and the obvious widening — prefer `name`
 * whenever it is present — is WRONG: a `levels` row always has a name, and
 * `Tenant::LEVELS` seeds "Year 5" at 500, so that version would render
 * "Year 5" for every school in the estate exactly where Bundle 28 requires
 * "500L". Whether a rung is named is a property of the PROGRAMME's ladder,
 * which only the server can decide, so `/auth/me` publishes the fact as
 * `student.level.isNamedRung` and this reads it.
 *
 * BOTH CONDITIONS ARE REQUIRED. A flag with no name to show would otherwise
 * render "undefined", so an empty or missing name falls back to the numeric
 * form rather than trusting the flag alone.
 */
export function levelLabel(
  level:
    | { numericValue: number; name?: string | null; isNamedRung?: boolean }
    | null
    | undefined
): string | undefined {
  if (!level) return undefined

  return level.isNamedRung === true && level.name
    ? level.name
    : `${level.numericValue}L`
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
