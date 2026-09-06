import type { LiveClass } from "@/modules/learn/components/LiveClasses"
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

/** "Tomorrow · 10:00 WAT", "Aug 26", "started 09:00" — the canvas's forms. */
export function when(iso: string, now: Date = new Date()): string {
  const at = new Date(iso)
  const day = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
  const clock = `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`

  const tomorrow = new Date(now)
  tomorrow.setDate(tomorrow.getDate() + 1)

  if (day(at) === day(now)) return `Today · ${clock}`
  if (day(at) === day(tomorrow)) return `Tomorrow · ${clock}`

  return `${MONTHS[at.getMonth()]} ${at.getDate()} · ${clock}`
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
      live
        ? `started ${when(s.hostJoinedAt!, now).split("· ")[1]}`
        : when(s.startsAt, now),
    ]
      .filter((part) => part !== "")
      .join(" · "),
    badge: live ? "LIVE NOW" : "UPCOMING",
    // The join is drawn whenever there is a room, and the label says whether
    // it is open — the canvas's own distinction between a class you can enter
    // and one you cannot yet.
    join: {
      label: live
        ? "Join in Qverse"
        : `Join opens ${when(s.startsAt, now).split("· ")[1]}`,
      open: live,
    },
    course: s.courseCode,
    sessionId: s.id,
  }
}
