import { describe, expect, it } from "vitest"

import {
  QUIZ,
  UNMEASURED,
  isShown,
  meta,
  toAssessment,
} from "@/modules/learn/data/assessments"
import type { WireAssessment } from "@/services/studentScheduleApi"

const row = (over: Partial<WireAssessment> = {}): WireAssessment => ({
  id: 1,
  assessmentType: "quiz",
  name: "Week 6 quiz — trees",
  description: null,
  dueDate: "2026-09-11T23:59:00.000Z",
  maxGrade: 20,
  isVisible: true,
  course: { code: "CSC 201", title: "Data Structures", semesterName: null },
  ...over,
})

describe("what belongs on the screen", () => {
  it("shows a quiz", () => {
    expect(isShown(row())).toBe(true)
  })

  it("does not put an assignment in a QUIZ pill", () => {
    // Assignments sync now — that was the whole point of the sync fix — but
    // they have no pill drawn, and wearing the quiz's would misname what the
    // student is about to open.
    expect(isShown(row({ assessmentType: "assignment" }))).toBe(false)
  })

  it("treats the type as the free text it is", () => {
    expect(isShown(row({ assessmentType: "QUIZ" }))).toBe(true)
  })

  it("respects a row an admin hid", () => {
    expect(isShown(row({ isVisible: false }))).toBe(false)
  })
})

describe("the row", () => {
  it("never claims a mark the endpoint does not carry", () => {
    const a = toAssessment(row())

    expect(a.mark).toBe(UNMEASURED)
    expect(a.marked).toBe(false)
    expect(a.mark).not.toBe("0")
  })

  it("drops the attempts line rather than zeroing it", () => {
    // Q104: absence is true, a zeroed counter is not. The component keys the
    // whole column off undefined, so an empty string would still render it.
    expect(toAssessment(row()).attempts).toBeUndefined()
  })

  it("offers no control it cannot honour", () => {
    expect(toAssessment(row()).cta).toBeUndefined()
  })

  it("is a quiz and never an exam", () => {
    expect(toAssessment(row()).kind).toBe("QUIZ")
  })
})

describe("the meta line", () => {
  it("drops each part with its separator", () => {
    expect(meta(row({ dueDate: null, maxGrade: null }))).toBe("CSC 201")
    expect(meta(row({ course: null, maxGrade: null }))).toMatch(/^due /)
    expect(meta(row({ course: null, dueDate: null }))).toBe("out of 20")
    expect(meta(row({ course: null, dueDate: null, maxGrade: null }))).toBe("")
  })

  it("never renders a stray separator", () => {
    for (const m of [
      meta(row()),
      meta(row({ dueDate: null })),
      meta(row({ course: null })),
      meta(row({ maxGrade: null })),
    ]) {
      expect(m).not.toMatch(/(^ ·|· ·|· $)/)
    }
  })

  it("says nothing about a deadline that was never recorded", () => {
    // Null is "no deadline", not "due now" and not 1970 — the same distinction
    // the sync fix had to make when Moodle sends 0 for an open-ended quiz.
    expect(meta(row({ dueDate: null }))).not.toMatch(/due/)
    expect(meta(row({ dueDate: null }))).not.toMatch(/1970/)
  })

  it("does not decorate a whole mark with decimals", () => {
    expect(meta(row({ maxGrade: 20 }))).toContain("out of 20")
    expect(meta(row({ maxGrade: 12.5 }))).toContain("out of 12.5")
  })

  it("keeps a zero max grade, which is a real value", () => {
    expect(meta(row({ maxGrade: 0 }))).toContain("out of 0")
  })
})

describe("what is asked of the server", () => {
  it("names the module the screen shows", () => {
    // Exported because the request carries it. The server applies the limit,
    // so narrowing the answer instead of the question would narrow a list
    // already truncated across every kind.
    expect(QUIZ).toBe("quiz")
  })

  it("still narrows locally, in case the server ignores the parameter", () => {
    expect(isShown(row({ assessmentType: "assignment" }))).toBe(false)
  })
})
