import { readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { describe, expect, it } from "vitest"

/**
 * The legacy services may only call routes the API actually registers.
 *
 * LEG-01 found the `(dashboard)` app naming about twenty-five endpoints that
 * do not exist: designed contracts that were wired up and then never built,
 * so the screens behind them 404 on every institution. W4-LEG-1a decided page
 * by page what happens to those screens; this test holds the other half of
 * the bargain for the five services W4-LEG-1c repaired — that every path they
 * still name is one the API answers.
 *
 * It reads the source rather than mocking the client, because a call that
 * nothing renders is still a call: the point is that the string is gone, not
 * that some code path avoids it.
 */

const SRC = fileURLToPath(new URL("../../", import.meta.url))

const SERVICES = [
  "modules/student-grades/services/grades.service.ts",
  "modules/director/services/director.service.ts",
  "modules/enrollment/services/enrollment.service.ts",
  "modules/moodle-sync/services/moodle-sync.service.ts",
  "modules/student-grades/services/grading-schemes.service.ts",
] as const

/**
 * Every route the API registers under the five prefixes these services use,
 * with each parameter written `{}`. Transcribed from
 * qhub_backend_api/routes/api/{result,enrollment,moodle_sync,fee,academic}.php
 * — the same list `php artisan route:list` prints.
 *
 * A real route that is missing from here will fail this test rather than pass
 * it, which is the safe direction: adding a call means coming back to say
 * which route serves it.
 */
const REGISTERED: readonly string[] = [
  // result.php
  "/results/grade-scales",
  "/results/grade-scales/{}",
  "/results/grades",
  "/results/grades/bulk",
  "/results/grades/course/{}/semester/{}",
  "/results/grades/publish/{}",
  "/results/grades/student/{}",
  "/results/grades/{}",
  "/results/grades/{}/approve",
  "/results/grades/{}/reject",
  "/results/grades/{}/submit",
  "/results/cgpa/calculate/{}/{}",
  "/results/cgpa/student/{}",
  "/results/gradebook",
  "/results/gradebook/mark",
  "/results/gradebook/submit-course",

  // enrollment.php
  "/enrollments",
  "/enrollments/attendance",
  "/enrollments/attendance/bulk",
  "/enrollments/attendance/schedule/{}",
  "/enrollments/attendance/student/{}",
  "/enrollments/attendance/{}",
  "/enrollments/bulk",
  "/enrollments/offering/{}",
  "/enrollments/student/{}",
  "/enrollments/{}",
  "/enrollments/{}/drop",

  // moodle_sync.php
  "/moodle-sync/assessments",
  "/moodle-sync/assessments/course/{}",
  "/moodle-sync/assessments/pull-all",
  "/moodle-sync/assessments/pull/{}",
  "/moodle-sync/assessments/upcoming",
  "/moodle-sync/calendar",
  "/moodle-sync/calendar/course/{}",
  "/moodle-sync/calendar/pull",
  "/moodle-sync/calendar/pull/{}",
  "/moodle-sync/calendar/upcoming",
  "/moodle-sync/calendar/{}",
  "/moodle-sync/categories",
  "/moodle-sync/categories/pull",
  "/moodle-sync/categories/pull/{}",
  "/moodle-sync/categories/push",
  "/moodle-sync/categories/push-hierarchy/{}",
  "/moodle-sync/categories/{}",
  "/moodle-sync/courses",
  "/moodle-sync/courses/pull",
  "/moodle-sync/courses/pull/{}",
  "/moodle-sync/courses/push-bulk",
  "/moodle-sync/courses/push/{}",
  "/moodle-sync/courses/{}",
  "/moodle-sync/enrollments",
  "/moodle-sync/enrollments/errors",
  "/moodle-sync/enrollments/pull/{}",
  "/moodle-sync/enrollments/push-all",
  "/moodle-sync/enrollments/push/{}",
  "/moodle-sync/grades",
  "/moodle-sync/grades/course/{}",
  "/moodle-sync/grades/my",
  "/moodle-sync/grades/pull-all",
  "/moodle-sync/grades/pull/{}",
  "/moodle-sync/grades/student/{}",
  "/moodle-sync/users",
  "/moodle-sync/users/pull",
  "/moodle-sync/users/pull/{}",
  "/moodle-sync/users/push-bulk",
  "/moodle-sync/users/push/{}",
  "/moodle-sync/users/user/{}",
  "/moodle-sync/users/{}",

  // fee.php — the director composes its money figures out of these
  "/fees/invoices",
  "/fees/invoices/my",
  "/fees/invoices/overdue",
  "/fees/invoices/resolve",
  "/fees/invoices/student/{}",
  "/fees/invoices/{}",
  "/fees/invoices/{}/cancel",
  "/fees/invoices/{}/waive",
  "/fees/reports/collections-trend",
  "/fees/reports/outstanding",
  "/fees/reports/summary",

  // academic.php — mounted under prefix('academic') by routes/api.php. Only
  // the one route the grading-schemes service reads; the rest of academic.php
  // belongs to modules this slice did not touch.
  "/academic/grading-schemes",
]

/**
 * The calls this slice removed, as they were written. Named one by one so the
 * failure says which one came back, and checked against the code with its
 * comments stripped — the retirement notes quote these paths on purpose.
 */
const RETIRED: readonly string[] = [
  "/results/dashboard",
  "/results/grades/distribution",
  "/results/programs/performance",
  "/results/cgpa/trends",
  "/results/students/top-performers",
  "/results/grades/grouped",
  "/results/reports/director-grade-summary",
  "/students/me/results",
  "/students/me/courses/",
  "/enrollments/trend",
  "/moodle-sync/categories/needs-mapping",
  "/moodle-sync/categories/push-subtree/",
  "/moodle-sync/assessments/my",
  "/moodle-sync/assessments/sync-status",
  "/moodle-sync/assessments/ca-preview/",
  // gradingSchemesApi.addScale posted to `${BASE}/${schemeId}/scales`. The
  // fragment is what is distinctive: the old BASE was "/grading-schemes",
  // which is a substring of the real "/academic/grading-schemes" and so
  // cannot be matched on its own. The write that posted to BASE itself is
  // held by the read-only assertion further down, not by this list.
  "/scales",
]

/** Comments quote dead routes deliberately; only real code is scanned. */
function codeOf(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .map((line) => line.replace(/(^|\s)\/\/.*$/, ""))
    .join("\n")
    .replace(/^\s*const BASE = "[^"]*"\s*$/gm, "")
}

/** Every API path a file names, with `${BASE}` resolved and ids as `{}`. */
function calledPaths(source: string): string[] {
  const base = /const BASE = "([^"]*)"/.exec(source)?.[1] ?? ""
  const found = new Set<string>()

  for (const match of codeOf(source).matchAll(/`([^`]*)`|"(\/[^"]*)"/g)) {
    const literal = match[1] ?? match[2]
    if (literal === undefined) continue
    if (
      match[1] !== undefined &&
      !literal.startsWith("/") &&
      !literal.startsWith("${BASE}")
    )
      continue

    found.add(literal.replaceAll("${BASE}", base).replace(/\$\{[^}]*\}/g, "{}"))
  }

  return [...found].sort()
}

describe("the legacy services W4-LEG-1c repaired", () => {
  const sources = SERVICES.map((path) => ({
    path,
    source: readFileSync(join(SRC, path), "utf8"),
  }))

  it("reads all five services", () => {
    // The guard against a path that quietly resolved to nothing.
    for (const { path, source } of sources) {
      expect(source.length, path).toBeGreaterThan(1000)
    }
  })

  it("finds the calls it is meant to be checking", () => {
    // If the extraction ever stops matching, every other assertion here
    // passes vacuously — so it is asserted on its own first.
    const all = sources.flatMap(({ source }) => calledPaths(source))

    expect(all.length).toBeGreaterThan(40)
    expect(all).toContain("/results/grades/{}/submit")
    expect(all).toContain("/fees/reports/collections-trend")
    expect(all).toContain("/academic/grading-schemes")
  })

  it("calls no route the API does not register", () => {
    const unregistered = sources.flatMap(({ path, source }) =>
      calledPaths(source)
        .filter((called) => !REGISTERED.includes(called))
        .map((called) => `${path}: ${called}`)
    )

    expect(unregistered).toEqual([])
  })

  it("has not brought back any of the calls it removed", () => {
    const returned = sources.flatMap(({ path, source }) => {
      const code = codeOf(source)

      return RETIRED.filter((dead) => code.includes(dead)).map(
        (dead) => `${path}: ${dead}`
      )
    })

    expect(returned).toEqual([])
  })

  it("keeps the wave-1 money fixes in the director service", () => {
    // W1-FEE-1 divided the collections trend by 100 (the API answers kobo,
    // the chart reads naira), made `expected` nullable so an unmeasured
    // target stays "—" rather than 0, and read `totalInvoiced` — reading
    // `totalExpected` had put the collection rate over 100%.
    const director = sources[1].source

    expect(director).toContain("/fees/reports/collections-trend")
    expect(director).toContain("collected: row.collected / 100")
    expect(director).toContain("expected: row.expected === null")
    expect(director).toContain("expected: number | null")
    expect(director).toContain("summaryData?.totalInvoiced")
    expect(director).not.toContain("summaryData?.totalExpected")
  })

  it("keeps the grading-schemes service read-only", () => {
    // The two writes it used to make both posted to routes academic.php does
    // not register, and that is deliberate: GradingSchemeController's own
    // docblock says "Read-only for now". A re-added create() would post to
    // "/academic/grading-schemes", a path that IS in REGISTERED — the list
    // above does not know verbs — so the ban on writes is asserted directly.
    const gradingSchemes = sources[4]

    expect(gradingSchemes.path).toContain("grading-schemes.service.ts")

    const code = codeOf(gradingSchemes.source)

    expect(code).toContain("apiClient.get")
    expect(code).not.toMatch(/apiClient\.(post|put|patch|delete)/)
    expect(code).not.toContain("createApiMutationOptions")
  })
})
