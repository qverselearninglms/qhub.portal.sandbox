import { describe, expect, it } from "vitest"

import { semesterProgressPercent } from "@/modules/learn/progress"

describe("semesterProgressPercent", () => {
  it("reproduces the canvas's own figure from the canvas's own courses", () => {
    // 62, 88, 41, 75 → 66.5 → 67%, which is what bundle 28 draws.
    expect(
      semesterProgressPercent([
        { percent: 62 },
        { percent: 88 },
        { percent: 41 },
        { percent: 75 },
      ])
    ).toBe(67)
  })

  it("is the mean of completion, not of the calendar", () => {
    // Week 6 of 13 is 46%; a student who has done none of the work is at 0
    // regardless of how far into the semester it is.
    expect(semesterProgressPercent([{ percent: 0 }, { percent: 0 }])).toBe(0)
  })

  it("rounds to a whole percent", () => {
    expect(semesterProgressPercent([{ percent: 50 }, { percent: 51 }])).toBe(51)
  })

  it("has no answer with no courses", () => {
    // Null rather than 0: a student with no courses has not made 0% progress,
    // they have no progress to report.
    expect(semesterProgressPercent([])).toBeNull()
  })
})
