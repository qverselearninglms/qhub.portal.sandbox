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

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
]

/** "Friday, Sep 4" — the canvas's format, no leading zero on the day. */
export function standingDate(date: Date): string {
  return `${DAYS[date.getDay()]}, ${MONTHS[date.getMonth()]} ${date.getDate()}`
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
