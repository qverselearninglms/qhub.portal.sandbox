import { MONTHS_SHORT, isoDay, todayWat, watDay } from "@/lib/datetime"

/**
 * The period, short enough for its column.
 *
 * Full ISO dates overflow the 120px the draft gives this column and collide
 * with the one beside it. A range inside one month collapses to that month; a
 * range inside one year drops the repeated year.
 *
 * Day first, and read on the Lagos calendar with the ruled month names, never
 * the browser's zone or locale (bundle 63 ruling 8): a period that starts on
 * the 1st starts on the 1st for a reader in Los Angeles too, and September is
 * "Sep", not "Sept".
 */
export function formatPeriod(start: string | null, end: string | null): string {
  if (!start || !end) return "—"

  const from = parts(start)
  const to = parts(end)

  if (from === null || to === null) return "—"

  if (from.year === to.year) {
    if (from.month === to.month) {
      return `${from.date}–${to.date} ${to.name}`
    }

    return `${from.date} ${from.name} – ${to.date} ${to.name}`
  }

  return `${from.name} ${from.year} – ${to.name} ${to.year}`
}

/**
 * The generate dialog's default period: the month up to today, as the
 * input[type=date] values hold it — "YYYY-MM-DD", a machine format that does
 * not change.
 *
 * Today is Lagos's day (bundle 60), and the dialog prints both ends on the
 * Lagos calendar (bundle 63 ruling 8), so for the hour after Lagos midnight a
 * UTC day would print yesterday as the period's end. The start is the same
 * day a month earlier, counted as Date's own month arithmetic counts it.
 */
export function defaultPeriod(now: Date = new Date()): {
  start: string
  end: string
} {
  const end = todayWat(now)
  const [year, month, date] = end.split("-").map(Number)
  const start = new Date(Date.UTC(year!, month! - 2, date!))

  return {
    start: isoDay(
      start.getUTCFullYear(),
      start.getUTCMonth(),
      start.getUTCDate()
    ),
    end,
  }
}

/** An instant's Lagos year, month, date and month name. Null if unreadable. */
function parts(instant: string): {
  year: number
  month: number
  date: number
  name: string
} | null {
  const day = watDay(instant)

  if (day === "") return null

  const month = Number(day.slice(5, 7)) - 1

  return {
    year: Number(day.slice(0, 4)),
    month,
    date: Number(day.slice(8, 10)),
    name: MONTHS_SHORT[month]!,
  }
}
