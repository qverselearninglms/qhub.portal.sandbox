import type { ContentKind } from "@/modules/learn/types"
import {
  clockWat,
  instantWat,
  MONTHS_SHORT,
  todayWat,
  watDay,
} from "@/modules/portal/data/calendar"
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
 *
 * Days and clocks are WAT, and "today" is Lagos's day, never the browser's
 * (README bundle 60).
 */

/**
 * How far ahead "This week" reaches.
 *
 * The endpoint answers with a fortnight (`myUpcoming` resolves now → now+14d),
 * and the card is headed "This week". Rendering everything it is handed puts
 * next week's rows under a heading that says otherwise — the heading is the
 * claim, so the data has to match it rather than the other way round. Seven
 * days is also what the canvas draws: its five rows span today to the fifth.
 */
export const WEEK_DAYS = 7

/** Is this event inside the week the card's heading promises? */
export function inWeek(
  event: WireCalendarEvent,
  now: Date = new Date()
): boolean {
  const at = new Date(event.startDate)

  if (Number.isNaN(at.getTime())) return false

  // From the start of today in Lagos, so an event earlier this morning still
  // belongs to "this week" rather than falling off the front of it. Lagos has
  // no daylight saving, so seven days on is exactly seven days of hours.
  const from = new Date(instantWat(todayWat(now), "00:00")!)
  const to = new Date(from.getTime() + WEEK_DAYS * 86_400_000)

  return at >= from && at < to
}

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
  const day = watDay(event.startDate)
  const isToday = day !== "" && day === todayWat(now)
  // A meeting url is the only thing on this row that makes it live. Moodle's
  // own event type does not say so — an "attendance" event is a register, not
  // a room.
  const isLive = event.meetingUrl !== null

  return {
    month: isToday
      ? "TODAY"
      : (MONTHS_SHORT[Number(day.slice(5, 7)) - 1]?.toUpperCase() ?? ""),
    day: day === "" ? "" : String(Number(day.slice(8, 10))),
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
    clockWat(event.startDate),
    event.meetingUrl === null ? "" : "in Qverse",
  ]
    .filter((part) => part !== "")
    .join(" · ")
}
