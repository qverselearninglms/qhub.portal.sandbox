import {
  addDays,
  clockWat,
  dayTimeWat,
  dayWat,
  todayWat,
  watDay,
} from "@/modules/portal/data/calendar"
import type { MessageThread, StudentMessage } from "@/modules/portal/seed"
import type { WireMessage, WireMessageThread } from "@/services/messagesApi"

/**
 * Conversations, as the staff inbox draws them.
 *
 * The seed this replaces held two students nobody had ever taught, the same
 * two for every lecturer in the estate.
 *
 * Every day and clock is WAT, and today and yesterday are Lagos's days, not
 * the browser's (README bundle 60).
 */

export function toStaffMessage(m: WireMessage): StudentMessage {
  return {
    // "me" is the lecturer reading it; "them" is the student. The same row is
    // one to one side and the other to the other, which is why the server
    // answers `mine` rather than naming a side.
    who: m.mine ? "me" : "them",
    when: sentAt(m.sentAt),
    text: m.body,
  }
}

export function toStaffThread(t: WireMessageThread): MessageThread {
  return {
    id: String(t.id),
    student: t.name,
    matric: t.matric ?? "",
    course: t.courseCode ?? "",
    when: lastAt(t.lastAt),
    unread: t.unread,
    msgs: t.messages.map(toStaffMessage),
  }
}

/** "14:32", "Yesterday 22:03", "12 Aug · 09:15". */
export function sentAt(iso: string, now: Date = new Date()): string {
  const day = watDay(iso)

  if (day === "") return ""

  const clock = clockWat(iso)
  const today = todayWat(now)

  if (day === today) return clock

  if (day === addDays(today, -1)) return `Yesterday ${clock}`

  return dayTimeWat(iso)
}

/** The row's own time: the last thing said, scanned rather than read. */
export function lastAt(iso: string | null, now: Date = new Date()): string {
  if (iso === null) return ""

  const day = watDay(iso)

  if (day === "") return ""

  const today = todayWat(now)

  if (day === today) return clockWat(iso)

  if (day === addDays(today, -1)) return "Yesterday"

  return dayWat(iso)
}
