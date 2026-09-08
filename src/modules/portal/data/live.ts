import type { LiveClass } from "@/modules/portal/seed"
import type { WireLiveSession } from "@/services/liveApi"

/**
 * Live classes, as the lecturer's own table draws them — and what the composer
 * has to send to make one.
 *
 * The seed this replaces held five invented classes, three of them already
 * ended with attendance figures, in front of every lecturer in the estate.
 */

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

/**
 * West Africa Time, which is where every institution on this platform is.
 *
 * A fixed offset, not a lookup: Lagos does not observe daylight saving, so the
 * hour a lecturer picks is the hour it is, all year. The picker says "Time ·
 * WAT" and this is that promise kept.
 */
const WAT_OFFSET_HOURS = 1

const LENGTH_MINUTES: Record<string, number> = {
  "30m": 30,
  "45m": 45,
  "1h": 60,
  "2h": 120,
}

/**
 * The composer's display strings, turned into the two instants the API stores.
 *
 * The picker hands back "Sep 12 · 10:00" and "1h", because that is what the
 * drawn controls produce. Both are read here rather than in the page so the
 * arithmetic has one home and a test — the stored columns are real UTC
 * instants precisely because a display string does not survive arithmetic.
 *
 * Null when the label cannot be read. The caller refuses rather than sending a
 * time nobody chose.
 */
export function toSchedule(
  when: string,
  duration: string,
  now: Date = new Date()
): { startsAt: string; endsAt: string; timezone: string } | null {
  const match = /^([A-Z][a-z]{2})\s+(\d{1,2})\s+·\s+(\d{2}):(\d{2})$/.exec(
    when.trim()
  )

  if (match === null) return null

  const month = MONTHS.indexOf(match[1]!)
  const day = Number(match[2])
  const hour = Number(match[3])
  const minute = Number(match[4])
  const minutes = LENGTH_MINUTES[duration]

  if (month === -1 || minutes === undefined) return null
  if (day < 1 || day > 31 || hour > 23 || minute > 59) return null

  // The wall clock the lecturer picked, before the zone is applied. The year
  // is the composer's one unasked question — same guess, and same reason, as
  // the discussions composer's deadline: one place to correct when Design
  // draws the real date control.
  const wall = new Date(Date.UTC(now.getFullYear(), month, day, hour, minute))

  // A day that does not exist in that month — "Feb 31" — rolls over, and a
  // class in the wrong month is worse than no class. Checked HERE, on the
  // wall clock, where the month and day are still exactly what was picked:
  // after the offset an early class legitimately sits in the previous month.
  if (wall.getUTCMonth() !== month) return null

  const start = new Date(wall.getTime() - WAT_OFFSET_HOURS * 3_600_000)
  const end = new Date(start.getTime() + minutes * 60_000)

  return {
    startsAt: start.toISOString(),
    endsAt: end.toISOString(),
    // The column exists because the picker is a wall clock, and knowing which
    // wall is the difference between 10am and 11am.
    timezone: "Africa/Lagos",
  }
}

/**
 * "Sep 20 · 09:00", from the instant the server stored — read back in WAT.
 *
 * In WAT, not the viewer's own zone, because the picker that wrote it is
 * labelled "Time · WAT". Reading back in local time makes the round trip
 * disagree with itself for anyone outside Nigeria: pick 10:00, save, and the
 * table says 03:00. It agrees by accident on a Lagos machine, which is
 * precisely how that ships unnoticed.
 */
export function when(iso: string, now: Date = new Date()): string {
  const at = inWat(new Date(iso))

  if (Number.isNaN(at.getTime())) return ""

  const clock = `${pad(at.getUTCHours())}:${pad(at.getUTCMinutes())}`
  const today = inWat(now)

  if (sameDay(at, today)) return `Today · ${clock}`

  const tomorrow = new Date(today.getTime() + 86_400_000)

  if (sameDay(at, tomorrow)) return `Tomorrow · ${clock}`

  return `${MONTHS[at.getUTCMonth()]} ${at.getUTCDate()} · ${clock}`
}

/**
 * The same instant, shifted so the UTC getters read WAT wall-clock parts.
 *
 * A shift-and-read-UTC rather than a locale format, because every other date
 * in this module is arithmetic on instants and one style is easier to keep
 * right than two.
 */
function inWat(at: Date): Date {
  return new Date(at.getTime() + WAT_OFFSET_HOURS * 3_600_000)
}

/** "1h", "45m" — the length, read back off the two instants. */
export function length(startsAt: string, endsAt: string): string {
  const from = new Date(startsAt).getTime()
  const to = new Date(endsAt).getTime()

  if (Number.isNaN(from) || Number.isNaN(to) || to <= from) return ""

  const minutes = Math.round((to - from) / 60_000)

  if (minutes < 60) return `${minutes}m`
  if (minutes % 60 === 0) return `${minutes / 60}h`

  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`
}

/**
 * One row of the lecturer's table.
 *
 * ATTENDANCE is null and PRESENT empty on every row, because the endpoint
 * carries neither — the register is written per class schedule, and a class
 * scheduled here has no recurring slot to write to. The table already draws
 * an empty cell for a class that has not happened; this is the same honesty
 * for one that has.
 */
export function toStaffLiveClass(
  s: WireLiveSession,
  now: Date = new Date()
): LiveClass | null {
  // The table's own status map has three keys and is read by destructuring, so
  // a status it does not draw is a crash rather than a blank cell. `mine`
  // answers only SCHEDULED and LIVE today, which makes this unreachable — and
  // that is exactly the kind of guarantee that changes without anybody
  // revisiting the surface that depended on it.
  if (s.status !== "SCHEDULED" && s.status !== "LIVE" && s.status !== "ENDED") {
    return null
  }

  return {
    course: s.courseCode ?? "",
    title: s.title,
    when: when(s.startsAt, now),
    dur: length(s.startsAt, s.endsAt),
    // The server owns the host and does not answer it. It used to be a
    // hardcoded person's name shown to every lecturer in the estate.
    host: "",
    status: s.status,
    // Neither has a source. `mine` carries no attendance, and a class with no
    // recurring slot has no register to write one to — so the cell stays the
    // empty one the table already draws for a class that has not happened.
    att: null,
    present: "",
  }
}

/** Both already shifted into WAT, so these are WAT calendar days. */
function sameDay(a: Date, b: Date): boolean {
  return (
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth() &&
    a.getUTCDate() === b.getUTCDate()
  )
}

function pad(n: number): string {
  return String(n).padStart(2, "0")
}
