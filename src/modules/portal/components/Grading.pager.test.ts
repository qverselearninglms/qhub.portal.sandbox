import { createElement, isValidElement, type ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  GRADEBOOK_PAGE_SIZE,
  Grading,
  gradebookPageLabel,
  gradebookPages,
  hiddenDrafts,
} from "@/modules/portal/components/Grading"
import type { GradebookRow } from "@/modules/portal/seed"
import type { WireCourseAggregate } from "@/services/gradebookApi"

/**
 * The roster pages, and every number printed under it is the server's
 * (portal-student-24-42:G03).
 *
 * README 508-511 rules the gradebook "search + pagination + surname sort" and
 * bundle 47 makes it a standing convention that a filter a screen applies is
 * applied by the SERVER before its limit. The screen fetched one page of a
 * hundred and narrowed it by course in the browser, so past a hundred
 * enrolments a course chip drew "No rows for this course yet." over a roster
 * that was merely on the next page, and the count line described the fetch
 * rather than the roster.
 *
 * The suite is node-only: the pager's buttons are found in the element tree
 * the component returns and their own onClick is called, which is the handler
 * the browser calls.
 */

function row(over: Partial<GradebookRow> = {}): GradebookRow {
  return {
    enrollmentId: 1,
    gradeId: null,
    studentId: 11,
    courseId: 21,
    semesterId: 31,
    name: "Ada Obi",
    matric: "UNILAG/2023/00001",
    course: "CSC 201",
    caScore: null,
    examScore: null,
    ca: "—",
    exam: "—",
    total: "—",
    grade: "—",
    tone: "none",
    status: "NOT_ENTERED",
    remarks: null,
    enrollmentStatus: "ENROLLED",
    caCap: 30,
    examCap: 70,
    editable: true,
    ...over,
  }
}

const course = (
  over: Partial<WireCourseAggregate> = {}
): WireCourseAggregate => ({
  courseId: 21,
  courseCode: "CSC 201",
  rowCount: 40,
  enrolledCount: 40,
  draftCount: 0,
  departedDraftCount: 0,
  schemeId: 2,
  mixedSchemes: false,
  ...over,
})

type Props = {
  rows?: GradebookRow[]
  total?: number
  page?: number
  onPage?: (page: number) => void
  courses?: WireCourseAggregate[]
  course?: string
  search?: string
}

function props(p: Props) {
  const rows = p.rows ?? [row()]

  return {
    rows,
    total: p.total ?? rows.length,
    page: p.page ?? 1,
    onPage: p.onPage ?? (() => {}),
    courses: p.courses ?? [course()],
    caps: [],
    terms: [],
    termLabel: "2025/2026 · First semester",
    termReadOnly: false,
    search: p.search ?? "",
    onSearch: () => {},
    course: p.course ?? "All",
    onCourse: () => {},
    onTerm: () => {},
    onMark: () => {},
    onSubmitCourse: () => {},
  }
}

const markup = (p: Props) =>
  renderToStaticMarkup(createElement(Grading, props(p)))

/**
 * Every live control in the tree, by the label it carries.
 *
 * Two shapes: a plain button, whose label is its only child, and the pager's
 * own PageButton, which takes its label and its enabled state as props. A
 * control that is off is not collected, because a pager step past either end
 * is one that does nothing.
 */
function buttons(
  node: ReactNode,
  out: Map<string, () => void> = new Map()
): Map<string, () => void> {
  if (Array.isArray(node)) {
    for (const child of node) buttons(child, out)

    return out
  }

  if (!isValidElement(node)) return out

  const p = node.props as {
    children?: ReactNode
    onClick?: () => void
    disabled?: boolean
    enabled?: boolean
    label?: string
  }

  const label = typeof p.children === "string" ? p.children : p.label

  if (
    typeof label === "string" &&
    p.onClick !== undefined &&
    p.disabled !== true &&
    p.enabled !== false
  ) {
    out.set(label, p.onClick)
  }

  return buttons(p.children ?? null, out)
}

/** The tree Grading returns, with its hooks run under a real render. */
function tree(p: Props): ReactNode {
  let held: ReactNode = null

  function Probe() {
    held = Grading(props(p))

    return null
  }

  renderToStaticMarkup(createElement(Probe))

  return held
}

