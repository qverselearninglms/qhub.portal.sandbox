import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * The drawer's bulk import draws three sentences the shipped tab had lost or
 * truncated: the template line under the drop zone (MI:3164), the preview's
 * full note that errored rows come back as a file (MI:3186), and the result's
 * "Download the {n} errored rows to fix and re-import." link (MI:3202).
 *
 * The link is the part with real work behind it — nothing on the API hands the
 * skipped rows back, so the file is built here from the rows already in hand.
 * These pin the file's shape (it has to survive being fixed and re-imported),
 * its name, which record the rows are taken from, and the drawn copy.
 *
 * The ceiling is the other load-bearing fact: the canvas says 50MB, the
 * endpoint validates `max:5120`, and a sub-line promising ten times what the
 * server accepts is worse than no sub-line.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
vi.mock("@/modules/platform-operations/hooks/use-operations", () => ({
  usePreviewCourseImport: () => ({ isPending: false, mutateAsync: vi.fn() }),
  useImportCourses: () => ({ isPending: false, mutate: vi.fn() }),
}))

import {
  BulkImportTab,
  erroredRowsCsv,
  erroredRowsFileName,
  erroredRowsFrom,
} from "@/modules/institutions/drawer/BulkImportTab"
import type {
  CourseImportPreview,
  CourseImportResult,
  CourseImportRow,
} from "@/modules/platform-operations/types"

function row(over: Partial<CourseImportRow> = {}): CourseImportRow {
  return {
    row: 2,
    code: "CSC101",
    title: "Introduction to Computing",
    creditUnits: 3,
    courseType: "DEPARTMENTAL",
    level: "Year 1",
    department: "CSC",
    description: "Foundations of computing.",
    valid: true,
    errors: [],
    outcome: "create",
    ...over,
  }
}

const source = readFileSync(
  path.resolve(
    process.cwd(),
    "src/modules/institutions/drawer/BulkImportTab.tsx"
  ),
  "utf8"
)

/** The source with its JSX line-wrapping collapsed, so copy reads as one line. */
const flat = source.replace(/\s+/g, " ")

const template = readFileSync(
  path.resolve(process.cwd(), "public/templates/courses.csv"),
  "utf8"
)

const idle = renderToStaticMarkup(
  createElement(BulkImportTab, { tenantId: 7, institution: "Makerere" })
)

