import { describe, expect, it } from "vitest"

import {
  SHOWN_KINDS,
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

  it("shows an assignment, in its own pill", () => {
    // Q109 put them back. They were filtered out while there was no pill
    // drawn for them and the quiz's would have misnamed what the student was
    // opening — so the screen showed quizzes and said nothing about work
    // that was also due.
    expect(isShown(row({ assessmentType: "assignment" }))).toBe(true)
    expect(toAssessment(row({ assessmentType: "assignment" })).kind).toBe(
      "ASSIGNMENT"
    )
  })

  it("hides a kind nothing has a pill for", () => {
    // assessmentType is Moodle's free text. An unmapped kind wearing somebody
    // else's pill is a student told they are opening the wrong thing.
    expect(isShown(row({ assessmentType: "workshop" }))).toBe(false)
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
    expect(a.markTone).toBe("none")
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
  it("names the deadline day first, with the ruled time form, in WAT", () => {
    // 23:59Z on Friday the 11th is 00:59 on Saturday the 12th in Lagos.
    // Under TZ=America/Los_Angeles the old reading said Fri 11 Sep, 16:59.
    expect(meta(row())).toBe("CSC 201 · due Sat 12 Sep · 00:59 · out of 20")
    // 22:59Z is 23:59 on Friday the 11th in Lagos — Saturday in Tokyo.
    expect(meta(row({ dueDate: "2026-09-11T22:59:00.000Z" }))).toBe(
      "CSC 201 · due Fri 11 Sep · 23:59 · out of 20"
    )
  })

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
  it("asks for exactly the kinds it can draw", () => {
    // The request and the local narrowing read the same list, so the two
    // cannot drift into disagreeing about what belongs on the screen.
    expect(SHOWN_KINDS).toEqual(["quiz", "assignment"])
  })

  it("refuses to draw a kind it has no pill for", () => {
    // The alternative is a workshop wearing a QUIZ pill, which is a lie
    // about what the student is about to open — and a silent one.
    expect(() => toAssessment(row({ assessmentType: "workshop" }))).toThrow(
      /workshop/
    )
    expect(isShown(row({ assessmentType: "workshop" }))).toBe(false)
  })
})
