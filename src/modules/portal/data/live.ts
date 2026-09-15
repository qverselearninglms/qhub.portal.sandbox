import {
  addDays,
  clockWat,
  dayTimeWat,
  fmtDay,
  instantWat,
  timePastWat,
  todayWat,
  watDay,
} from "@/modules/portal/data/calendar"
import type { LiveClass } from "@/modules/portal/seed"
import type { WireLiveSession } from "@/services/liveApi"

/**
 * Live classes, as the lecturer's own table draws them — and what the composer
 * has to send to make one.
 *
 * The seed this replaces held five invented classes, three of them already
 * ended with attendance figures, in front of every lecturer in the estate.
 *
 * Every day and clock here is West Africa Time, which is where every
 * institution on this platform is: the picker says "Time · WAT", and "today"
 * is Lagos's day, never the browser's (README bundle 60, DATES).
 */

const LENGTH_MINUTES: Record<string, number> = {
  "30m": 30,
  "45m": 45,
  "1h": 60,
  "2h": 120,
}

/**
 * What the composer picked, turned into the two instants the API stores.
 *
 * The date control (IP36:1538-1556) hands up the picked day as an ISO day,
 * "2027-01-04", beside the WAT time chip and the length chip. The day carries
 * its own year, so a January class scheduled in December lands in January of
 * the next year rather than on a guess from the clock. The arithmetic lives
 * here rather than in the page so it has one home and a test.
 *
 * Null when the day, time or length cannot be read. The caller refuses rather
 * than sending a time nobody chose.
 */
export function toSchedule(pick: {
  dayIso: string
  time: string
  dur: string
}): { startsAt: string; endsAt: string; timezone: string } | null {
  const minutes = LENGTH_MINUTES[pick.dur]
  // The wall clock the lecturer picked, in WAT — the zone the time chips are
  // labelled with.
  const startsAt = instantWat(pick.dayIso, pick.time)

  if (minutes === undefined || startsAt === null) return null

  const end = new Date(new Date(startsAt).getTime() + minutes * 60_000)

  return {
    startsAt,
    endsAt: end.toISOString(),
    // The column exists because the picker is a wall clock, and knowing which
    // wall is the difference between 10am and 11am.
    timezone: "Africa/Lagos",
  }
}

/**
 * The composer's "when": the picked day as fmtDay draws it, then the time
 * chip (IP36:2373, IP36:2378).
 */
export function scheduleWhen(dayIso: string, time: string): string {
  return fmtDay(dayIso) + " · " + time
}

/**
 * The bell's receipt once the server has the class (IP36:2386).
 *
 * `when` is scheduleWhen's, so the receipt names the day and time exactly as
 * they were picked.
 */
export function scheduledReceipt(course: string, when: string): string {
  return (
    "Live class scheduled — " +
    course +
    " · " +
    when +
    " WAT · it appears on your students' Live classes list; the room opens when you enter it"
  )
}

/**
 * The time chips the composer offers, in WAT (IP37:2428).
 */
export const TIMES = ["08:00", "10:00", "12:00", "14:00", "16:00", "18:00"]

/** One time chip, in the style tokens the canvas's chip() binds to it. */
export type TimeChip = {
  label: string
  onClick: () => void
  color: string
  bg: string
  brd: string
  cursor: string
  disabled: boolean
}

/**
 * The time chips for the picked day (IP37:1606, IP37:2428-2429, README
 * bundles 60 and 63).
 *
 * A chip is the canvas's chip(): accent when picked, plain otherwise. On
 * today's date an hour that has already gone by in WAT is DISABLED — visibly a
 * chip that exists but is closed (README bundle 63): it keeps its border,
 * loses its background, its text drops to var(--txt4), and it has a default
 * cursor and nothing to press. Never the day cell's plain treatment, which has
 * no border at all. Until a day is picked every chip is live, as the canvas
 * lets the time be chosen first.
 */
export function timeChips(
  dayIso: string,
  sel: string | null,
  pick: (time: string) => void,
  now: Date = new Date()
): TimeChip[] {
  return TIMES.map((t) => {
    const past = dayIso !== "" && timePastWat(dayIso, t, now)
    const on = !past && sel === t

    return {
      label: t,
      disabled: past,
      cursor: past ? "default" : "pointer",
      color: past ? "var(--txt4)" : on ? "var(--accent)" : "var(--txt2)",
      bg: on ? "var(--accent-soft)" : "transparent",
      brd: on ? "var(--accent-brd)" : "var(--line-strong)",
      onClick: past ? () => {} : () => pick(t),
    }
  })
}

/**
 * The picked time, kept only while it is still ahead on the picked day.
 *
 * Picking today after an hour that has already gone by clears that hour
 * rather than holding it: the Schedule button's gate (the canvas's lvReady)
 * wants a time, so it stays muted until a live one is chosen. No message —
 * the disabled chip is the explanation the canvas draws.
 */
export function liveTime(
  dayIso: string,
  time: string | null,
  now: Date = new Date()
): string | null {
  if (time === null || dayIso === "") return time

  return timePastWat(dayIso, time, now) ? null : time
}

/**
 * "20 Sep · 09:00", from the instant the server stored — read back in WAT.
 *
 * In WAT, not the viewer's own zone, because the picker that wrote it is
 * labelled "Time · WAT". Reading back in local time makes the round trip
 * disagree with itself for anyone outside Nigeria: pick 10:00, save, and the
 * table says 03:00. It agrees by accident on a Lagos machine, which is
 * precisely how that ships unnoticed. Today and tomorrow are Lagos's days.
 */
export function when(iso: string, now: Date = new Date()): string {
  const day = watDay(iso)

  if (day === "") return ""

  const clock = clockWat(iso)
  const today = todayWat(now)

  if (day === today) return `Today · ${clock}`

  if (day === addDays(today, 1)) return `Tomorrow · ${clock}`

  return dayTimeWat(iso)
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
