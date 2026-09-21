import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  LatestMarks,
  type LatestMark,
} from "@/modules/learn/components/LatestMarks"

/**
 * Q100, on the card that shows what the registry has released.
 *
 * The state this exists to keep out is the one that looks like success: a
 * request still in flight, or one that failed, rendering the card with no
 * rows in it. There is no empty copy here, so a bodyless card reads as "the
 * registry has released nothing for you" — a statement about the student's
 * marks, made by a network error.
 *
 * Rendered to a string on the server; the suite is node-only and holds no JSX.
 */

const MARKS: LatestMark[] = [
  { code: "CSC 201", what: "Data Structures", mark: "65", tone: "top" },
  { code: "BIO 102", what: "Cell Biology", mark: "—", tone: "none" },
]

function markup(state: {
  marks?: LatestMark[]
  loading?: boolean
  failed?: boolean
}): string {
  return renderToStaticMarkup(
    createElement(LatestMarks, {
      marks: state.marks ?? [],
      onAllGrades: vi.fn(),
      ...(state.loading === undefined ? {} : { loading: state.loading }),
      ...(state.failed === undefined ? {} : { failed: state.failed }),
      onRetry: vi.fn(),
    })
  )
}

/** A skeleton row is the only thing in the product padded 14px by 4px. */
function skeletonRows(rendered: string): number {
  return rendered.split("padding:14px 4px").length - 1
}

const ERROR = "We couldn&#x27;t load this just now"

describe("LatestMarks table states (Q100)", () => {
  it("draws exactly three skeleton rows while the marks are loading", () => {
    const rendered = markup({ marks: [], loading: true })

    expect(skeletonRows(rendered)).toBe(3)
    expect(rendered).not.toContain(ERROR)
  })

  it("keeps the heading, the sub-line and the link while loading", () => {
    const rendered = markup({ marks: [], loading: true })

    expect(rendered).toContain("Latest marks")
    expect(rendered).toContain("Released by the registry each semester")
    expect(rendered).toContain("All grades")
  })

  it("does not render rows it has not received yet", () => {
    const rendered = markup({ marks: MARKS, loading: true })

    expect(rendered).not.toContain("Data Structures")
  })

  it("replaces the body with the sentence and a retry when it failed", () => {
    const rendered = markup({ marks: [], failed: true })

    expect(rendered).toContain(ERROR)
    expect(rendered).toContain("try again")
    expect(skeletonRows(rendered)).toBe(0)
    // The body only — the heading above it and the link below it stay.
    expect(rendered).toContain("Latest marks")
    expect(rendered).toContain("All grades")
  })

  it("shows the error rather than the rows it holds from a stale fetch", () => {
    const rendered = markup({ marks: MARKS, failed: true })

    expect(rendered).toContain(ERROR)
    expect(rendered).not.toContain("Data Structures")
  })

  it("loading wins over failed, so neither state is drawn twice", () => {
    const rendered = markup({ marks: [], loading: true, failed: true })

    expect(skeletonRows(rendered)).toBe(3)
    expect(rendered).not.toContain(ERROR)
  })

  it("shows neither state once the fetch succeeded with nothing in it", () => {
    const rendered = markup({ marks: [] })

    expect(skeletonRows(rendered)).toBe(0)
    expect(rendered).not.toContain(ERROR)
    expect(rendered).toContain("Latest marks")
  })

  it("draws the marks once they have arrived", () => {
    const rendered = markup({ marks: MARKS })

    expect(rendered).toContain("Data Structures")
    expect(rendered).toContain("Cell Biology")
    expect(skeletonRows(rendered)).toBe(0)
    expect(rendered).not.toContain(ERROR)
  })
})
