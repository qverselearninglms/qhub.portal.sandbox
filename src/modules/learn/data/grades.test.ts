import { describe, expect, it } from "vitest"

import { component, gradeTone, toGradeRow } from "@/modules/learn/data/grades"
import type { WireStudentGrade } from "@/services/studentGradesApi"

const WAEC = { caWeight: 30, examWeight: 70, passMark: 40, topGrade: "A1" }

const grade = (over: Partial<WireStudentGrade> = {}): WireStudentGrade => ({
  id: 1,
  courseId: 1,
  courseCode: "CSC101",
  courseTitle: "Introduction to Computing",
  semesterId: 1,
  caScore: 20,
  examScore: 38,
  totalScore: 58,
  grade: "C5",
  gradePoint: null,
  scheme: WAEC,
  status: "PUBLISHED",
  ...over,
})

describe("component", () => {
  it("shows the mark over its scheme's cap, not as a percent", () => {
    expect(component(38, 70)).toBe("38/70")
  })

  it("omits a denominator it does not know rather than inventing one", () => {
    // A programme with no grading scheme has no cap, and "38/100" would state
    // a bound the institution never set.
    expect(component(38, null)).toBe("38")
  })

  it("uses the em dash when nothing is recorded", () => {
    expect(component(null, 70)).toBe("—")
  })
})

describe("gradeTone", () => {
  it("tones the scheme's own top band, not the letter A", () => {
    // Under WAEC the top band is A1. Keying on "A" tones every row on this
    // scheme neutral — the top band and a failure alike.
    expect(gradeTone(grade({ grade: "A1", totalScore: 82 }))).toBe("top")
    expect(gradeTone(grade({ grade: "A", totalScore: 82 }))).toBe("plain")
  })

  it("tones anything below the scheme's pass mark as a failure", () => {
    expect(gradeTone(grade({ grade: "F9", totalScore: 31 }))).toBe("fail")
    expect(gradeTone(grade({ grade: "E8", totalScore: 41 }))).toBe("plain")
  })

  it("has no tone for a band nobody assigned", () => {
    expect(gradeTone(grade({ grade: null, totalScore: null }))).toBe("none")
  })

  it("stays neutral when the row has no scheme to be judged against", () => {
    expect(gradeTone(grade({ scheme: null }))).toBe("plain")
  })
})

describe("toGradeRow", () => {
  it("names the course from the mark rather than the catalogue", () => {
    const row = toGradeRow(grade())

    expect(row.code).toBe("CSC101")
    expect(row.title).toBe("Introduction to Computing")
  })

  it("shows the marks over their caps and the total bare", () => {
    const row = toGradeRow(grade())

    expect(row.ca).toBe("20/30")
    expect(row.exam).toBe("38/70")
    // A plain sum of two capped components is already out of 100.
    expect(row.total).toBe("58")
  })

  it("says nothing about a course whose catalogue entry went missing", () => {
    const row = toGradeRow(grade({ courseCode: null, courseTitle: null }))

    expect(row.code).toBe("")
    expect(row.title).toBe("")
  })
})
