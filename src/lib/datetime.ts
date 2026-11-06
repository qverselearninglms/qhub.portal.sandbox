/**
 * The one date format the whole product shows — portal, student app and the
 * platform console alike (README bundle 60, DATES; bundle 63, rulings 1 and
 * 8) — and the Africa/Lagos clock every one of them reads.
 *
 * One format everywhere, day first: "13 Sep", and "13 Sep · 10:00" with a
 * time (bundle 60). Bundle 63 rules the rest of the family: relative days take
 * the same separator — "Today · 08:00", "Yesterday · 14:20" — a weekday ahead
 * of a date is three letters with no comma — "Fri 11 Sep" — and a date with
 * its year is "11 Sep 2025". The month and weekday names are spelled out here
 * rather than asked of a locale, because en-GB's short September is "Sept" on
 * current ICU and the ruling says "Sep".
 *
 * "Today" is the Africa/Lagos calendar day, never the browser's (bundle 60),
 * and the console is pinned to the same clock (bundle 63 ruling 8): a
 * reader in Tokyo or Los Angeles sees the Lagos day and the WAT wall clock,
 * never their own locale's order or zone.
 *
 * These began in the portal's date control (src/modules/portal/data/
 * calendar.ts), which still re-exports them, so nothing that imports them
 * from there changes. They live here so the console can read the same format
 * without reaching into the portal module.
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

/**
 * The weekday names the weekday form uses: "Fri", three letters, Sunday first
 * as Date#getDay counts them (bundle 63).
 */
const WEEKDAYS_SHORT = [
  "Sun",
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
] as const

/**
 * What sits between a day and its time, relative or dated: "13 Sep · 10:00",
 * "Today · 08:00" (bundles 60 and 63).
 */
const DAY_TIME = " · "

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
 * An ISO day with its weekday ahead of it: "Fri 11 Sep" — three letters, no
 * comma, then the day first (bundle 63). Empty when the day cannot be read.
 */
export function weekdayDay(iso: string): string {
  const day = fmtDay(iso)

  return day === "" ? "" : WEEKDAYS_SHORT[weekdayOf(iso)] + " " + day
}

/**
 * An ISO day with its year: "11 Sep 2025" — still day first, the year last
 * and no comma (bundle 63). Empty when the day cannot be read.
 */
export function fmtDayYear(iso: string): string {
  const day = fmtDay(iso)

  return day === "" ? "" : day + " " + Number(iso.split("-")[0])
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

  return isoDay(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate())
}

/** An ISO day `n` days on (or back, for a negative `n`). */
export function addDays(iso: string, n: number): string {
  const dt = new Date(dayStart(iso) + n * DAY_MS)

  if (Number.isNaN(dt.getTime())) return ""

  return isoDay(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate())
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

  return day === "" ? "" : day + DAY_TIME + clockWat(instant)
}

/**
 * "11 Sep 2025" — the Lagos day an instant falls on, with its year (bundle
 * 63). Empty when unreadable.
 *
 * A bare ISO day — "2025-09-11", as a DATE column arrives — reads as that same
 * day: it parses as UTC midnight, which is 01:00 in Lagos.
 */
export function dayYearWat(instant: string | Date): string {
  const day = watDay(instant)

  return day === "" ? "" : fmtDayYear(day)
}

/**
 * "11 Sep 2025 · 10:00" — an instant with its year and its time, in Lagos:
 * the year form, then the time behind the same separator as "13 Sep · 10:00"
 * (bundles 60 and 63). Empty when unreadable.
 */
export function dayYearTimeWat(instant: string | Date): string {
  const day = dayYearWat(instant)

  return day === "" ? "" : day + DAY_TIME + clockWat(instant)
}

/**
 * "22:22:10" — the Lagos wall clock at an instant, to the second, for the
 * audit feed that is read to the second. Empty when unreadable.
 */
export function clockSecondsWat(instant: string | Date): string {
  const at = inWat(instant)

  if (at === null) return ""

  return clockWat(instant) + ":" + pad2(at.getUTCSeconds())
}

/**
 * "Sep" — the short name of the Lagos month an instant falls in, spelled as
 * the ruled format spells it. Empty when unreadable.
 */
export function monthWat(instant: string | Date): string {
  const day = watDay(instant)

  return day === "" ? "" : MONTHS_SHORT[Number(day.slice(5, 7)) - 1]!
}

/**
 * "Feb 2027" — the Lagos month and year an instant falls in, for a surface
 * that names a month without a day in it. Empty when unreadable.
 *
 * Drawn by the billing drawer's "Next renewal" tile
 * (`Marketing Intelligence.dc.html:8110`, B167 §5). Composed from the two
 * helpers above rather than from a second `Intl` call, so there is one
 * authority on which zone a console date is read in — which is the whole
 * point of `console-dates.test.ts`.
 */
export function monthYearWat(instant: string | Date): string {
  const day = watDay(instant)

  return day === "" ? "" : `${monthWat(instant)} ${day.slice(0, 4)}`
}

/**
 * "13" — the day of the Lagos month an instant falls on, no leading zero, for
 * a chart that labels its columns by date. Empty when unreadable.
 */
export function dayOfMonthWat(instant: string | Date): string {
  const day = watDay(instant)

  return day === "" ? "" : String(Number(day.slice(8, 10)))
}

/**
 * Whether an instant falls on today's Lagos day. False when it cannot be
 * read — nothing is called today on a guess.
 */
export function isTodayWat(
  instant: string | Date,
  now: Date = new Date()
): boolean {
  const day = watDay(instant)

  return day !== "" && day === todayWat(now)
}

/**
 * "Fri 11 Sep" — the Lagos day an instant falls on, weekday first (bundle
 * 63). Empty when unreadable.
 */
