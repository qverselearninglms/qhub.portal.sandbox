import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  estateStats,
  filterInstitutions,
  institutionQuery,
  institutionSecondaryLine,
  institutionsFooter,
  institutionsSubtitle,
  issuesToggleLabel,
  openIssueText,
  pageFor,
  storageConsumed,
  type Paging,
} from "@/modules/institutions/components/InstitutionsView"
import { consoleSearchHref } from "@/modules/institutions/components/PlatformShell"
import type {
  EstateInstitution,
  EstateOverview,
} from "@/modules/platform-observability/types"

/** A rollup row with only the fields the filter reads set on purpose. */
function row(
  id: number,
  name: string,
  slug: string,
  issues = 0,
  domain: string | null = null,
  usedBytes = 0
): EstateInstitution {
  return {
    id,
    name,
    slug,
    domain,
    openIssue: null,
    contactEmail: null,
    status: "active",
    plan: null,
    programCategories: [],
    health: issues > 0 ? "FAIL" : "OK",
    issues,
    students: 0,
    lecturers: 0,
    programs: 0,
    activity24h: 0,
    capturedAt: null,
    healthScore: null,
    modules: [],
    integrations: {},
    storage: { usedBytes, quotaBytes: null },
  }
}

const ESTATE = [
  row(1, "University of Lagos", "unilag", 0, "unilag.edu.ng"),
  row(2, "Yaba College of Technology", "yabatech", 2),
  row(3, "University of Nigeria, Nsukka", "unn", 0, "unn.edu.ng"),
  row(4, "Lagos State University", "lasu", 1, "lasu.edu.ng"),
]

/** An estate rollup with only the figures a test is about set on purpose. */
function overview(
  over: {
    institutions?: EstateInstitution[]
    totals?: Partial<EstateOverview["totals"]>
    health?: Partial<EstateOverview["health"]>
  } = {}
): EstateOverview {
  return {
    institutions: over.institutions ?? [],
    totals: {
      institutions: 0,
      active: 0,
      suspended: 0,
      students: 0,
      lecturers: 0,
      programs: 0,
      activity24h: 0,
      databaseBytes: 0,
      sessionsNow: 0,
      openTickets: 0,
      failedJobs24h: 0,
      uptime30d: null,
      ...over.totals,
    },
    health: {
      failing: 0,
      warning: 0,
      healthy: 0,
      unknown: 0,
      ...over.health,
    },
    lastCapturedAt: null,
  }
}

const TB = 1024 ** 4

const ids = (rows: EstateInstitution[]) => rows.map((r) => r.id)

describe("the institutions list's ?q= filter", () => {
  it("q=unilag narrows the rows to that institution", () => {
    expect(
      ids(filterInstitutions(ESTATE, { query: "unilag", issuesOnly: false }))
    ).toEqual([1])
  })

  it("an empty q shows every institution", () => {
    expect(
      ids(filterInstitutions(ESTATE, { query: "", issuesOnly: false }))
    ).toEqual([1, 2, 3, 4])
  })

  it("a blank q is no query, not a filter that matches nothing", () => {
    expect(
      ids(filterInstitutions(ESTATE, { query: "   ", issuesOnly: false }))
    ).toEqual([1, 2, 3, 4])
  })

  it("matches the name as well as the slug, ignoring case", () => {
    expect(
      ids(filterInstitutions(ESTATE, { query: "LAGOS", issuesOnly: false }))
    ).toEqual([1, 4])
    expect(
      ids(filterInstitutions(ESTATE, { query: "Yabatech", issuesOnly: false }))
    ).toEqual([2])
  })

  it("returns no rows when nothing matches", () => {
    expect(
      filterInstitutions(ESTATE, { query: "harvard", issuesOnly: false })
    ).toEqual([])
  })

  it("combines with 'issues only' rather than replacing it", () => {
    expect(
      ids(filterInstitutions(ESTATE, { query: "lagos", issuesOnly: true }))
    ).toEqual([4])
    expect(
      ids(filterInstitutions(ESTATE, { query: "", issuesOnly: true }))
    ).toEqual([2, 4])
  })

  /*
   * The address half of MI-044-17. "unn.edu" is in no name and no slug — the
   * slug is "unn" — so a row found for it can only have been found by its
   * domain.
   */
  it("finds an institution by the host it is reached on", () => {
    expect(
      ids(filterInstitutions(ESTATE, { query: "unn.edu", issuesOnly: false }))
    ).toEqual([3])
    expect(
      ids(filterInstitutions(ESTATE, { query: "EDU.NG", issuesOnly: false }))
    ).toEqual([1, 3, 4])
  })

  it("treats an institution with no domain yet as having nothing to match", () => {
    // Provisioned but not yet addressable: no host, so no host match — and
    // no throw either, which a bare `.toLowerCase()` on null would be.
    expect(
      filterInstitutions(ESTATE, { query: "yabatech.edu", issuesOnly: false })
    ).toEqual([])
    expect(
      ids(filterInstitutions(ESTATE, { query: "yabatech", issuesOnly: false }))
    ).toEqual([2])
  })
})

