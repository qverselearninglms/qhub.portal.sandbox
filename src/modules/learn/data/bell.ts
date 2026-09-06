import type { WireNotification } from "@/services/notificationsApi"

/**
 * The bell.
 *
 * A notification carries a subject and a body, and the strip the canvas draws
 * shows one line and a time. The subject is what the producers write as the
 * headline — an announcement fan-out puts its title there and the whole
 * announcement in the body — so the subject is the line, and the body is not
 * squeezed in beside it.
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
 * "Today 08:00", "Yesterday", "Aug 28" — the canvas's three forms, which are
 * how it distinguishes something that just happened from something that did
 * not.
 */
export function noticeWhen(iso: string | null, now: Date = new Date()): string {
  if (iso === null) return ""

  const at = new Date(iso)
  const day = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`

  const yesterday = new Date(now)
  yesterday.setDate(yesterday.getDate() - 1)

  if (day(at) === day(now)) {
    const hh = String(at.getHours()).padStart(2, "0")
    const mm = String(at.getMinutes()).padStart(2, "0")

    return `Today ${hh}:${mm}`
  }

  if (day(at) === day(yesterday)) return "Yesterday"

  return `${MONTHS[at.getMonth()]} ${at.getDate()}`
}

/** Unread is "not READ", which includes FAILED: nobody has dealt with it. */
export function isUnread(n: WireNotification): boolean {
  return n.status !== "READ"
}

export function toNotice(n: WireNotification): { text: string; when: string } {
  return { text: n.subject, when: noticeWhen(n.createdAt) }
}
