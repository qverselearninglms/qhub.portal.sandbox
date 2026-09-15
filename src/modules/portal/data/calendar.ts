/**
 * The date control both lecturer composers draw — Schedule live class and
 * Start discussion — lifted from the bundle 36 canvas (IP36:1837-1861).
 *
 * One engine for both, as README36 Q25 rules: a Monday-first grid from real
 * Date math, month navigation over the current month and the eleven after it,
 * past days muted with no handler, today accented, and the selection held as
 * an ISO day, "YYYY-MM-DD" — so a January day picked in December carries its
 * own year instead of a guess.
 *
 * "Today" is the Africa/Lagos calendar day, never the browser's (bundle 60).
 * The canvas computes the grid from the viewer's own clock; a lecturer in
 * Tokyo at 07:00 on the 14th is still on the 13th in Lagos, where the deadline
 * they are picking is kept. So the grid, its month, and every count from
 * today read WAT, the zone both pickers are labelled with.
 *
 * The one date format the whole product shows (README bundle 60, DATES;
 * bundle 63) and the Lagos clock it reads began here and now live in
 * src/lib/datetime.ts, where the platform console reads them too (bundle 63
 * ruling 8). They are re-exported below unchanged, so every import from this
 * module keeps working as it did.
 *
 * Every function that reads the clock takes `now`, defaulting to the real
 * one, so a test can stand on a fixed day.
 */

import { instantWat, isoDay, todayWat } from "@/lib/datetime"

export {
  MONTHS_SHORT,
  addDays,
  clockWat,
  dayTimeWat,
  dayWat,
  daysFromToday,
  fmtDay,
  fmtDayYear,
  hourWat,
  instantWat,
  relDayTimeWat,
  todayWat,
  watDay,
  weekdayDay,
  weekdayDayTimeWat,
  weekdayDayWat,
  weekdayOf,
} from "@/lib/datetime"

/** The full month names the calendar header uppercases. */
const MONTHS_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const

/** One cell of the grid, in the style tokens the canvas binds to it. */
export type CalDay = {
  n: string
  onClick: () => void
  color: string
  bg: string
  weight: number
  cursor: string
}

/**
 * The month `monOff` months from the current one, as grid cells.
 *
 * Monday-first padding cells come first (n ""), then every real day of the
 * month. `sel` is the picked ISO day, or "" / null for none; `pick` receives
 * the ISO day. The current month, today and the past are Lagos's.
 */
export function calDays(
  monOff: number,
  sel: string | null,
  pick: (iso: string) => void,
  now: Date = new Date()
): CalDay[] {
  const today = todayWat(now)
  const base = monthFrom(today, monOff)
  const pad = (base.getUTCDay() + 6) % 7 // Monday-first grid
  const dim = new Date(
    Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0)
  ).getUTCDate()
  const out: CalDay[] = []
  for (let i = 0; i < pad; i++)
    out.push({
      n: "",
      onClick: () => {},
      color: "transparent",
      bg: "transparent",
      weight: 400,
      cursor: "default",
    })
  for (let d = 1; d <= dim; d++) {
    const iso = isoDay(base.getUTCFullYear(), base.getUTCMonth(), d)
    // ISO days compare as strings: the year leads and every part is padded.
    const past = iso < today
    const on = sel === iso
    const isToday = iso === today
    out.push({
      n: String(d),
      weight: on ? 600 : isToday ? 600 : 400,
      cursor: past ? "default" : "pointer",
      color: past
        ? "var(--txt4)"
        : on
          ? "#fff"
          : isToday
            ? "var(--accent)"
            : "var(--txt2)",
      bg: on ? "var(--accent)" : "transparent",
      onClick: past ? () => {} : () => pick(iso),
    })
  }
  return out
}

/** The header between ‹ and ›: the month, uppercased, and its year. */
export function calLabel(monOff: number, now: Date = new Date()): string {
  const b = monthFrom(todayWat(now), monOff)
  return MONTHS_LONG[b.getUTCMonth()]!.toUpperCase() + " " + b.getUTCFullYear()
}

/** ‹ — back one month, never before the current one (IP36:2375). */
export function monPrev(monOff: number): number {
  return Math.max(0, (monOff || 0) - 1)
}

/** › — on one month, never past the current month + 11 (IP36:2376). */
export function monNext(monOff: number): number {
  return Math.min(11, (monOff || 0) + 1)
}

/**
 * Whether an "HH:MM" WAT time on an ISO day has already gone by.
 *
 * The time chips' rule (bundle 60): today's hours that have passed are
 * disabled like past days. A time that cannot be read is not called past —
 * nothing is disabled on a guess.
 */
export function timePastWat(
  iso: string,
  time: string,
  now: Date = new Date()
): boolean {
  const at = instantWat(iso, time)

  return at !== null && new Date(at).getTime() < now.getTime()
}

/**
 * The close of a picked ISO day: 23:59 WAT, the deadline the discussion
 * composer's due note promises (IP36:2429).
 */
export function endOfDayWat(iso: string): string | null {
  return instantWat(iso, "23:59")
}

/** The 1st of the month `monOff` months on from an ISO day's month. */
function monthFrom(iso: string, monOff: number): Date {
  const p = iso.split("-")

  return new Date(Date.UTC(+p[0]!, +p[1]! - 1 + (monOff || 0), 1))
}
