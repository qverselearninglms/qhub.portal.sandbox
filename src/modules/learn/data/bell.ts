import {
  addDays,
  dayWat,
  relDayTimeWat,
  todayWat,
  watDay,
} from "@/modules/portal/data/calendar"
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

/**
 * "Today · 08:00", "Yesterday", "28 Aug" — the canvas's three forms, which are
 * how it distinguishes something that just happened from something that did
 * not (SA39:1428-1430). Day first, and today and yesterday are Lagos's days,
 * with a WAT clock (README bundle 60); today's clock sits behind the separator
 * every relative form takes (README bundle 63).
 */
export function noticeWhen(iso: string | null, now: Date = new Date()): string {
  if (iso === null) return ""

  const day = watDay(iso)

  if (day === "") return ""

  const today = todayWat(now)

  if (day === today) return relDayTimeWat(iso, now)

  if (day === addDays(today, -1)) return "Yesterday"

  return dayWat(iso)
}

/** Unread is "not READ", which includes FAILED: nobody has dealt with it. */
export function isUnread(n: WireNotification): boolean {
  return n.status !== "READ"
}

export function toNotice(n: WireNotification): { text: string; when: string } {
  return { text: n.subject, when: noticeWhen(n.createdAt) }
}
