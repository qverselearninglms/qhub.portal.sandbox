import { describe, expect, it } from "vitest"

import {
  columnHead,
  component,
  courseChips,
  courseList,
  departedLabel,
  gradeTone,
  marksByStatus,
  schemeCaps,
  statusLabel,
  toGradebookRow,
} from "@/modules/portal/data/gradebook"
import type {
  WireCourseAggregate,
  WireGradebookRow,
  WireGradingScheme,
} from "@/services/gradebookApi"

const WAEC: WireGradingScheme = {
  id: 2,
  name: "WAEC 9-Point Scale",
  caWeight: 30,
  examWeight: 70,
  passMark: 40,
  topGrade: "A1",
}

const SCHEMES = { "2": WAEC }

const wire = (over: Partial<WireGradebookRow> = {}): WireGradebookRow => ({
  enrollmentId: 7,
  gradeId: 2,
  studentId: 1,
  courseId: 1,
  semesterId: 1,
  courseCode: "CSC101",
  studentName: "Amaka Obi",
  matricNumber: "UNILAG/2023/41207",
  studentStatus: "ACTIVE",
  enrollmentStatus: "ENROLLED",
  caScore: 20,
  examScore: 38,
  totalScore: 58,
  grade: "C5",
  gradePoint: null,
  status: "PUBLISHED",
  remarks: null,
  schemeId: 2,
  editable: false,
  ...over,
})

describe("component", () => {
  it("shows the mark over its scheme's cap, not as a percent", () => {
    // 38 is 38 out of 70. Printing "38%" was the false unit Design settled.
    expect(component(38, 70)).toBe("38/70")
    expect(component(20, 30)).toBe("20/30")
  })

  it("uses the canvas's em dash when nothing is recorded", () => {
    expect(component(null, 70)).toBe("—")
  })

  it("omits a denominator it does not know rather than inventing one", () => {
    // programs.grading_scheme_id is nullable with no foreign key, so a row can
    // genuinely have no cap. "38/100" would state a bound nobody set.
    expect(component(38, null)).toBe("38")
    expect(component(38, undefined)).toBe("38")
  })
})

describe("gradeTone", () => {
  it("tones the scheme's own top band, not the letter A", () => {
    // Under WAEC the top band is A1, and keying on "A" tones every row on this
    // scheme neutral — the top band and a fail alike.
    expect(gradeTone("A1", 82, WAEC)).toBe("top")
    expect(gradeTone("A", 82, WAEC)).toBe("plain")
  })

  it("tones anything below the scheme's pass mark as a failure", () => {
    expect(gradeTone("F9", 31, WAEC)).toBe("fail")
    expect(gradeTone("E8", 41, WAEC)).toBe("plain")
  })

  it("has no tone for a band nobody assigned", () => {
    expect(gradeTone(null, null, WAEC)).toBe("none")
  })

  it("stays neutral when the row has no scheme to be judged against", () => {
    expect(gradeTone("C5", 12, undefined)).toBe("plain")
  })
})

describe("statusLabel", () => {
  it("writes the display state with a space, not the wire's underscore", () => {
    expect(statusLabel("NOT_ENTERED")).toBe("NOT ENTERED")
    expect(statusLabel("RETURNED")).toBe("RETURNED")
  })
})

describe("toGradebookRow", () => {
  it("is keyed on the enrolment, never the grade", () => {
    // The grade id is null on an unmarked row, so it cannot be the identity —
    // and a React key that changes under a re-sort loses in-flight edits.
    const row = toGradebookRow(wire({ gradeId: null }), SCHEMES)

    expect(row.enrollmentId).toBe(7)
    expect(row.gradeId).toBeNull()
  })

  it("carries the ids a first mark needs", () => {
    // A NOT_ENTERED row has no grade to update, so creating one needs the
    // student, the course and the term named on the row itself.
    const row = toGradebookRow(wire({ gradeId: null }), SCHEMES)

    expect(row.studentId).toBe(1)
    expect(row.courseId).toBe(1)
    expect(row.semesterId).toBe(1)
  })

  it("formats CA and exam against the row's own scheme", () => {
    const row = toGradebookRow(wire(), SCHEMES)

    expect(row.ca).toBe("20/30")
    expect(row.exam).toBe("38/70")
    expect(row.caCap).toBe(30)
    expect(row.examCap).toBe(70)
  })

  it("shows the total bare — no denominator and no percent", () => {
    expect(toGradebookRow(wire(), SCHEMES).total).toBe("58")
  })

  it("keeps an unmarked exam and total as the em dash", () => {
    const row = toGradebookRow(
      wire({ examScore: null, totalScore: null }),
      SCHEMES
    )

    expect(row.exam).toBe("—")
    expect(row.total).toBe("—")
  })

  it("carries the approver's reason on a returned row", () => {
    const row = toGradebookRow(
      wire({ status: "RETURNED", remarks: "Exam mark missing." }),
      SCHEMES
    )

    expect(row.status).toBe("RETURNED")
    expect(row.remarks).toBe("Exam mark missing.")
  })

  it("leaves a row with no scheme uncapped", () => {
    const row = toGradebookRow(wire({ schemeId: null }), SCHEMES)

    expect(row.caCap).toBeNull()
    expect(row.examCap).toBeNull()
  })

  it("does not label a student whose record is missing", () => {
    const row = toGradebookRow(
      wire({ studentName: null, matricNumber: null }),
      SCHEMES
    )

    expect(row.name).toBe("")
    expect(row.matric).toBe("")
  })
})