describe("the drawn sentences on the institutions list", () => {
  it("names the estate, its healthy half and what needs attention here", () => {
    expect(
      institutionsSubtitle({ tenants: 118, healthy: 96, attentionOnPage: 2 })
    ).toBe("118 tenants · 96 healthy · 2 on this page need attention right now")
  })

  it("offers the system-issues filter, then says it is on", () => {
    expect(issuesToggleLabel(false, 4)).toBe("System issues · 4")
    expect(issuesToggleLabel(true, 4)).toBe("Showing system issues only")
  })

  it("counts this page of the matching set, or every institution with issues", () => {
    expect(
      institutionsFooter({ issuesOnly: false, shown: 6, matching: 118 })
    ).toBe("Showing 6 of 118 institutions")
    expect(
      institutionsFooter({ issuesOnly: true, shown: 4, matching: 4 })
    ).toBe("Showing 4 institutions with open issues")
  })

  it("says what is wrong in the failing check's own words", () => {
    // The drawn cell is a sentence, not a count. The rollup carries the worst
    // failing check's summary, so the count is no longer all this can say.
    expect(
      openIssueText({ issues: 1, openIssue: "SIS sync failing since 02:14" })
    ).toBe("SIS sync failing since 02:14")
    expect(
      openIssueText({ issues: 3, openIssue: "No grading scheme configured" })
    ).toBe("No grading scheme configured")
  })

  it("falls back to the count when a failing check recorded no words", () => {
    // `tenant_health_checks.summary` is nullable. How many checks are failing
    // is still true; a blank cell would read as nothing being wrong.
    expect(openIssueText({ issues: 1, openIssue: null })).toBe(
      "1 failing check"
    )
    expect(openIssueText({ issues: 3, openIssue: null })).toBe(
      "3 failing checks"
    )
  })

  it("leaves OPEN ISSUE as a dash when nothing is failing", () => {
    expect(openIssueText({ issues: 0, openIssue: null })).toBe("—")
  })

  it("puts the registry's address under the institution's name", () => {
    expect(
      institutionSecondaryLine({
        contactEmail: "registrar@unilag.edu.ng",
        domain: "unilag.edu.ng",
        slug: "unilag",
      })
    ).toBe("registrar@unilag.edu.ng")
  })

  it("shows where the school lives when no admin address was recorded", () => {
    expect(
      institutionSecondaryLine({
        contactEmail: null,
        domain: "unilag.edu.ng",
        slug: "unilag",
      })
    ).toBe("unilag.edu.ng")
  })

  it("falls back to the slug for an institution not yet addressable", () => {
    // Provisioned, no admin recorded and no domain yet: the row still has to
    // say which institution it is.
    expect(
      institutionSecondaryLine({
        contactEmail: null,
        domain: null,
        slug: "unilag",
      })
    ).toBe("unilag")
  })
})

