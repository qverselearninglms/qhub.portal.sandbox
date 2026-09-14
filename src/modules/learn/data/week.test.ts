import { describe, expect, it } from "vitest"

import { inWeek, meta, toWeekRow } from "@/modules/learn/data/week"
import type { WireCalendarEvent } from "@/services/studentScheduleApi"

// 6 September 2026, 09:00 WAT. Every stamp below is a WAT wall clock written
// as its instant (Lagos is UTC+1 all year), because the card reads days and
// clocks in WAT whatever zone the browser is in (README bundle 60).
const NOW = new Date("2026-09-06T08:00:00Z")

const event = (over: Partial<WireCalendarEvent> = {}): WireCalendarEvent => ({
  id: 1,
  eventType: "quiz",
  name: "Quiz — Week 6, trees",
  description: null,
  startDate: "2026-09-08T09:00:00Z",
  endDate: null,
  meetingUrl: null,
  isVisible: true,
  courseCode: "CSC 201",
  courseTitle: "Data Structures",
  ...over,
})

describe("the date column", () => {
  it("says TODAY rather than the month", () => {
    const r = toWeekRow(event({ startDate: "2026-09-06T13:00:00Z" }), NOW)

    expect(r.month).toBe("TODAY")
    expect(r.today).toBe(true)
  })

  it("gives any other day its month", () => {
    const r = toWeekRow(event(), NOW)

    expect(r.month).toBe("SEP")
    expect(r.day).toBe("8")
    expect(r.today).toBe(false)
  })

  it("turns the day at Lagos midnight, not the browser's", () => {
    // 23:30Z on the 6th is 00:30 on the 7th in Lagos — still the 6th in Los
    // Angeles. 22:30Z on the 6th is 23:30 on the 6th in Lagos — already the
    // 7th in Tokyo.
    const edge = new Date("2026-09-06T23:30:00Z")

    expect(
      toWeekRow(event({ startDate: "2026-09-07T08:00:00Z" }), edge).month
    ).toBe("TODAY")
    expect(
      toWeekRow(event({ startDate: "2026-09-06T22:30:00Z" }), NOW)
    ).toMatchObject({ month: "TODAY", today: true })
    expect(
      toWeekRow(event({ startDate: "2026-09-06T22:30:00Z" }), edge)
    ).toMatchObject({ month: "SEP", day: "6", today: false })

    // At 23:30 WAT on the 6th, Tokyo is already on the 7th: an event on the
    // 7th is not today yet.
    expect(
      toWeekRow(
        event({ startDate: "2026-09-07T08:00:00Z" }),
        new Date("2026-09-06T22:30:00Z")
      )
    ).toMatchObject({ month: "SEP", day: "7", today: false })
  })

  it("does not call the same date in another year today", () => {
    expect(
      toWeekRow(event({ startDate: "2025-09-06T09:00:00Z" }), NOW).today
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

  it("reads the clock in WAT, in every zone", () => {
    expect(meta(event({ startDate: "2026-09-08T22:30:00Z" }))).toBe(
      "CSC 201 · 23:30"
    )
  })

  it("pads a single-digit clock", () => {
    expect(meta(event({ startDate: "2026-09-08T08:05:00Z" }))).toContain(
      "09:05"
    )
  })
})

describe("the week the heading promises", () => {
  it("keeps today", () => {
    expect(inWeek(event({ startDate: "2026-09-06T22:30:00Z" }), NOW)).toBe(true)
  })

  it("keeps something earlier today", () => {
    // NOW is 09:00. An 08:00 event is still part of this week, not behind it.
    expect(inWeek(event({ startDate: "2026-09-06T07:00:00Z" }), NOW)).toBe(true)
  })

  it("keeps the last day of the week", () => {
    expect(inWeek(event({ startDate: "2026-09-12T22:00:00Z" }), NOW)).toBe(true)
  })

  it("drops the fortnight the endpoint also returns", () => {
    // /calendar/events/my/upcoming answers with 14 days. The card says "This
    // week", and the heading is the claim — so the second week is not ours.
    expect(inWeek(event({ startDate: "2026-09-13T08:00:00Z" }), NOW)).toBe(
      false
    )
    expect(inWeek(event({ startDate: "2026-09-19T08:00:00Z" }), NOW)).toBe(
      false
    )
  })

  it("starts the week at Lagos's midnight", () => {
    // 23:30Z on the 5th is 00:30 on the 6th in Lagos: today, and in the week.
    expect(inWeek(event({ startDate: "2026-09-05T23:30:00Z" }), NOW)).toBe(true)
    // 22:30Z on the 12th is 23:30 on the 12th: the last day. An hour later
    // is the 13th, the eighth day.
    expect(inWeek(event({ startDate: "2026-09-12T22:30:00Z" }), NOW)).toBe(true)
    expect(inWeek(event({ startDate: "2026-09-12T23:30:00Z" }), NOW)).toBe(
      false
    )
  })

  it("drops what has already gone", () => {
    expect(inWeek(event({ startDate: "2026-09-05T22:59:00Z" }), NOW)).toBe(
      false
    )
  })

  it("drops an unparseable date rather than rendering NaN", () => {
    expect(inWeek(event({ startDate: "not a date" }), NOW)).toBe(false)
  })
})
