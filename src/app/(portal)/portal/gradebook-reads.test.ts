import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it, vi } from "vitest"

/**
 * What the portal asks the gradebook for (portal-student-24-42:G03 · G09).
 *
 * Three different questions, and they had been one request. The roster is
 * paged and filtered by the SERVER (README 508-511, bundle 47's standing
 * convention); the term's shape — its courses, schemes and status tallies —
 * is read outside those filters, because a count a confirm or a dashboard
 * card names must be computed outside the active filter (README 527-528);
 * and the approval queue is read with ?scope=approval, which is what widens a
 * head of department past their own teaching to the department they head.
 *
 * There is no JSX runner here (vitest.config.ts), so the transport is tested
 * against a mocked client and the wiring by scanning the source that calls
 * it — the way the rest of this suite tests a page.
 */

const { get } = vi.hoisted(() => ({ get: vi.fn() }))

vi.mock("@/lib/clients/apiClient", () => ({ default: { get } }))

import { gradebookApi } from "@/services/gradebookApi"

const AUTH = { access_token: true }

/** The page with its comments removed, so only code is scanned. */
const PAGE = readFileSync(
  path.join(process.cwd(), "src/app/(portal)/portal/page.tsx"),
  "utf8"
)
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

/**
 * One region of the page rather than the whole file: everything else on it
 * belongs to another slice, and a scan that reached into it would fail for
 * their reasons.
 */
function block(from: string, to: string): string {
  const start = PAGE.indexOf(from)

  expect(start).toBeGreaterThan(-1)

  const end = PAGE.indexOf(to, start)

  expect(end).toBeGreaterThan(start)

  return PAGE.slice(start, end)
}

describe("the request the roster makes", () => {
  it("sends the course, the search and the page as parameters", () => {
    get.mockResolvedValue({
      data: {},
      meta: { total: 312, page: 2, limit: 10 },
    })

    void gradebookApi.show({
      semesterId: 7,
      courseId: 21,
      search: "obi",
      page: 2,
      limit: 10,
    })

    expect(get).toHaveBeenCalledWith(
      "/results/gradebook?semesterId=7&courseId=21&search=obi&page=2&limit=10",
      AUTH
    )
  })

  it("carries the status and the scope the approval read needs", () => {
    get.mockResolvedValue({ data: {}, meta: { total: 0, page: 1, limit: 100 } })

    void gradebookApi.show({
      semesterId: 7,
      scope: "approval",
      status: "SUBMITTED",
      limit: 100,
    })

    expect(get).toHaveBeenCalledWith(
      "/results/gradebook?semesterId=7&status=SUBMITTED&scope=approval&limit=100",
      AUTH
    )
  })

  it("is the page's own roster read — course, search and page all sent", () => {
    const roster = block("const gradeRosterQuery", "const gradeRoster =")

    expect(roster).toContain("courseId: gradeCourseId")
    expect(roster).toContain("search: gradeSearch")
    expect(roster).toContain("page: gradePage")
    expect(roster).toContain("limit: GRADEBOOK_PAGE_SIZE")
  })

  it("no longer narrows the rows in the browser", () => {
    // The fault this closes: one fetch of a hundred, filtered by course here,
    // so a course beyond the hundredth enrolment read as empty.
    expect(PAGE).not.toContain(
      'gradeCourse === "All" || r.course === gradeCourse'
    )
    expect(PAGE).not.toContain("limit: 100,\n      search: gradeSearch")
  })
})

describe("the read the term's own figures come from", () => {
  it("is asked for outside the roster's filters", () => {
    const summary = block("const gradebookQuery", "const gradebook =")

    expect(summary).toContain("{ semesterId: gradeTerm, limit: 1 }")
    expect(summary).not.toContain("courseId")
    expect(summary).not.toContain("gradePage")
    expect(summary).not.toContain("gradeSearch")
  })

  it("is what the dashboard card counts, so a course chip cannot narrow it", () => {
    expect(PAGE).toContain("marksByStatus(gradebook?.statusCounts ?? {})")
  })
})

describe("the read the approval queue comes from", () => {
  it("names the status, and sends the scope only with the permission the server honours it for", () => {
    const approval = block("const approvalQuery", "const approval =")

    expect(approval).toContain(
      '...(mayApprove ? { scope: "approval" as const } : {})'
    )
    expect(approval).toContain('status: "SUBMITTED"')
    expect(approval).toContain("limit: APPROVAL_QUEUE_LIMIT")
  })

  it("is made for grades.manage too, so the Release control is reachable without grades.approve", () => {
    // Every figure Results prints comes from this read's statusCounts,
    // including the APPROVED count the release button is gated on. Gating
    // the read on grades.approve alone left a registry reader holding
    // grades.manage looking at a card with four "—" tiles and no control.
    const approval = block("const approvalQuery", "const approval =")

    expect(approval).toContain(
      "enabled: role !== null && admin && (mayApprove || mayRelease)"
    )
    expect(approval).not.toContain(
      "enabled: role !== null && admin && mayApprove,"
    )
  })

  it("does not leave the tiles reading a measured-looking zero while that read is out", () => {
    const results = block("<Results", "/>")

    expect(results).toContain(
      "loading={(mayApprove || mayRelease) && approvalQuery.isPending}"
    )
  })

  it("feeds the RESULTS badge, which counts the queue it points at", () => {
    const badges = block("badges={{", "onSignOut={")

    expect(badges).toContain("results: approval?.statusCounts?.SUBMITTED ?? 0")
    expect(badges).not.toContain("results: gradebook?.statusCounts")
  })
})

describe("what decides which controls Results draws", () => {
  it("is the permission list the server sent, not the shell's role", () => {
    expect(PAGE).toContain('perms.includes("grades.approve")')
    expect(PAGE).toContain('perms.includes("grades.manage")')
    expect(PAGE).toContain("setPerms(user.permissions)")
    // It belongs to the session that fetched it.
    expect(PAGE).toContain("setPerms([])")
  })

  it("hands Results both facts, and a null count while nothing measured", () => {
    const results = block("<Results", "onApprove={")

    expect(results).toContain("canApprove={mayApprove}")
    expect(results).toContain("canRelease={mayRelease}")
    expect(results).toContain(
      "counts={approval === undefined ? null : approval.statusCounts}"
    )
    expect(results).toContain("rows={approvalRows}")
  })
})