describe("the stat strip", () => {
  it("is the six figures the draft names, in that order", () => {
    expect(estateStats(overview()).map((s) => s.label)).toEqual([
      "Institutions",
      "Degraded now",
      "Sync failures (24h)",
      "Learners on platform",
      "Storage consumed",
      "Open tickets",
    ])
  })

  const byLabel = (data: EstateOverview | undefined, label: string) => {
    const stat = estateStats(data).find((s) => s.label === label)
    if (!stat) throw new Error(`no ${label} stat`)

    return stat
  }

  it("counts institutions and says how many are active", () => {
    const stat = byLabel(
      overview({ totals: { institutions: 118, active: 114 } }),
      "Institutions"
    )

    expect(stat.value).toBe("118")
    expect(stat.note).toBe("114 active")
  })

  it("draws the degraded count in red, and only calls for action when there is some", () => {
    const some = byLabel(overview({ health: { failing: 4 } }), "Degraded now")
    expect(some.value).toBe("4")
    expect(some.tone).toBe("neg")
    expect(some.note).toBe("needs action")

    // Nothing degraded needs no action — the drawn delta would be a lie.
    const none = byLabel(overview({ health: { failing: 0 } }), "Degraded now")
    expect(none.value).toBe("0")
    expect(none.note).toBeUndefined()
  })

  /*
   * The rollup has no count of syncs that failed in a day. It has
   * `failedJobs24h`, which the operations console already shows under its own
   * name — borrowing it here would give one number two meanings.
   */
  it("leaves sync failures unmeasured rather than borrowing the queue's number", () => {
    const stat = byLabel(
      overview({ totals: { failedJobs24h: 9 } }),
      "Sync failures (24h)"
    )

    expect(stat.value).toBe("—")
    expect(stat.note).toBeUndefined()
    expect(
      estateStats(overview({ totals: { failedJobs24h: 9 } })).map(
        (s) => s.value
      )
    ).not.toContain("9")
  })

  it("compacts the estate's learners", () => {
    expect(
      byLabel(
        overview({ totals: { students: 1_240_000 } }),
        "Learners on platform"
      )
    ).toEqual({
      label: "Learners on platform",
      value: "1.24M",
      note: "estate-wide",
    })
  })

  it("adds up the files every institution is holding", () => {
    const stat = byLabel(
      overview({
        institutions: [
          row(1, "a", "a", 0, null, TB),
          row(2, "b", "b", 0, null, TB),
        ],
      }),
      "Storage consumed"
    )

    expect(stat.value).toBe("2.0 TB")
    expect(stat.note).toBe("estate-wide")
  })

  it("counts unresolved tickets without tinting them", () => {
    const stat = byLabel(
      overview({ totals: { openTickets: 47 } }),
      "Open tickets"
    )

    expect(stat.value).toBe("47")
    expect(stat.note).toBe("unresolved")
    expect(stat.tone).toBeUndefined()
  })

  it("holds its shape before the rollup has answered", () => {
    expect(estateStats(undefined).map((s) => s.value)).toEqual([
      "0",
      "0",
      "—",
      "0",
      "0 MB",
      "0",
    ])
  })

  it("sums storage over the estate, not over a page", () => {
    expect(storageConsumed([])).toBe(0)
    expect(
      storageConsumed([
        row(1, "a", "a", 0, null, 3),
        row(2, "b", "b", 0, null, 4),
      ])
    ).toBe(7)
  })
})

describe("reading q from the address", () => {
  it("reads ?q= and trims it", () => {
    expect(institutionQuery(new URLSearchParams("q=%20unilag%20"))).toBe(
      "unilag"
    )
  })

  it("treats an absent or blank q as no query", () => {
    expect(institutionQuery(new URLSearchParams(""))).toBe("")
    expect(institutionQuery(new URLSearchParams("q="))).toBe("")
  })

  it("reads back exactly what the top-bar search writes", () => {
    const href = consoleSearchHref("Yaba Tech & co")
    const params = new URL(href, "https://console.example").searchParams

    expect(institutionQuery(params)).toBe("Yaba Tech & co")
  })
})

describe("the page a search lands on", () => {
  it("keeps the page while the query is unchanged", () => {
    expect(pageFor({ query: "uni", page: 3 }, "uni")).toBe(3)
  })

  it("starts a new query at page one", () => {
    expect(pageFor({ query: "uni", page: 3 }, "unilag")).toBe(1)
    expect(pageFor({ query: "", page: 2 }, "unilag")).toBe(1)
  })

  /**
   * The pair of lines the view runs on every render: the state it adopts for
   * the query in the address, and the page it then draws. Nothing renders
   * here (see the wiring suite below for why), so the sequence is driven
   * through the same two steps the view takes, in the same order.
   */
  function render(paging: Paging, query: string) {
    const adopted = paging.query !== query ? { query, page: 1 } : paging

    return { paging: adopted, page: pageFor(adopted, query) }
  }

  it("does not restore an earlier query's page when that query comes back", () => {
    // The unfiltered estate, turned to page 2.
    const turned: Paging = { query: "", page: 2 }

    // "lagos" is a query the page has not been turned for, so page one.
    const searched = render(turned, "lagos")
    expect(searched.page).toBe(1)

    // Clearing the search is a fresh search too, even though its query is the
    // one page 2 was turned for: page one, not page 2 again.
    const cleared = render(searched.paging, "")
    expect(cleared.page).toBe(1)
    expect(cleared.paging).toEqual({ query: "", page: 1 })
  })

  it("keeps the page turned within one query across renders", () => {
    const turned: Paging = { query: "lagos", page: 3 }

    expect(render(turned, "lagos").page).toBe(3)
    expect(render(turned, "lagos").paging).toBe(turned)
  })
})

