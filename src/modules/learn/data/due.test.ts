import { describe, expect, it } from "vitest"

import { dueThisWeek, dueToday } from "@/modules/learn/data/due"
import type { WireSittable } from "@/modules/learn/data/sittable"

/**
 * "Due this week" counts papers, and a paper only counts once.
 *
 * Lagos is UTC+1 with no daylight saving, so every instant below is written in
 * UTC with the Lagos wall clock named beside it.
 */

/** 2026-09-14T12:00Z — 13:00 on Monday 14 September in Lagos. */
const NOW = new Date("2026-09-14T12:00:00Z")

const paper = (over: Partial<WireSittable> = {}): WireSittable => ({
  id: 1,
  kind: "QUIZ",
  title: "Week 4 quiz",
  courseCode: "CSC 201",
  opensAt: "2026-09-10T08:00:00Z",
  closesAt: "2026-09-16T17:00:00Z",
  timeLimitSeconds: 1800,
  questionCount: 12,
  totalPoints: 24,
  attemptsUsed: 0,
  maxAttempts: 1,
  attemptsRemaining: 1,
  open: true,
  inProgressAttemptId: null,
  questionKinds: ["MCQ"],
  outcomeState: "NONE",
  outcomeScore: null,
  ...over,
})

describe("what counts as due this week", () => {
  it("counts a paper closing inside the week that has not been sat", () => {
    expect(dueThisWeek([paper()], NOW)).toHaveLength(1)
  })

  it("drops a paper that has been submitted and is waiting on a marker", () => {
    // The work is done. Counting it would tell the student to sit it again.
    expect(dueThisWeek([paper({ outcomeState: "AWAITING" })], NOW)).toEqual([])
  })

  it("drops a paper that has been marked and released", () => {
    expect(
      dueThisWeek([paper({ outcomeState: "RELEASED", outcomeScore: 18 })], NOW)
    ).toEqual([])
  })

  it("counts a paper whose attempt is still open — it is not submitted", () => {
    expect(
      dueThisWeek([paper({ inProgressAttemptId: 77, open: false })], NOW)
    ).toHaveLength(1)
  })

  it("drops a deadline that has already passed", () => {
    // 09:00 this morning in Lagos. Missed is not due — a week measured from
    // midnight would put work on the tile that can no longer be done.
    expect(
      dueThisWeek([paper({ closesAt: "2026-09-14T08:00:00Z" })], NOW)
    ).toEqual([])
  })

  it("drops a deadline beyond the seventh day", () => {
    // 2026-09-21T00:00 Lagos is the first instant outside the week.
    expect(
      dueThisWeek([paper({ closesAt: "2026-09-20T23:00:00Z" })], NOW)
    ).toEqual([])
    expect(
      dueThisWeek([paper({ closesAt: "2026-09-20T22:59:00Z" })], NOW)
    ).toHaveLength(1)
  })

  it("drops a paper that never closes", () => {
    expect(dueThisWeek([paper({ closesAt: null })], NOW)).toEqual([])
  })

  it("drops a closing instant it cannot read", () => {
    expect(dueThisWeek([paper({ closesAt: "not a date" })], NOW)).toEqual([])
  })

  it("counts nothing from an empty list", () => {
    expect(dueThisWeek([], NOW)).toEqual([])
  })
})

describe("the '{n} today' delta", () => {
  it("counts only what closes on Lagos's own day", () => {
    const rows = [
      // 23:00 tonight in Lagos.
      paper({ id: 1, closesAt: "2026-09-14T22:00:00Z" }),
      // 00:30 tomorrow in Lagos, which is NOT today — the browser's zone must
      // not decide this.
      paper({ id: 2, closesAt: "2026-09-14T23:30:00Z" }),
      paper({ id: 3, closesAt: "2026-09-16T17:00:00Z" }),
    ]

    expect(dueThisWeek(rows, NOW)).toHaveLength(3)
    expect(dueToday(rows, NOW)).toBe(1)
  })

  it("never counts a paper the week itself does not count", () => {
    // Closes today, but it was submitted this morning.
    expect(
      dueToday(
        [paper({ closesAt: "2026-09-14T22:00:00Z", outcomeState: "AWAITING" })],
        NOW
      )
    ).toBe(0)
  })

  it("is zero when the week has work in it and none of it is today", () => {
    expect(dueToday([paper()], NOW)).toBe(0)
  })
})