export function weekdayDayWat(instant: string | Date): string {
  const day = watDay(instant)

  return day === "" ? "" : weekdayDay(day)
}

/**
 * "Fri 12 Sep · 23:59" — an instant, weekday, day and time, in Lagos (bundle
 * 63). Empty when unreadable.
 */
export function weekdayDayTimeWat(instant: string | Date): string {
  const day = weekdayDayWat(instant)

  return day === "" ? "" : day + DAY_TIME + clockWat(instant)
}

/**
 * "Today · 08:00", "Yesterday · 14:20", and "28 Aug · 15:02" for any other
 * day — an instant's day named relative to today where it can be, always with
 * its clock behind the separator (bundle 63). Today and yesterday are Lagos's
 * days and the clock is WAT. Empty when unreadable.
 */
export function relDayTimeWat(
  instant: string | Date,
  now: Date = new Date()
): string {
  const day = watDay(instant)

  if (day === "") return ""

  const today = todayWat(now)

  if (day === today) return "Today" + DAY_TIME + clockWat(instant)

  if (day === addDays(today, -1))
    return "Yesterday" + DAY_TIME + clockWat(instant)

  return dayTimeWat(instant)
}

/**
 * The Lagos hour at an instant, 0 to 23 — the clock the greeting reads
 * (bundle 63). Null when unreadable.
 */
export function hourWat(instant: string | Date): number | null {
  const at = inWat(instant)

  return at === null ? null : at.getUTCHours()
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
 * "2026-09-14T02:00" — an instant as the WAT wall clock a datetime-local
 * control holds, so a saved time comes back into its picker on the same Lagos
 * clock the console shows it on (bundle 63 ruling 8). Empty when unreadable.
 */
export function datetimeLocalWat(instant: string | Date): string {
  const day = watDay(instant)

  return day === "" ? "" : day + "T" + clockWat(instant)
}

/**
 * The instant a datetime-local control's value names, read on the WAT wall
 * clock — never the browser's zone, which would send a different moment from
 * every reader's machine, nor the server's, which would disagree with the
 * Lagos clock the console shows it back on (bundle 63 ruling 8).
 *
 * "2026-09-14T02:00" is 01:00Z wherever it is typed. Seconds, where a control
 * carries them, are dropped: the console's clock reads to the minute. Null
 * when the value is empty or cannot be read, so the caller refuses rather
 * than sending a time nobody picked.
 */
export function instantFromDatetimeLocalWat(value: string): string | null {
  const parts = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(:\d{2}(\.\d+)?)?$/.exec(
    value
  )

  return parts === null ? null : instantWat(parts[1]!, parts[2]!)
}

/**
 * An ISO day from its parts — the month counted from 0, as Date counts it:
 * isoDay(2026, 8, 3) is "2026-09-03".
 */
export function isoDay(year: number, month: number, date: number): string {
  return year + "-" + pad2(month + 1) + "-" + pad2(date)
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

function pad2(n: number): string {
  return String(n).padStart(2, "0")
}

/**
 * The abbreviations Intl will not give us.
 *
 * `timeZoneName: 'short'` yields "GMT+1" for Africa/Lagos, not "WAT" —
 * verified against this runtime rather than assumed, after assuming
 * otherwise. ICU abbreviates only where CLDR carries one, so Europe/London
 * gives "BST" and Lagos gives an offset; 'long' gives "West Africa Standard
 * Time", whose initials are not WAT either.
 *
 * The canvas draws "STARTS 10:00 WAT", so the abbreviation has to come from
 * somewhere, and for these zones a static map is SAFE in a way it would not
 * generally be: none of them observes daylight saving, so the abbreviation is
 * year-round and cannot go stale on a rule change. A zone that does observe it
 * must NOT be added here — it would be wrong for half the year — and falls
 * through to Intl instead, which gets that case right.
 */
const ZONE_ABBREVIATION: Record<string, string> = {
  "Africa/Lagos": "WAT",
  "Africa/Accra": "GMT",
  "Africa/Abidjan": "GMT",
  "Africa/Nairobi": "EAT",
  "Africa/Johannesburg": "SAST",
}

/**
 * "10:00 WAT" — the wall clock AND its abbreviation, in a named zone.
 *
 * `clockWat` above hardcodes Lagos, which is right for every surface that had
 * one caller: the institution is in Nigeria and so is the reader. The drawn
 * broadcast heading is "STARTS 10:00 WAT" (canvas L76) and the session carries
 * its OWN `timezone`, stored from the picker and served for exactly this — so
 * this one takes the zone rather than assuming it.
 *
 * The difference shows on a phone abroad. Rendering the student's own zone is
 * right for a countdown and wrong for this heading, because the lecture
 * happens at ten o'clock where the university is; and rendering Lagos for a
 * university that is not in Lagos is wrong twice over.
 *
 * Empty string when the instant or the zone cannot be read, matching every
 * other reader here — a bad zone must not take the heading down with it.
 */
export function clockInZone(instant: string | Date, timeZone: string): string {
  const at = instant instanceof Date ? instant : new Date(instant)

  if (Number.isNaN(at.getTime())) return ""

  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZoneName: "short",
    }).formatToParts(at)

    const hour = parts.find((p) => p.type === "hour")?.value ?? ""
    const minute = parts.find((p) => p.type === "minute")?.value ?? ""
    const zone =
      ZONE_ABBREVIATION[timeZone] ??
      parts.find((p) => p.type === "timeZoneName")?.value ??
      ""

    if (hour === "" || minute === "") return ""

    return zone === "" ? `${hour}:${minute}` : `${hour}:${minute} ${zone}`
  } catch {
    // An unknown zone throws rather than falling back, and a heading is not
    // worth a crashed page.
    return ""
  }
}