describe("the errored-rows CSV", () => {
  it("carries the row number, the row's content and the reason", () => {
    const csv = erroredRowsCsv([
      row({
        row: 14,
        code: "MTH201",
        title: "Linear Algebra",
        valid: false,
        errors: ["A level is required (one of: Year 1, Year 2)."],
      }),
    ])

    expect(csv.split("\n")).toEqual([
      '"row","code","title","credit_units","course_type","level","department","description","reason"',
      '"14","MTH201","Linear Algebra","3","DEPARTMENTAL","Year 1","CSC","Foundations of computing.","A level is required (one of: Year 1, Year 2)."',
    ])
  })

  it("carries the description the operator uploaded", () => {
    // validateCourseRow() returns `description` on both the preview and the
    // commit rows, and importCourses() writes it. Dropping it here would mean
    // a corrected re-import silently blanks a description that was in the
    // original upload.
    const csv = erroredRowsCsv([
      row({
        description: "Vectors, matrices, eigenvalues.",
        valid: false,
        errors: ["x"],
      }),
    ])

    expect(csv).toContain('"Vectors, matrices, eigenvalues."')
  })

  it("keeps a comma inside a title in one column", () => {
    const csv = erroredRowsCsv([
      row({ title: "Ethics, Law and Society", valid: false, errors: ["x"] }),
    ])

    expect(csv).toContain('"Ethics, Law and Society"')
  })

  it("doubles the quotes a reason names a level with", () => {
    const csv = erroredRowsCsv([
      row({
        valid: false,
        errors: ['No level named "Year 7" in this institution.'],
      }),
    ])

    expect(csv).toContain('"No level named ""Year 7"" in this institution."')
  })

  it("joins several reasons the way the preview shows them", () => {
    const csv = erroredRowsCsv([
      row({ valid: false, errors: ["Title is required.", "No level."] }),
    ])

    expect(csv).toContain('"Title is required.; No level."')
  })

  it("leaves an absent level, department or description empty rather than null", () => {
    const csv = erroredRowsCsv([
      row({
        level: null,
        department: null,
        description: null,
        valid: false,
        errors: ["x"],
      }),
    ])

    expect(csv).toContain('"3","DEPARTMENTAL","","","","x"')
    expect(csv).not.toContain("null")
  })

  it("writes the header alone when there is nothing to fix", () => {
    expect(erroredRowsCsv([])).toBe(
      '"row","code","title","credit_units","course_type","level","department","description","reason"'
    )
  })

  it("uses the columns the served template uses, so a fixed file re-imports", () => {
    const columns = template.trim().split(",")
    const header = erroredRowsCsv([])
      .split(",")
      .map((cell) => cell.replace(/"/g, ""))

    // `row` and `reason` are for the operator; the parser ignores headers it
    // does not know. Everything else has to be a column the template names,
    // in the template's own order — including `description`.
    expect(header.filter((c) => c !== "row" && c !== "reason")).toEqual(columns)
  })

  it("names columns the API's header map actually recognises", () => {
    // Mirrors PlatformTenantActionService::COURSE_HEADERS, which matches on
    // the letters and digits of a header alone.
    const known = [
      "code",
      "coursecode",
      "title",
      "coursetitle",
      "name",
      "coursename",
      "creditunits",
      "credits",
      "units",
      "coursetype",
      "type",
      "level",
      "levelname",
      "department",
      "departmentcode",
      "description",
    ]

    for (const column of template.trim().split(",")) {
      expect(known).toContain(column.replace(/[^a-z0-9]/gi, "").toLowerCase())
    }
  })
})

describe("the errored-rows file name", () => {
  it("is named after the file it came out of", () => {
    expect(erroredRowsFileName("courses_2026S2.csv")).toBe(
      "courses_2026S2-errored-rows.csv"
    )
  })

  it("survives a name with dots in it", () => {
    expect(erroredRowsFileName("courses.2026.s2.xlsx")).toBe(
      "courses.2026.s2-errored-rows.csv"
    )
  })

  it("falls back when there is no file name to borrow", () => {
    expect(erroredRowsFileName(null)).toBe("errored-rows.csv")
    expect(erroredRowsFileName("")).toBe("errored-rows.csv")
  })
})

describe("which rows the download is built from", () => {
  const preview: CourseImportPreview = {
    rows: [
      row(),
      row({ row: 3, valid: false, errors: ["Title is required."] }),
    ],
    valid: 1,
    invalid: 1,
  }

  const result: CourseImportResult = {
    created: 1,
    updated: 0,
    skipped: 2,
    rows: [
      row({ outcome: "created" }),
      row({ row: 3, valid: false, errors: ["Title is required."] }),
      // Only the commit can know about this one.
      row({
        row: 9,
        valid: false,
        outcome: "failed",
        errors: ["SQLSTATE[23000]: duplicate code"],
      }),
    ],
  }

  it("prefers the committed rows, which include what the database refused", () => {
    expect(erroredRowsFrom(result, preview).map((r) => r.row)).toEqual([3, 9])
  })

  it("falls back to the preview when the commit returned no rows", () => {
    expect(
      erroredRowsFrom({ ...result, rows: [] }, preview).map((r) => r.row)
    ).toEqual([3])
  })

  it("has nothing to offer when every row imported", () => {
    expect(
      erroredRowsFrom(null, { rows: [row()], valid: 1, invalid: 0 })
    ).toEqual([])
    expect(erroredRowsFrom(null, null)).toEqual([])
  })
})

describe("the drawn sentences", () => {
  it("offers the template, at the ceiling the server actually accepts", () => {
    expect(idle).toContain(
      "courses.csv · imported into Makerere only · up to 5MB · a template with the required columns is "
    )
    expect(idle).toContain('href="/templates/courses.csv"')
    expect(idle).toContain(">here</a>")
  })

  it("does not promise the drawn 50MB, which the endpoint refuses", () => {
    // PlatformTenantDataController::validatedFile validates `max:5120`.
    expect(idle).not.toContain("50MB")
  })

  it("says in the preview that the errored rows come back as a file", () => {
    expect(flat).toContain(
      "Errored rows are skipped and returned as a downloadable file — the import still commits."
    )
    expect(flat).not.toContain(
      "Errored rows are skipped — the import still commits."
    )
  })

  it("offers the download in the result, in the drawn words", () => {
    expect(flat).toContain("Download the {errored.length} errored row")
    expect(flat).toContain("to fix and re-import.")
  })

  it("only offers it when there are rows to fix", () => {
    expect(flat).toContain("{errored.length > 0 && (")
  })
})
