import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  filterInstitutions,
  institutionQuery,
  pageFor,
  type Paging,
} from "@/modules/institutions/components/InstitutionsView"
import { consoleSearchHref } from "@/modules/institutions/components/PlatformShell"
import type { EstateInstitution } from "@/modules/platform-observability/types"

/** A rollup row with only the fields the filter reads set on purpose. */
function row(
  id: number,
  name: string,
  slug: string,
  issues = 0
): EstateInstitution {
  return {
    id,
    name,
    slug,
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
    storage: { usedBytes: 0, quotaBytes: null },
  }
}

const ESTATE = [
  row(1, "University of Lagos", "unilag"),
  row(2, "Yaba College of Technology", "yabatech", 2),
  row(3, "University of Nigeria, Nsukka", "unn"),
  row(4, "Lagos State University", "lasu", 1),
]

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
})
