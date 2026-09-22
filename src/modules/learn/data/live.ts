import type { LiveClass } from "@/modules/learn/components/LiveClasses"
import {
  addDays,
  clockWat,
  dayTimeWat,
  dayWat,
  todayWat,
  watDay,
} from "@/modules/portal/data/calendar"
import type { WireLiveSession } from "@/services/liveApi"

/**
 * A class, as the student's list draws it.
 *
 * The badge is a fact about the session and the reader together: LIVE NOW
 * because the lecturer has arrived, UPCOMING because they have not. PRESENT,
 * ABSENT and EXCUSED belong to classes that have finished and are a verdict
 * from the register, which is written server-side — so this mapper reads one
 * off the wire rather than computing it, and draws the unmeasured face when
 * the class took no register at all.
 */

/**
 * Q105: the room opens a quarter of an hour before the class starts, and the
 * join's label names THAT time rather than the start.
 *
 * The join used to open only once the host was in, which made the waiting
 * room the canvas draws unreachable and made the page's own promise — "the
 * room opens 15 minutes before" — false on every row under it.
 */
const JOIN_OPENS_MS = 15 * 60_000

/** Q99: unmeasured is an em dash, never a number and never a verdict. */
const UNMEASURED = "—"

/**
 * The ENDED half of `mine`, which the endpoint answers in the same array as
 * the upcoming rows (W4-LIVE-BE-2).
 *
 * A student's finished class carries the register's verdict about THEM and
 * nothing about anybody else. These fields are declared here rather than on
 * `WireLiveSession` because src/services/liveApi.ts is another slice's file
 * in this wave; they are optional, so an upcoming row satisfies the type
 * unchanged.
 */
export type WireEndedHalf = {
  /** When the class actually finished. The register's window closes here. */
  endedAt?: string | null
  /**
   * The register's verdict about this student, or null when the class took no
   * register — a class swept with no provider evidence measured nothing, and
   * that is not an absence the student earned.
   */
  attendanceStatus?: "PRESENT" | "ABSENT" | "LATE" | "EXCUSED" | null
  /** The register's own minutes. Null alongside a null verdict. */
  minutesInRoom?: number | null
}

/**
 * "Tomorrow · 10:00", "26 Aug · 10:00", "started 09:00" — the canvas's forms,
 * day first and in WAT (README bundle 60).
 *
 * The lecturer picked the time on a WAT clock, and "today" is Lagos's day, so
 * a student reading from another zone sees the class when it is held rather
 * than when their browser would put it.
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

/**
 * `now` has no default on purpose.
 *
 * The fifteen-minute window below only opens if somebody keeps re-reading the
 * clock, and the caller is the only place that can: a default here would let
 * a render-time `new Date()` stand in for a tick, and the door would open
 * whenever the page happened to re-render rather than at 09:45. Requiring the
 * argument makes that wiring a typecheck rather than a hope — the student
 * page hands in the clock it ticks (page.tsx), and a caller that forgets
 * fails the build instead of shipping a window that never opens.
 */
export function toLiveClass(
  s: WireLiveSession & WireEndedHalf,
  now: Date
): LiveClass {
  if (s.status === "ENDED") return endedClass(s)

  const started = s.hostJoinedAt !== null
  const live = s.status === "LIVE" && started
  // Q105. A LIVE room is open whether or not the lecturer is still in it —
  // that is the waiting-for-host state the canvas draws, and a host who drops
  // returns the room to WAITING rather than closing it. A SCHEDULED one opens
  // fifteen minutes before it starts and closes when it was due to end.
  const opensAt = new Date(new Date(s.startsAt).getTime() - JOIN_OPENS_MS)
  const open =
    s.status === "LIVE" ||
    (s.status === "SCHEDULED" &&
      now.getTime() >= opensAt.getTime() &&
      now.getTime() < new Date(s.endsAt).getTime())

  return {
    title: s.title,
    // The course and the time, and nothing invented between them. A session
    // whose lecturer has not arrived says so rather than implying a start.
    meta: [
      s.courseCode,
      live ? `started ${clockWat(s.hostJoinedAt!)}` : when(s.startsAt, now),
    ]
      .filter((part) => part !== "")
      .join(" · "),
    // The badge still waits for the lecturer: a room you may sit in is not a
    // class in progress.
    badge: live ? "LIVE NOW" : "UPCOMING",
    // The join is drawn whenever there is a room, and the label says whether
    // it is open — the canvas's own distinction between a class you can enter
    // and one you cannot yet.
    join: {
      label: open ? "Join in Qverse" : `Join opens ${clockWat(opensAt)}`,
      open,
    },
    course: s.courseCode,
    sessionId: s.id,
  }
}

/**
 * A finished class, carrying what the register says about this student.
 *
 * Dated by `startsAt` rather than `endedAt`: it is the day the class was
 * held, which is the day every other row on this surface is dated by, and it
 * is on every row where `endedAt` is the host's own closing instant.
 *
 * No join — the room is gone — and no recording: `mine` carries no flag for
 * one, and a "Watch recording" button on a class that has none is a promise
 * the list cannot keep.
 */
function endedClass(s: WireLiveSession & WireEndedHalf): LiveClass {
  const [badge, clause] = verdict(
    s.attendanceStatus ?? null,
    s.minutesInRoom ?? null
  )

  return {
    title: s.title,
    meta: [s.courseCode, dayWat(s.startsAt), clause]
      .filter((part) => part !== "")
      .join(" · "),
    badge,
    course: s.courseCode,
    sessionId: s.id,
  }
}

/**
 * The register's verdict as a badge and the sentence under it.
 *
 * PRESENT and ABSENT are the canvas's two past-class rows (SA:1629-1630),
 * lifted word for word. The other two verdicts the register can hold are not
 * drawn on this surface, and neither drawn row is true of them:
 *
 * - LATE is counted as having attended by the institution's own rule — the
 *   same rule the lecturer's present/total and the student's own rate use
 *   (LiveRegisterService::ATTENDED) — so it takes the attended row rather
 *   than a sentence invented for it here.
 * - EXCUSED is neither attended nor missed: it leaves the figure alone. It
 *   takes the register's own drawn chip (IP:2836-2837, warn) and no sentence,
 *   because withholding a clause is honest where inventing one is not.
 * - Null is unmeasured. Q99's rule, and wave 1's close-out: a class swept
 *   with no evidence draws the em dash, never ABSENT, and says why in the
 *   words the home tile already uses.
 */
function verdict(
  status: WireEndedHalf["attendanceStatus"],
  minutes: number | null
): [LiveClass["badge"], string] {
  if (status === "PRESENT" || status === "LATE") {
    // Q107 and Q110: a figure only when it is the ledger's, and never a zero
    // — the room measured nothing for a verdict a lecturer wrote by hand, and
    // "0 min in the room" beside "you attended" reads as a contradiction.
    const inRoom =
      minutes === null || minutes <= 0 ? "" : ` · ${minutes} min in the room`

    return ["PRESENT", `you attended${inRoom}`]
  }

  if (status === "ABSENT") {
    return [
      "ABSENT",
      "you missed it — the recording does not count as attendance",
    ]
  }

  if (status === "EXCUSED") return ["EXCUSED", ""]

  return [UNMEASURED, "no register taken yet"]
}
