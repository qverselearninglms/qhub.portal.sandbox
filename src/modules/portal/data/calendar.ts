/**
 * The date control both lecturer composers draw — Schedule live class and
 * Start discussion — lifted from the bundle 36 canvas (IP36:1837-1861), and
 * the one date format the whole product shows (README bundle 60, DATES).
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
 * One format everywhere, day first: "13 Sep", and "13 Sep · 10:00" with a
 * time (bundle 60). The month names are spelled out here rather than asked of
 * a locale, because en-GB's short September is "Sept" on current ICU and the
 * ruling says "Sep".
 *
 * Every function that reads the clock takes `now`, defaulting to the real
 * one, so a test can stand on a fixed day.
 */

/**
 * West Africa Time, as a fixed offset. Lagos does not observe daylight
 * saving, so 23:59 WAT is 22:59Z all year.
 */
const WAT_OFFSET_HOURS = 1

const WAT_OFFSET_MS = WAT_OFFSET_HOURS * 3_600_000

const DAY_MS = 86_400_000

/** The short month names the ruled format uses: "Sep", never "Sept". */
export const MONTHS_SHORT = [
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
] as const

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
    const iso = isoOf(base.getUTCFullYear(), base.getUTCMonth(), d)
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
 * An ISO day in the ruled format: "13 Sep" — day first, no leading zero.
 *
 * Plain arithmetic on the day's own parts, so no zone and no ICU can move it.
 * Empty when the day cannot be read.
 */
export function fmtDay(iso: string): string {
  const p = iso.split("-")
  const dt = new Date(Date.UTC(+p[0]!, +p[1]! - 1, +p[2]!))

  if (Number.isNaN(dt.getTime())) return ""

  // A day the month never had — "2026-02-30" — would roll over into a real
  // one and name a date nobody stored. instantWat refuses the same input.
  if (
    dt.getUTCFullYear() !== +p[0]! ||
    dt.getUTCMonth() !== +p[1]! - 1 ||
    dt.getUTCDate() !== +p[2]!
  ) {
    return ""
  }

  return dt.getUTCDate() + " " + MONTHS_SHORT[dt.getUTCMonth()]
}

/**
 * Whole days from today (Lagos) to a picked ISO day — 0 for today
 * (IP36:2427-2428).
 */
export function daysFromToday(iso: string, now: Date = new Date()): number {
  return Math.round((dayStart(iso) - dayStart(todayWat(now))) / DAY_MS)
}

/** Today's ISO day in Lagos, whatever zone the browser is in. */
export function todayWat(now: Date = new Date()): string {
  return watDay(now)
}

/**
 * The ISO day an instant falls on in Lagos: "2026-09-13". Empty when the
 * instant cannot be read.
 */
export function watDay(instant: string | Date): string {
  const at = inWat(instant)

  if (at === null) return ""

  return isoOf(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate())
}

/** An ISO day `n` days on (or back, for a negative `n`). */
export function addDays(iso: string, n: number): string {
  const dt = new Date(dayStart(iso) + n * DAY_MS)

  if (Number.isNaN(dt.getTime())) return ""

  return isoOf(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate())
}

/** The weekday of an ISO day, Sunday 0 as Date#getDay counts it. */
export function weekdayOf(iso: string): number {
  return new Date(dayStart(iso)).getUTCDay()
}

/** "13 Sep" — the Lagos day an instant falls on. Empty when unreadable. */
export function dayWat(instant: string | Date): string {
  const day = watDay(instant)

  return day === "" ? "" : fmtDay(day)
}

/** "10:00" — the Lagos wall clock at an instant. Empty when unreadable. */
export function clockWat(instant: string | Date): string {
  const at = inWat(instant)

  if (at === null) return ""

  return pad2(at.getUTCHours()) + ":" + pad2(at.getUTCMinutes())
}

/** "13 Sep · 10:00" — an instant, day and time, in Lagos (bundle 60). */
export function dayTimeWat(instant: string | Date): string {
  const day = dayWat(instant)

  return day === "" ? "" : day + " · " + clockWat(instant)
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
 * The instant a WAT wall clock names: ISO day "YYYY-MM-DD" at "HH:MM".
 *
 * Built on UTC arithmetic, so it is the same instant on every machine
 * whatever zone the browser is in. Null when either part cannot be read, or
 * names a day or time that does not exist — "2026-02-30", "24:00" — because a
 * rollover sends a time nobody picked, and the caller refuses instead.
 */
export function instantWat(iso: string, time: string): string | null {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  const clock = /^(\d{2}):(\d{2})$/.exec(time)

  if (day === null || clock === null) return null

  const year = Number(day[1])
  const month = Number(day[2]) - 1
  const date = Number(day[3])
  const hour = Number(clock[1])
  const minute = Number(clock[2])

  if (hour > 23 || minute > 59) return null

  const wall = new Date(Date.UTC(year, month, date, hour, minute))

  // Checked on the wall clock, where the parts are still exactly what was
  // picked: after the offset an early time legitimately sits a day earlier.
  if (
    wall.getUTCFullYear() !== year ||
    wall.getUTCMonth() !== month ||
    wall.getUTCDate() !== date
  ) {
    return null
  }

  return new Date(wall.getTime() - WAT_OFFSET_MS).toISOString()
}

/**
 * The close of a picked ISO day: 23:59 WAT, the deadline the discussion
 * composer's due note promises (IP36:2429).
 */
export function endOfDayWat(iso: string): string | null {
  return instantWat(iso, "23:59")
}

/**
 * A database date-time with no zone: "2026-08-27 23:30:00". The API stores
 * these in UTC, but a browser reads a zone-less date-time as its own local
 * time, which would move the day with the reader.
 */
const ZONELESS = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/

/**
 * The instant, shifted so the UTC getters read Lagos wall-clock parts. Null
 * when it cannot be read. A zone-less date-time is read as the UTC it was
 * stored in, so it names the same moment on every machine.
 */
function inWat(instant: string | Date): Date | null {
  const source =
    typeof instant === "string"
      ? new Date(
          ZONELESS.test(instant) ? instant.replace(" ", "T") + "Z" : instant
        )
      : instant
  const at = new Date(source.getTime() + WAT_OFFSET_MS)

  return Number.isNaN(at.getTime()) ? null : at
}

/** Midnight UTC of an ISO day's own parts — a day number, not an instant. */
function dayStart(iso: string): number {
  const p = iso.split("-")

  return Date.UTC(+p[0]!, +p[1]! - 1, +p[2]!)
}

/** The 1st of the month `monOff` months on from an ISO day's month. */
function monthFrom(iso: string, monOff: number): Date {
  const p = iso.split("-")

  return new Date(Date.UTC(+p[0]!, +p[1]! - 1 + (monOff || 0), 1))
}

function isoOf(year: number, month: number, date: number): string {
  return year + "-" + pad2(month + 1) + "-" + pad2(date)
}

function pad2(n: number): string {
  return String(n).padStart(2, "0")
}
