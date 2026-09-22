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
 * What an ENDED row carries beyond the seven keys every row has.
 *
 * `mine` now answers one list with both halves in it (W4-LIVE-BE-2): the
 * upcoming rows unchanged, then this semester's finished ones with the
 * register's own figures on them. The keys are optional because an upcoming
 * row does not carry them, and `present`/`total` are null — never zero — when
 * the class produced nothing to count: no register at all, or a register whose
 * every row is EXCUSED and therefore out of the denominator. The server
 * decides that, so this never divides by zero.
 *
 * It is declared here rather than on `WireLiveSession` because that type lives
 * in the live API client, which belongs to another slice of this wave.
 */
export type WireEndedClass = {
  /** When the class actually finished. The register's window closes here. */
  endedAt?: string | null
  present?: number | null
  total?: number | null
}

/** Unmeasured, everywhere it is drawn: an em dash, never a zero. */
export const UNMEASURED = "—"

/**
 * Why a finished class has no attendance figure, in the words the student's
 * home tile and their own live list already use (learn/data/live.ts:205).
 *
 * A class swept with no provider evidence writes no register at all (wave 1's
 * evidence gate), and a register nobody took is not a room full of absentees.
 */
export const NO_REGISTER = "no register taken yet"

/**
 * One row of the lecturer's table.
 *
 * ATTENDANCE is the register's, for a class that has ended and took one:
 * present over the roster it was taken from, as a percentage beside the two
 * counts. A class still to come has no attendance and draws none; a class that
 * ended unmeasured draws the em dash and says why in words, because 0% is a
 * figure nobody earned.
 */
export function toStaffLiveClass(
  s: WireLiveSession & WireEndedClass,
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

  // Both counts, or neither. A percentage is drawn only from a register that
  // counted somebody: the server already answers null for the class that took
  // none and for the one whose every row was excused, and this refuses to
  // invent a denominator of its own on top of that.
  const present = s.present
  const total = s.total
  const measured =
    s.status === "ENDED" &&
    typeof present === "number" &&
    typeof total === "number" &&
    total > 0

  return {
    course: s.courseCode ?? "",
    title: s.title,
    when: when(s.startsAt, now),
    dur: length(s.startsAt, s.endsAt),
    // The server owns the host and does not answer it. It used to be a
    // hardcoded person's name shown to every lecturer in the estate.
    host: "",
    status: s.status,
    // Null is "no figure", which the table draws as an empty cell on a class
    // that has not happened and as the em dash on one that has.
    att: measured ? Math.round((present / total) * 100) : null,
    present: measured
      ? `${present.toLocaleString()} of ${total.toLocaleString()}`
      : "",
  }
}

/**
 * The register of one finished class, as the room recorded it
 * (GET /live/sessions/{uuid}/register).
 *
 * `secondsInRoom` and `windowSeconds` are the machine's figures and stay
 * beside whatever overruled them; `windowSeconds` is null when the host never
 * arrived or the class has no end stamped on it, so the "of" clause has
 * nothing to name.
 *
 * `correctedBy` is the test for a correction made HERE, and the only one:
 * `source === null` is also true of a verdict carried in from a lecturer's
 * hand-marked weekly slot, which has no author to name.
 */
export type WireRegisterRow = {
  studentId: number
  name: string
  matric: string
  secondsInRoom: number
  windowSeconds: number | null
  status: RegisterVerdict
  source: string | null
  correctedBy: string | null
  reason: string | null
  correctedAt: string | null
}

/**
 * Every verdict a register row can hold.
 *
 * Four, not three: LATE and EXCUSED never come from the sweep, but both reach
 * a register carried in from a lecturer's hand-marked weekly slot, so the
 * screen has to draw all four.
 */
export type RegisterVerdict = "PRESENT" | "ABSENT" | "LATE" | "EXCUSED"

/** The three a lecturer may correct a row TO — the drawn chips (IP:2847). */
export type Correction = "PRESENT" | "ABSENT" | "EXCUSED"

export const CORRECTIONS: readonly Correction[] = [
  "PRESENT",
  "ABSENT",
  "EXCUSED",
]

/** The modal's own title (IP:2838). */
export function registerTitle(course: string, title: string): string {
  return `Register — ${course} · ${title}`
}

