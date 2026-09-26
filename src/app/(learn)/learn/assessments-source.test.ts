import { existsSync, readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

/**
 * Where the student's Assessments list gets its rows.
 *
 * It used to merge two sources: papers authored in QHub, and a mirror of an
 * external LMS. The mirror was never connected on any institution, so the
 * second source contributed nothing and could contribute nothing — while still
 * gating the list's spinner and its retry on a query that had no answer to
 * give. The rows are the authored papers now, and this pins that.
 *
 * Source-read rather than rendered: the suite is node-only (no JSX, no DOM —
 * see vitest.config.ts), the same shape as grades-copy.test.ts beside it.
 */

const at = (file: string) => path.join(process.cwd(), file)
const read = (file: string) => readFileSync(at(file), "utf8")

const PAGE = read("src/app/(learn)/learn/page.tsx")
const SCHEDULE_API = read("src/services/studentScheduleApi.ts")

/** JSX wraps an expression across lines; the expression is still one. */
const flat = (source: string) => source.replace(/\s+/g, " ")

describe("the Assessments list", () => {
  it("draws the authored papers and nothing else", () => {
    expect(flat(PAGE)).toContain(
      "rows={(sittableQuery.data ?? []).map(toSittableRow)}"
    )
  })

  it("waits on the query it actually reads", () => {
    expect(flat(PAGE)).toContain("loading={sittableQuery.isLoading}")
    expect(flat(PAGE)).toContain("failed={sittableQuery.isError}")
  })

  it("holds no second source to merge", () => {
    expect(PAGE).not.toContain("assessmentsQuery")
  })
})

describe("the mirror's endpoint", () => {
  it("has no client left to call it", () => {
    expect(SCHEDULE_API).not.toContain("/assessments/upcoming")
    expect(SCHEDULE_API).not.toContain("WireAssessment")
  })

  it("left no module behind for it", () => {
    expect(existsSync(at("src/modules/learn/data/assessments.ts"))).toBe(false)
  })
})
