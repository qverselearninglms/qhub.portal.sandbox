import type { ContentKind } from "@/modules/learn/types"
import type { WireCalendarEvent } from "@/services/studentScheduleApi"

/**
 * The week ahead, as the home page's "This week" card draws it.
 *
 * Everything here is derived from what the calendar row actually carries. The
 * canvas also draws DUE / SOON / DONE badges, and none of the three is
 * answerable from a calendar event: an event has a start, not a deadline
 * semantic, and nothing anywhere records that a student finished a thing. A
 * live event is the one exception — the row carries a meeting url, so LIVE is
 * a fact rather than a reading. The rest carry no badge, which is the same
 * rule the assessments row now follows: absence is true, an invented label is
 * not.
 */

const MONTHS = [
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MAY",
  "JUN",
  "JUL",
  "AUG",
  "SEP",
  "OCT",
  "NOV",
  "DEC",
]

export type WeekRow = {
  /** "TODAY" or "SEP" — the canvas puts the month above the day. */
  month: string
  day: string
  /** True on today's rows, which the canvas prints in the negative tone. */
  today: boolean
  kind: ContentKind
  title: string
  meta: string
  badge?: { text: string; tone: string; background: string }
}

/**
 * Moodle's event types are its own free text, so this is a lookup with a
 * default rather than a mapping that must be exhaustive. Anything unknown is
 * `text` — a neutral tile, which says "an entry in your calendar" and claims
 * nothing more.
 */
const KIND: Record<string, ContentKind> = {
  quiz: "quiz",
  assign: "pdf",
  assignment: "pdf",
  lesson: "text",
  forum: "disc",
  workshop: "disc",
  attendance: "live",
}

export function toWeekRow(
  event: WireCalendarEvent,
  now: Date = new Date()
): WeekRow {
  const at = new Date(event.startDate)
  const isToday = sameDay(at, now)
  // A meeting url is the only thing on this row that makes it live. Moodle's
  // own event type does not say so — an "attendance" event is a register, not
  // a room.
  const isLive = event.meetingUrl !== null

  return {
    month: isToday ? "TODAY" : (MONTHS[at.getMonth()] ?? ""),
    day: String(at.getDate()),
    today: isToday,
    kind: isLive ? "live" : (KIND[event.eventType.toLowerCase()] ?? "text"),
    title: event.name,
    meta: meta(event),
    badge: isLive
      ? {
          text: "LIVE",
          tone: "var(--accent)",
          background: "var(--accent-soft)",
        }
      : undefined,
  }
}

/** "CSC 201 · 10:00 · in Qverse" — each part drops with its separator. */
export function meta(event: WireCalendarEvent): string {
  return [
    event.courseCode ?? "",
    clock(event.startDate),
    event.meetingUrl === null ? "" : "in Qverse",
  ]
    .filter((part) => part !== "")
    .join(" · ")
}

function clock(iso: string): string {
  const at = new Date(iso)

  return `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}
