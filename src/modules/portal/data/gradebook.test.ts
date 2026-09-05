import { describe, expect, it } from "vitest"

import {
  completeness,
  coursesPresent,
  toGradebookRow,
} from "@/modules/portal/data/gradebook"
import type { WireGradebookRow } from "@/services/gradebookApi"

const wire = (over: Partial<WireGradebookRow> = {}): WireGradebookRow => ({
  id: 2,
  studentName: "Amaka Obi",
  matricNumber: "UNILAG/2023/41207",
  courseId: 1,
  courseCode: "CSC101",
  caScore: null,
  examScore: 58,
  totalScore: 58,
  grade: "B",
  gradePoint: 4,
  status: "PUBLISHED",
  ...over,
})

describe("completeness", () => {
  it("is GRADED only once the mark is published", () => {
    expect(completeness("PUBLISHED")).toBe("GRADED")
  })

  it("treats every pre-publication state as pending", () => {
    // Draft, submitted and approved are all "not yet the student's mark" —
    // only publishing releases it, so none of them may read as GRADED.
    expect(completeness("DRAFT")).toBe("PENDING")
    expect(completeness("SUBMITTED")).toBe("PENDING")
    expect(completeness("APPROVED")).toBe("PENDING")
  })
})

describe("toGradebookRow", () => {
  it("carries the identity columns through", () => {
    const row = toGradebookRow(wire())

    expect(row.name).toBe("Amaka Obi")
    expect(row.matric).toBe("UNILAG/2023/41207")
    expect(row.course).toBe("CSC101")
  })

  it("leaves the three unsourced components null, never zero", () => {
    // The schema stores one combined ca_score. A zero here would read as a
    // component genuinely scored nought.
    const row = toGradebookRow(wire())

    expect(row.att).toBeNull()
    expect(row.disc).toBeNull()
    expect(row.quiz).toBeNull()
  })

  it("keeps an unmarked exam and total null", () => {
    const row = toGradebookRow(wire({ examScore: null, totalScore: null }))

    expect(row.exam).toBeNull()
    expect(row.total).toBeNull()
  })

  it("uses the canvas's own em dash for a grade with no scale attached", () => {
    // The grade pill styles "—" explicitly, so an ungraded row takes the
    // muted tone by design rather than being mistaken for an F.
    expect(toGradebookRow(wire({ grade: null })).grade).toBe("—")
  })

  it("does not label a student whose record is missing", () => {
    const row = toGradebookRow(wire({ studentName: null, matricNumber: null }))

    expect(row.name).toBe("")
    expect(row.matric).toBe("")
  })
})

describe("coursesPresent", () => {
  it("offers a chip only for courses the table actually holds", () => {
    // A chip the canvas hardcodes ("CSC 201") empties the table when the rows
    // carry this institution's own codes.
    const rows = [
      wire({ courseCode: "GST101" }),
      wire({ courseCode: "CSC101" }),
    ]

    expect(coursesPresent(rows.map(toGradebookRow))).toEqual([
      "CSC101",
      "GST101",
    ])
  })

  it("lists a course once however many students sat it", () => {
    const rows = [wire(), wire({ id: 3, studentName: "Ibrahim Lawal" })]

    expect(coursesPresent(rows.map(toGradebookRow))).toEqual(["CSC101"])
  })

  it("offers no chip for a row whose course went missing", () => {
    expect(
      coursesPresent([toGradebookRow(wire({ courseCode: null }))])
    ).toEqual([])
  })
})
