import { describe, expect, it } from "vitest"

import { inWeek, meta, toWeekRow } from "@/modules/learn/data/week"
import type { WireCalendarEvent } from "@/services/studentScheduleApi"

const NOW = new Date("2026-09-06T09:00:00")

const event = (over: Partial<WireCalendarEvent> = {}): WireCalendarEvent => ({
  id: 1,
  eventType: "quiz",
  name: "Quiz — Week 6, trees",
  description: null,
  startDate: "2026-09-08T10:00:00",
  endDate: null,
  meetingUrl: null,
  isVisible: true,
  courseCode: "CSC 201",
  courseTitle: "Data Structures",
  ...over,
})

describe("the date column", () => {
  it("says TODAY rather than the month", () => {
    const r = toWeekRow(event({ startDate: "2026-09-06T14:00:00" }), NOW)

    expect(r.month).toBe("TODAY")
    expect(r.today).toBe(true)
  })

  it("gives any other day its month", () => {
    const r = toWeekRow(event(), NOW)

    expect(r.month).toBe("SEP")
    expect(r.day).toBe("8")
    expect(r.today).toBe(false)
  })

  it("does not call the same date in another year today", () => {
    expect(
      toWeekRow(event({ startDate: "2025-09-06T10:00:00" }), NOW).today
    ).toBe(false)
  })
})

describe("the tile", () => {
  it("reads Moodle's own type where it knows it", () => {
    expect(toWeekRow(event({ eventType: "forum" }), NOW).kind).toBe("disc")
    expect(toWeekRow(event({ eventType: "assign" }), NOW).kind).toBe("pdf")
  })

  it("falls back to a neutral tile rather than guessing", () => {
    // eventType is Moodle's free text, not an enum we control. An unknown one
    // must render as an entry in a calendar, not as whatever kind sorts first.
    expect(toWeekRow(event({ eventType: "site_thing" }), NOW).kind).toBe("text")
  })

  it("is live only when there is a room to be in", () => {
    // An "attendance" event is a register, not a room — Moodle's type does not
    // make a row live; a meeting url does.
    expect(
      toWeekRow(event({ eventType: "attendance" }), NOW).badge
    ).toBeUndefined()
    expect(
      toWeekRow(event({ meetingUrl: "https://example.test/j/1" }), NOW).badge
        ?.text
    ).toBe("LIVE")
  })
})

describe("badges", () => {
  it("carries none for a row nothing can judge", () => {
    // DUE / SOON / DONE are drawn in the canvas and none is answerable: an
    // event has a start, not a deadline, and nothing records completion.
    expect(toWeekRow(event(), NOW).badge).toBeUndefined()
  })
})

describe("the meta line", () => {
  it("drops each part with its separator", () => {
    expect(meta(event({ courseCode: null }))).toBe("10:00")
    expect(meta(event())).toBe("CSC 201 · 10:00")
    expect(meta(event({ meetingUrl: "https://example.test/j/1" }))).toBe(
      "CSC 201 · 10:00 · in Qverse"
    )
  })

  it("never renders a stray separator", () => {
    for (const m of [
      meta(event()),
      meta(event({ courseCode: null })),
      meta(event({ meetingUrl: "https://example.test/j/1" })),
    ]) {
      expect(m).not.toMatch(/(^ ·|· ·|· $)/)
    }
  })

  it("pads a single-digit clock", () => {
    expect(meta(event({ startDate: "2026-09-08T09:05:00" }))).toContain("09:05")
  })
})

describe("the week the heading promises", () => {
  it("keeps today", () => {
    expect(inWeek(event({ startDate: "2026-09-06T23:30:00" }), NOW)).toBe(true)
  })

  it("keeps something earlier today", () => {
    // NOW is 09:00. An 08:00 event is still part of this week, not behind it.
    expect(inWeek(event({ startDate: "2026-09-06T08:00:00" }), NOW)).toBe(true)
  })

  it("keeps the last day of the week", () => {
    expect(inWeek(event({ startDate: "2026-09-12T23:00:00" }), NOW)).toBe(true)
  })

  it("drops the fortnight the endpoint also returns", () => {
    // /calendar/events/my/upcoming answers with 14 days. The card says "This
    // week", and the heading is the claim — so the second week is not ours.
    expect(inWeek(event({ startDate: "2026-09-13T09:00:00" }), NOW)).toBe(false)
    expect(inWeek(event({ startDate: "2026-09-19T09:00:00" }), NOW)).toBe(false)
  })

  it("drops what has already gone", () => {
    expect(inWeek(event({ startDate: "2026-09-05T23:59:00" }), NOW)).toBe(false)
  })

  it("drops an unparseable date rather than rendering NaN", () => {
    expect(inWeek(event({ startDate: "not a date" }), NOW)).toBe(false)
  })
})