/**
 * This suite has no JSX runner (vitest.config.ts), so nothing renders the
 * view. The functions above are tested directly; this guards the other half —
 * that the view still reads the address and hands it to them.
 */
describe("the view's wiring of ?q=", () => {
  const code = readFileSync(
    path.resolve(
      process.cwd(),
      "src/modules/institutions/components/InstitutionsView.tsx"
    ),
    "utf8"
  )
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

  it("reads q from the address bar", () => {
    expect(code).toMatch(
      /const query = institutionQuery\(useSearchParams\(\)\)/
    )
  })

  /*
   * These patterns allow any whitespace between their tokens, and name only
   * the arguments they are about. W2-INST-2 edits this view next wave (pager
   * of 6, a REGION column, the subtitle), and prettier rewraps a line as soon
   * as one more field is added to it — a rewrap is not a regression, and a
   * test that reads as one would be noise the next author learns to ignore.
   */
  it("filters the rows it renders by that query", () => {
    // `query\s*[,}]` rather than `\bquery\b`: the second would be satisfied by
    // `{ query: "", issuesOnly }`, which reads the same and filters nothing.
    expect(code).toMatch(
      /filterInstitutions\(\s*data\?\.institutions\s*\?\?\s*\[\],\s*\{[^}]*\bquery\s*[,}]/
    )
    expect(code).toMatch(/const pageRows = rows\.slice\(/)
  })

  it("resets the page when the query changes", () => {
    expect(code).toMatch(/const page = pageFor\(\s*paging,\s*query\s*\)/)
    expect(code).toMatch(/setPaging\(\{\s*query,\s*page:/)
  })

  it("adopts the new query during render, so an old page cannot come back", () => {
    expect(code).toMatch(
      /if \(paging\.query !== query\)\s*setPaging\(\{\s*query,\s*page: 1\s*\}\)/
    )
  })

  it("gives useSearchParams the Suspense boundary a prerender needs", () => {
    expect(code).toMatch(/<Suspense fallback=\{null\}>/)
    expect(code).toMatch(/<Institutions \{\.\.\.props\} \/>/)
  })

  it("pages six rows at a time, as the pager is drawn", () => {
    expect(code).toMatch(/const PAGE_SIZE = 6\b/)
  })

  it("draws the columns the draft draws, in that order", () => {
    const headers = [...code.matchAll(/<div>([A-Z][A-Z ()]*)<\/div>/g)].map(
      (m) => m[1]
    )

    expect(headers).toEqual([
      "INSTITUTION",
      "REGION",
      "LEARNERS",
      "LAST SYNC",
      "OPEN ISSUE",
      "HEALTH",
    ])
    // PLAN was in the shipped table and in no draft of it.
    expect(headers).not.toContain("PLAN")
  })

  it("keeps the drawn column widths the new column has to fit", () => {
    expect(code).toContain('"1.5fr 120px 110px 130px 1.2fr 160px 40px"')
  })

  it("draws the line under the name through the fallback, not the slug", () => {
    expect(code).toMatch(/\{institutionSecondaryLine\(row\)\}/)
    expect(code).not.toMatch(/\{row\.domain \?\? row\.slug\}/)
  })

  /*
   * The wave-1 review: a filtered list that looks like the whole estate. The
   * query is shown, and the ✕ beside it clears `?q=` from the address, which
   * is the only place the filter lives — the top bar's box is keyed on it.
   */
  it("shows the query it is filtered by, and offers a way out of it", () => {
    expect(code).toMatch(/query !== ""/)
    expect(code).toMatch(/aria-label="Clear search"/)
    expect(code).toMatch(/onClick=\{\(\) => router\.push\(pathname\)\}/)
  })
})