describe("what the pager asks for", () => {
  it("asks the server for page 2, rather than sweeping the rows in hand", () => {
    const onPage = vi.fn()
    const next = buttons(
      tree({ rows: [row()], total: 312, page: 1, onPage })
    ).get("Next")

    expect(next).toBeDefined()
    next?.()

    expect(onPage).toHaveBeenCalledWith(2)
  })

  it("walks back from the page it is on", () => {
    const onPage = vi.fn()
    const prev = buttons(
      tree({ rows: [row()], total: 312, page: 5, onPage })
    ).get("Prev")

    prev?.()

    expect(onPage).toHaveBeenCalledWith(5 - 1)
  })

  it("offers no step past either end", () => {
    // A roster of five is one page at ten: neither control is live.
    const only = buttons(tree({ rows: [row()], total: 5, page: 1 }))

    expect(only.has("Prev")).toBe(false)
    expect(only.has("Next")).toBe(false)

    const first = buttons(tree({ rows: [row()], total: 25, page: 1 }))
    const last = buttons(tree({ rows: [row()], total: 25, page: 3 }))

    expect(first.has("Prev")).toBe(false)
    expect(first.has("Next")).toBe(true)
    expect(last.has("Prev")).toBe(true)
    expect(last.has("Next")).toBe(false)
  })
})

describe("what the footer says", () => {
  it("counts the roster the server holds, not the rows on the page", () => {
    const html = markup({
      rows: Array.from({ length: GRADEBOOK_PAGE_SIZE }, (_, i) =>
        row({ enrollmentId: i + 1 })
      ),
      total: 312,
      page: 2,
    })

    expect(html).toContain("312 rows · sorted by surname")
    expect(html).not.toContain("10 rows · sorted by surname")
    expect(html).toContain("Page 2 of 32")
  })

  it("clamps a page number the filter has left behind", () => {
    // Prev walking back through empty pages is the fault this closes: the
    // label never claims a page the roster does not have.
    expect(gradebookPageLabel(5, 3)).toBe("Page 1 of 1")
    expect(gradebookPages(0)).toBe(1)
    expect(gradebookPageLabel(1, 0)).toBe("Page 1 of 1")
  })

  it("stands under a page the roster has shrunk past, so Prev is reachable", () => {
    // Nothing left on page 3 of a roster that is now one page: without a
    // footer there is no control on the screen to come back with.
    const html = markup({ rows: [], total: 4, page: 3 })

    expect(html).toContain("Prev")
    expect(html).toContain("4 rows · sorted by surname")
    expect(buttons(tree({ rows: [], total: 4, page: 3 })).has("Prev")).toBe(
      true
    )

    // And the table does not contradict the footer it stands over: the
    // roster holds four rows, so neither emptiness sentence is true here.
    expect(html).not.toContain("You hold no course offerings this term.")
    expect(html).not.toContain("No rows for this course yet.")
  })

  it("still names a genuinely empty roster, by the server's count", () => {
    // The other half of the same gate: total 0 is the roster actually being
    // empty, and each chip keeps its own wording.
    expect(markup({ rows: [], total: 0 })).toContain(
      "You hold no course offerings this term."
    )
    expect(markup({ rows: [], total: 0, course: "CSC 201" })).toContain(
      "No rows for this course yet."
    )
  })

  it("is not drawn while the fetch is still out", () => {
    const loading = renderToStaticMarkup(
      createElement(Grading, {
        ...props({ rows: [], total: 0 }),
        loading: true,
      })
    )

    expect(loading).not.toContain("Prev")
    expect(loading).not.toContain("sorted by surname")
  })

  it("sizes its pages at ten, the only page size the product draws", () => {
    expect(GRADEBOOK_PAGE_SIZE).toBe(10)
    expect(gradebookPages(GRADEBOOK_PAGE_SIZE)).toBe(1)
    expect(gradebookPages(GRADEBOOK_PAGE_SIZE + 1)).toBe(2)
  })
})

describe("what the submit confirm may name", () => {
  const args = {
    search: "obi",
    rows: 2,
    total: 2,
    drafts: 9,
    shown: 2,
  }

  it("names what the search is hiding while the page holds the whole of it", () => {
    // Nine drafts on the course, two of them matching the search and both in
    // hand: seven are hidden, exactly, and the subtraction is the canvas's.
    expect(hiddenDrafts(args)).toBe(7)
  })

  it("quotes no hidden count once the filtered set runs past one page", () => {
    // Seven drafts of a course of nine on page one of three: the difference
    // would count the pages as well as the search.
    expect(hiddenDrafts({ ...args, rows: 10, total: 30, shown: 7 })).toBe(0)
  })

  it("names nothing at all without a search, which hides nothing", () => {
    expect(hiddenDrafts({ ...args, search: "" })).toBe(0)
    expect(hiddenDrafts({ ...args, search: "   " })).toBe(0)
  })

  it("never reads a negative as a count", () => {
    expect(hiddenDrafts({ ...args, drafts: 1, shown: 4 })).toBe(0)
  })
})
