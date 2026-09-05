import { describe, expect, it } from "vitest"

import {
  component,
  coursesPresent,
  gradeTone,
  marksByStatus,
  schemeCaps,
  toGradebookRow,
} from "@/modules/portal/data/gradebook"
import type {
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
  id: 2,
  studentName: "Amaka Obi",
  matricNumber: "UNILAG/2023/41207",
  courseId: 1,
  courseCode: "CSC101",
  caScore: 20,
  examScore: 38,
  totalScore: 58,
  grade: "C5",
  gradePoint: null,
  status: "PUBLISHED",
  remarks: null,
  schemeId: 2,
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
    // A row whose programme has no scheme has no cap; "38/100" would state a
    // bound the institution never set.
    expect(component(38, undefined)).toBe("38")
  })
})

describe("gradeTone", () => {
  it("tones the scheme's own top band, not the letter A", () => {
    // The whole point of the rule: under WAEC the top band is A1, and keying
    // on "A" tones every row on this scheme neutral.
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

describe("toGradebookRow", () => {
  it("carries the identity columns through", () => {
    const row = toGradebookRow(wire(), SCHEMES)

    expect(row.name).toBe("Amaka Obi")
    expect(row.matric).toBe("UNILAG/2023/41207")
    expect(row.course).toBe("CSC101")
  })

  it("formats CA and exam against the row's own scheme", () => {
    const row = toGradebookRow(wire(), SCHEMES)

    expect(row.ca).toBe("20/30")
    expect(row.exam).toBe("38/70")
  })

  it("shows the total bare — no denominator and no percent", () => {
    // The total is a plain sum of two capped components, so it is already out
    // of 100 and says so by carrying nothing.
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

  it("uses the canvas's em dash for a grade with no scale attached", () => {
    expect(toGradebookRow(wire({ grade: null }), SCHEMES).grade).toBe("—")
  })

  it("carries the approver's reason on a returned row", () => {
    const row = toGradebookRow(
      wire({ status: "RETURNED", remarks: "Exam mark missing." }),
      SCHEMES
    )

    expect(row.status).toBe("RETURNED")
    expect(row.remarks).toBe("Exam mark missing.")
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
    // One strip cannot describe two sets of caps, and stating one programme's
    // over another's rows is the failure this whole column set came from.
    expect(
      schemeCaps({ "2": WAEC, "3": { ...WAEC, id: 3, caWeight: 50 } })
    ).toEqual([])
  })

  it("says nothing when no scheme is known", () => {
    expect(schemeCaps({})).toEqual([])
  })
})

describe("coursesPresent", () => {
  it("offers a chip only for courses the table actually holds", () => {
    const rows = [
      wire({ courseCode: "GST101" }),
      wire({ courseCode: "CSC101" }),
    ]

    expect(coursesPresent(rows.map((r) => toGradebookRow(r, SCHEMES)))).toEqual(
      ["CSC101", "GST101"]
    )
  })

  it("lists a course once however many students sat it", () => {
    const rows = [wire(), wire({ id: 3, studentName: "Ibrahim Lawal" })]

    expect(coursesPresent(rows.map((r) => toGradebookRow(r, SCHEMES)))).toEqual(
      ["CSC101"]
    )
  })

  it("offers no chip for a row whose course went missing", () => {
    expect(
      coursesPresent([toGradebookRow(wire({ courseCode: null }), SCHEMES)])
    ).toEqual([])
  })
})

describe("marksByStatus", () => {
  it("groups the five states the way the tile names them", () => {
    const rows = (
      [
        "PUBLISHED",
        "PUBLISHED",
        "APPROVED",
        "SUBMITTED",
        "DRAFT",
        "RETURNED",
      ] as const
    ).map((status) => toGradebookRow(wire({ status }), SCHEMES))

    expect(marksByStatus(rows)).toEqual([
      { k: "Published", v: "2", pct: 33 },
      { k: "Awaiting approval", v: "2", pct: 33 },
      { k: "Draft · returned", v: "2", pct: 33 },
    ])
  })

  it("reports no share rather than a full bar when there is nothing", () => {
    expect(marksByStatus([])).toEqual([
      { k: "Published", v: "0", pct: 0 },
      { k: "Awaiting approval", v: "0", pct: 0 },
      { k: "Draft · returned", v: "0", pct: 0 },
    ])
  })
})
