import { describe, expect, it } from "vitest"

import { courseGradeCards } from "@/modules/learn/data/courseGrade"
import type { WireStudentGrade } from "@/services/studentGradesApi"

const grade = (over: Partial<WireStudentGrade> = {}): WireStudentGrade => ({
  id: 1,
  courseId: 1,
  courseCode: "CSC 201",
  courseTitle: "Data Structures",
  semesterId: 1,
  caScore: 20,
  examScore: null,
  totalScore: null,
  grade: null,
  gradePoint: null,
  scheme: { caWeight: 30, examWeight: 70, passMark: 40, topGrade: "A" },
  status: "DRAFT",
  ...over,
})

describe("the three cards a course's Grades tab draws", () => {
  it("draws CA, Exam and Total · grade, in that order", () => {
    expect(courseGradeCards(grade()).map((c) => c.label)).toEqual([
      "CA",
      "Exam",
      "Total · grade",
    ])
  })

  it("states each mark against the cap it is bounded by", () => {
    const cards = courseGradeCards(grade({ caScore: 20, examScore: 48 }))

    expect(cards[0]!.value).toBe("20/30")
    expect(cards[1]!.value).toBe("48/70")
  })

  it("reads correctly mid-semester, with CA in and no exam sat", () => {
    // The true state of most courses for most of a semester. The card set has
    // to read right here, not only when everything is in.
    const cards = courseGradeCards(grade())

    expect(cards[0]!.value).toBe("20/30")
    expect(cards[0]!.tone).toBe("measured")
    expect(cards[1]!.value).toBe("—")
    expect(cards[1]!.tone).toBe("unmeasured")
    expect(cards[2]!.value).toBe("—")
  })

  it("never renders a zero for a mark nobody entered", () => {
    const cards = courseGradeCards(grade({ caScore: null }))

    expect(cards[0]!.value).toBe("—")
    expect(cards[0]!.value).not.toBe("0")
    expect(cards[0]!.value).not.toBe("0/30")
  })

  it("keeps a real zero, which is a mark somebody gave", () => {
    const cards = courseGradeCards(grade({ caScore: 0 }))

    expect(cards[0]!.value).toBe("0/30")
    expect(cards[0]!.tone).toBe("measured")
  })

  it("states the total beside the band it earned", () => {
    const cards = courseGradeCards(
      grade({ caScore: 24, examScore: 48, totalScore: 72, grade: "A" })
    )

    expect(cards[2]!.value).toBe("72 · A")
    expect(cards[2]!.tone).toBe("measured")
  })

  it("states a total with no band attached rather than withholding it", () => {
    const cards = courseGradeCards(grade({ totalScore: 72, grade: null }))

    expect(cards[2]!.value).toBe("72")
  })

  it("states a mark even where the programme carries no scheme", () => {
    // The cap is what is unknown, not the number the lecturer entered.
    const cards = courseGradeCards(grade({ caScore: 20, scheme: null }))

    expect(cards[0]!.value).toBe("20")
  })

  it("draws all three cards for a course with nothing recorded", () => {
    // Not an empty state: the cards say what is missing, one line each.
    const cards = courseGradeCards(null)

    expect(cards).toHaveLength(3)
    expect(cards.map((c) => c.value)).toEqual(["—", "—", "—"])
    expect(cards.every((c) => c.tone === "unmeasured")).toBe(true)
  })

  it("does not print a decimal tail nobody entered", () => {
    const cards = courseGradeCards(grade({ caScore: 20.0, examScore: 48.5 }))

    expect(cards[0]!.value).toBe("20/30")
    expect(cards[1]!.value).toBe("48.5/70")
  })

  it("never claims a component the schemes do not record", () => {
    // Q126: the four-component card asserted Attendance, Discussions and
    // Quizzes weightings that no grading scheme has ever stored.
    const labels = courseGradeCards(grade()).map((c) => c.label)

    expect(labels).not.toContain("Attendance")
    expect(labels).not.toContain("Discussions")
    expect(labels).not.toContain("Quizzes")
    expect(JSON.stringify(courseGradeCards(grade()))).not.toContain("25%")
  })
})
