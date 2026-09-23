import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  LESSON_CONTENT_SUB,
  toLessonRow,
  toLessonRows,
} from "@/modules/portal/components/LessonContent"
import type { WireAuthoredCourseware } from "@/services/coursewareApi"

/**
 * The lecturer's lesson table, read from the course rather than from a seed.
 *
 * It drew five fixture rows on two canvas course codes, so every lecturer in
 * the estate read the same lessons and none of their own, and a lesson
 * published here was prepended to that list and lost on reload.
 *
 * Two of the six drawn columns are unmeasured in this response and take the
 * em dash: nothing stores the layout card the composer collects, and the
 * author's read counts lessons rather than completions. That is what these
 * pin — a plausible figure in either column would be one this screen made up.
 */

const SRC = path.resolve(process.cwd(), "src")

/** The source with its comments removed, so only code is scanned. */
function code(rel: string): string {
  return readFileSync(path.join(SRC, rel), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")
}

const lesson = (
  over: Partial<WireAuthoredCourseware["lessons"][number]> = {}
): WireAuthoredCourseware["lessons"][number] => ({
  id: 1,
  moduleId: 5,
  position: 1,
  kind: "VIDEO",
  title: "Week 1: Why data structures exist",
  status: "PUBLISHED",
  publishedAt: "2026-09-18T09:00:00+01:00",
  assessmentId: null,
  pageCount: 3,
  ...over,
})

const MODULES = [
  { id: 5, position: 1, title: "Module 1" },
  { id: 6, position: 2, title: "Week 4 revision" },
]

describe("a lesson as the table draws it", () => {
  it("names the module the server filed it under", () => {
    expect(toLessonRow(lesson({ moduleId: 6 }), MODULES, "CSC101").module).toBe(
      "Week 4 revision"
    )
  })

  it("puts a lesson with no module in the whole-course grouping", () => {
    expect(
      toLessonRow(lesson({ moduleId: null }), MODULES, "CSC101").module
    ).toBe("Whole course")
  })

  it("does not invent a module for an id this course does not have", () => {
    expect(
      toLessonRow(lesson({ moduleId: 99 }), MODULES, "CSC101").module
    ).toBe("Whole course")
  })

  it("carries the course it was read for, which is what the groups key on", () => {
    expect(toLessonRow(lesson(), MODULES, "CSC101").course).toBe("CSC101")
  })

  it("draws the draft as a draft — the author's read is the only one that can", () => {
    expect(
      toLessonRow(lesson({ status: "DRAFT" }), MODULES, "GST101").status
    ).toBe("DRAFT")
  })

  it("leaves the layout unmeasured, because nothing stores it", () => {
    expect(toLessonRow(lesson(), MODULES, "CSC101").layout).toBe("—")
  })

  it("leaves completion unmeasured, because this read counts lessons", () => {
    expect(toLessonRow(lesson(), MODULES, "CSC101").done).toBe("—")
  })

  it("chips the lesson's own kind, which is what the row knows of its shape", () => {
    expect(
      toLessonRow(lesson({ kind: "PDF" }), MODULES, "CSC101").blocks
    ).toEqual(["PDF"])
  })
})

describe("one course's rows", () => {
  it("keeps the order the server sorted them into", () => {
    const rows = toLessonRows(
      {
        modules: MODULES,
        lessons: [
          lesson({ id: 1, position: 1, title: "Week 1" }),
          lesson({ id: 2, position: 2, title: "Week 2" }),
        ],
      },
      "CSC101"
    )

    expect(rows.map((r) => r.title)).toEqual(["Week 1", "Week 2"])
  })

  it("is empty on a course nothing is written on yet", () => {
    expect(toLessonRows({ modules: [], lessons: [] }, "CSC101")).toEqual([])
  })
})

describe("ruling 42 — the Moodle residual at IP:711, and its replacement", () => {
  it("publishes to the course's lessons, as IP:720 draws it", () => {
    expect(LESSON_CONTENT_SUB).toBe(
      "Published to the course's lessons, module by module — students work through them in order"
    )
  })

  it("no longer carries the lift's own shortened line", () => {
    expect(code("modules/portal/components/LessonContent.tsx")).not.toContain(
      "Published to the course, module by module"
    )
  })

  it("leaves no Moodle anywhere in the table's source", () => {
    expect(code("modules/portal/components/LessonContent.tsx")).not.toMatch(
      /Moodle/i
    )
  })
})

describe("the rows are the server's", () => {
  it("reads no seed list in the portal page", () => {
    const page = code("app/(portal)/portal/page.tsx")

    expect(page).not.toMatch(/\bLESSONS\b/)
    expect(page).not.toMatch(/setLessons/)
  })

  it("asks the authored endpoint per course and publishes through the API", () => {
    const page = code("app/(portal)/portal/page.tsx")

    expect(page).toMatch(/coursewareQueryOptions\.authored\(c\.offeringId\)/)
    expect(page).toMatch(/coursewareApi\.publishDraft/)
  })
})