/** The line under it, verbatim (IP:807). */
export const REGISTER_SUBTITLE =
  "The register as the room recorded it — present after 10 minutes inside your window. Correct a row and the correction is logged with your name beside the machine's figure."

/**
 * The IN THE ROOM cell: the machine's figure, in whole minutes (IP:2828).
 *
 * The em dash is for somebody the room never saw, which is the canvas's own
 * treatment for that row — a zero-minute figure reads as a measurement, and
 * there was none. Whole minutes are floored rather than rounded because they
 * are the server's own (it divides the same seconds by 60 for the student's
 * list), and two clocks disagreeing in front of the lecturer is the thing this
 * column exists to prevent.
 *
 * The window loses its clause rather than inventing one when the server has no
 * window to name: a class whose host never arrived measured nobody against
 * anything.
 */
export function inTheRoom(
  secondsInRoom: number,
  windowSeconds: number | null
): string {
  if (secondsInRoom <= 0) return UNMEASURED

  const minutes = Math.floor(secondsInRoom / 60)

  if (windowSeconds === null || windowSeconds <= 0) return `${minutes}m`

  return `${minutes}m of ${Math.floor(windowSeconds / 60)}m`
}

/**
 * The RECORDED pill's tone: [colour, background] (IP:2833-2834).
 *
 * PRESENT and EXCUSED are drawn. LATE is not — the canvas's seed holds only
 * PRESENT and ABSENT, so its ternary's default arm was written for ABSENT and
 * never saw a third verdict. Drawing LATE in the negative tone would colour a
 * student who attended as one who did not, so it takes PRESENT's: the student
 * app, reading the same register, already resolves LATE to "you attended"
 * (learn/data/live.ts:186). The label still says LATE.
 */
export function verdictTone(status: string): [string, string] {
  if (status === "PRESENT" || status === "LATE") {
    return ["var(--accent)", "var(--accent-soft)"]
  }

  if (status === "EXCUSED") return ["var(--warn)", "var(--warn-bg)"]

  return ["var(--neg)", "var(--neg-bg)"]
}

/**
 * The CORRECT TO chips on a row: the three, less the verdict it already holds
 * (IP:2847).
 *
 * A row recorded LATE keeps all three, because LATE is not one of them —
 * there is no chip to leave out.
 */
export function correctionChips(current: string): Correction[] {
  return CORRECTIONS.filter((c) => c !== current)
}

/**
 * Whether the staged correction can be saved (IP:2843, IP:2848-2849).
 *
 * The reason is the whole of the gate: a correction nobody explained is not
 * reviewable afterwards, which is what the promise "corrections are logged"
 * is worth. Spaces are not a reason — the server trims and refuses one too,
 * so a Save that sent them would earn a 422 for a control that looked ready.
 */
export function canSaveCorrection(reason: string): boolean {
  return reason.trim() !== ""
}

/** The bell line a saved correction earns (IP:2842). */
export function correctedNotice(
  name: string,
  to: string,
  course: string,
  reason: string
): string {
  return `${name} corrected to ${to} on ${course} — “${reason.trim()}” · logged beside the room's own figure; the sweep never overwrites your correction`
}

/** The note under the table, once this session has corrected a row (IP:2846). */
export function correctionsNote(corrections: number): string {
  return `${corrections} correction${corrections === 1 ? "" : "s"} this session — each is logged with your name; the machine's figure stays visible in the audit trail.`
}

/**
 * Who overruled the room on this row, beside the machine's own figure — the
 * ruling's whole point (README 1138-1139).
 *
 * The canvas draws no corrected row (its seed has none), so this takes the
 * secondary-line treatment the STUDENT cell already uses for the matric. The
 * reason is not repeated here: it travelled into the log, which is where the
 * ruling puts it and where the machine's replaced figure is kept too.
 *
 * Null for a verdict carried in from a hand-marked weekly slot: it has
 * `source === null` like a correction but nobody's name on it, and drawing it
 * as a correction with a missing author would be inventing an author.
 */
export function correctorLine(row: {
  correctedBy: string | null
}): string | null {
  const by = (row.correctedBy ?? "").trim()

  return by === "" ? null : `Corrected by ${by}`
}
