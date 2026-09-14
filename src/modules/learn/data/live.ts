import type { LiveClass } from "@/modules/learn/components/LiveClasses"
import {
  addDays,
  clockWat,
  dayTimeWat,
  todayWat,
  watDay,
} from "@/modules/portal/data/calendar"
import type { WireLiveSession } from "@/services/liveApi"

/**
 * A scheduled class, as the student's list draws it.
 *
 * The badge is a fact about the session and the reader together: LIVE NOW
 * because the lecturer has arrived, UPCOMING because they have not. PRESENT
 * and ABSENT belong to classes that have finished and are a verdict from the
 * register — which is written server-side from presence, so this mapper does
 * not compute them and a past session simply carries neither.
 */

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

export function toLiveClass(
  s: WireLiveSession,
  now: Date = new Date()
): LiveClass {
  const started = s.hostJoinedAt !== null
  const live = s.status === "LIVE" && started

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
    badge: live ? "LIVE NOW" : "UPCOMING",
    // The join is drawn whenever there is a room, and the label says whether
    // it is open — the canvas's own distinction between a class you can enter
    // and one you cannot yet.
    join: {
      label: live ? "Join in Qverse" : `Join opens ${clockWat(s.startsAt)}`,
      open: live,
    },
    course: s.courseCode,
    sessionId: s.id,
  }
}
