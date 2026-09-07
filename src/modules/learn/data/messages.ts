import type {
  Message,
  MessageThread,
  Recipient,
} from "@/modules/learn/components/Messages"
import type {
  WireMessage,
  WireMessageThread,
  WireRecipient,
} from "@/services/messagesApi"

/**
 * Conversations, as the student's Messages screen draws them.
 *
 * The fixture this replaces put the same exchange with "Dr. F. Adeyemi" in
 * front of every student in the estate — including students on courses he
 * does not teach, and institutions he does not work at.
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
 * "14:32", "Yesterday 22:03", "12 Aug 09:15".
 *
 * A conversation is read by when things were said relative to each other, so
 * today's messages carry a clock, yesterday's say so, and older ones take a
 * date — at which point the clock alone would be ambiguous.
 */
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

/**
 * The inbox row's own time — the last thing said, and no clock.
 *
 * The row is scanned, not read: "Yesterday" answers what it is for, and the
 * minute it happened is in the conversation itself.
 */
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

export function toMessage(
  m: WireMessage,
  otherName: string,
  now: Date = new Date()
): Message {
  return {
    who: m.mine ? "You" : otherName,
    mine: m.mine,
    when: sentAt(m.sentAt, now),
    text: m.body,
  }
}

export function toThread(
  t: WireMessageThread,
  now: Date = new Date()
): MessageThread {
  return {
    id: String(t.id),
    name: t.name,
    course: t.courseCode ?? "",
    when: lastAt(t.lastAt, now),
    unread: t.unread,
    messages: t.messages.map((m) => toMessage(m, t.name, now)),
  }
}

/**
 * "CSC 201 · Data structures" — who you may write to, and about what.
 *
 * The course is part of the identity rather than a detail: the same lecturer
 * teaching two of your courses is two people to write to, because the thread
 * is about one of them.
 */
export function toRecipient(r: WireRecipient): Recipient {
  return {
    id: recipientId(r),
    name: r.name,
    sub: [r.courseCode ?? "", r.courseTitle ?? ""]
      .filter((part) => part !== "")
      .join(" · "),
  }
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

/**
 * "<who>:<offering>" — who to write to, and about which course.
 *
 * Both halves, because the thread is about one course: the same lecturer
 * teaching two of yours is two recipients, and a key that was only the
 * lecturer would send the second one's message into the first one's thread.
 */
export function recipientId(r: WireRecipient): string {
  return `${r.lecturerId ?? r.studentId ?? 0}:${r.offeringId}`
}

/** Reads that key back into what the send call needs. */
export function recipientParts(
  id: string
): { to: number; offeringId: number } | null {
  const [to, offeringId] = id.split(":").map(Number)

  if (!Number.isFinite(to) || !Number.isFinite(offeringId)) return null
  if (to === 0 || offeringId === 0) return null

  return { to: to!, offeringId: offeringId! }
}
