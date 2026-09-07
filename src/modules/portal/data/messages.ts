import type { MessageThread, StudentMessage } from "@/modules/portal/seed"
import type { WireMessage, WireMessageThread } from "@/services/messagesApi"

/**
 * Conversations, as the staff inbox draws them.
 *
 * The seed this replaces held two students nobody had ever taught, the same
 * two for every lecturer in the estate.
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

/** "14:32", "Yesterday 22:03", "12 Aug 09:15". */
export function sentAt(iso: string, now: Date = new Date()): string {
  const at = new Date(iso)

  if (Number.isNaN(at.getTime())) return ""

  const clock = `${pad(at.getHours())}:${pad(at.getMinutes())}`

  if (sameDay(at, now)) return clock

  const yesterday = new Date(now)
  yesterday.setDate(yesterday.getDate() - 1)

  if (sameDay(at, yesterday)) return `Yesterday ${clock}`

  return `${at.getDate()} ${MONTHS[at.getMonth()]} ${clock}`
}

/** The row's own time: the last thing said, scanned rather than read. */
export function lastAt(iso: string | null, now: Date = new Date()): string {
  if (iso === null) return ""

  const at = new Date(iso)

  if (Number.isNaN(at.getTime())) return ""

  if (sameDay(at, now)) return `${pad(at.getHours())}:${pad(at.getMinutes())}`

  const yesterday = new Date(now)
  yesterday.setDate(yesterday.getDate() - 1)

  if (sameDay(at, yesterday)) return "Yesterday"

  return `${at.getDate()} ${MONTHS[at.getMonth()]}`
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

function pad(n: number): string {
  return String(n).padStart(2, "0")
}