describe("departedLabel", () => {
  it("labels a student who left and says nothing about one who has not", () => {
    expect(departedLabel("DROPPED")).toBe("DROPPED")
    expect(departedLabel("WITHDRAWN")).toBe("WITHDRAWN")
    expect(departedLabel("ENROLLED")).toBeNull()
  })
})

describe("columnHead", () => {
  it("puts the cap in the column head when there is one to put", () => {
    expect(columnHead("CA", 30)).toBe("CA / 30")
    expect(columnHead("EXAM", 70)).toBe("EXAM / 70")
  })

  it("says the bare label when the page mixes schemes", () => {
    expect(columnHead("CA", undefined)).toBe("CA")
  })
})

describe("schemeCaps", () => {
  it("states the institution's own caps, not the canvas's 30 and 70", () => {
    expect(
      schemeCaps({ "3": { ...WAEC, caWeight: 50, examWeight: 50 } })
    ).toEqual([
      { k: "CA", v: "entered out of 50" },
      { k: "Exam", v: "out of 50" },
    ])
  })

  it("says nothing when the page mixes schemes", () => {
    expect(
      schemeCaps({ "2": WAEC, "3": { ...WAEC, id: 3, caWeight: 50 } })
    ).toEqual([])
  })
})

describe("courseChips", () => {
  it("comes from the server's course list, not the rows on this page", () => {
    // Rows are one page of a roster, so chips derived from them would vanish
    // as soon as paging or a search pushed a course off the page.
    const courses: WireCourseAggregate[] = [
      {
        courseId: 1,
        courseCode: "CSC101",
        rowCount: 40,
        enrolledCount: 39,
        draftCount: 12,
        departedDraftCount: 1,
        schemeId: 2,
        mixedSchemes: false,
      },
      {
        courseId: 2,
        courseCode: null,
        rowCount: 1,
        enrolledCount: 1,
        draftCount: 0,
        departedDraftCount: 0,
        schemeId: null,
        mixedSchemes: false,
      },
    ]

    expect(courseChips(courses)).toEqual(["CSC101"])
  })
})

describe("marksByStatus", () => {
  it("reads the whole-set tallies, not the page", () => {
    // Once rows are paginated, counting them would report a 15-row page as the
    // lecturer's whole term.
    expect(
      marksByStatus({
        NOT_ENTERED: 2,
        DRAFT: 1,
        SUBMITTED: 1,
        APPROVED: 1,
        PUBLISHED: 4,
        RETURNED: 1,
      })
    ).toEqual([
      { k: "Published", v: "4", pct: 40 },
      { k: "Awaiting approval", v: "2", pct: 20 },
      { k: "Draft · returned", v: "2", pct: 20 },
    ])
  })

  it("reports no share rather than a full bar when there is nothing", () => {
    expect(marksByStatus({})).toEqual([
      { k: "Published", v: "0", pct: 0 },
      { k: "Awaiting approval", v: "0", pct: 0 },
      { k: "Draft · returned", v: "0", pct: 0 },
    ])
  })
})

describe("courseList", () => {
  it("keeps the canvas's two-item form", () => {
    expect(courseList(["CSC101", "CSC305"])).toBe("CSC101 and CSC305")
  })

  it("reads as a list once a lecturer teaches more than two", () => {
    // The copy was written against a fixture of exactly two courses, so
    // repeating "X and Y" gave "A and B and C and D" on a real teaching load.
    expect(courseList(["CSC101", "CSC102", "ENG101", "GST101"])).toBe(
      "CSC101, CSC102, ENG101 and GST101"
    )
  })

  it("says one course plainly, and nothing for none", () => {
    expect(courseList(["CSC101"])).toBe("CSC101")
    expect(courseList([])).toBe("")
  })
})
