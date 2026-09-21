import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  Discussions,
  type Discussion,
} from "@/modules/learn/components/Discussions"

/**
 * Q100 on the discussions screen, plus the thread a reader arrived naming.
 *
 * A card with no rows in it says this student's courses have no discussions.
 * While the threads are still arriving, and when the request failed, that is
 * not true — so the skeleton and the sentence stand in for the rows instead.
 *
 * Rendered to a string on the server; the suite is node-only and holds no JSX.
 */

const THREADS: Discussion[] = [
  {
    id: "d1",
    title: "Quicksort vs mergesort in practice",
    meta: "Graded · 10 pts · closes Fri",
    badge: "GRADED",
    tone: "accent",
    prompt: "Which would you reach for, and why?",
    posts: [],
  },
  {
    id: "d2",
    title: "Week 6 reading questions",
    meta: "Open · 12 posts",
    badge: "OPEN",
    tone: "muted",
    prompt: "Anything from the worked examples you want opened up?",
    posts: [],
  },
]

function markup(state: {
  threads?: Discussion[]
  loading?: boolean
  failed?: boolean
  openThreadId?: string | null
}): string {
  return renderToStaticMarkup(
    createElement(Discussions, {
      threads: state.threads ?? [],
      onPost: vi.fn(),
      posting: null,
      ...(state.openThreadId === undefined
        ? {}
        : { openThreadId: state.openThreadId }),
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

describe("Discussions table states (Q100)", () => {
  it("draws exactly three skeleton rows while the threads are loading", () => {
    const rendered = markup({ threads: [], loading: true })

    expect(skeletonRows(rendered)).toBe(3)
    expect(rendered).not.toContain(ERROR)
  })

  it("does not render threads it has not received yet", () => {
    const rendered = markup({ threads: THREADS, loading: true })

    expect(rendered).not.toContain("Quicksort vs mergesort in practice")
  })

  it("replaces the body with the sentence and a retry when it failed", () => {
    const rendered = markup({ threads: [], failed: true })

    expect(rendered).toContain(ERROR)
    expect(rendered).toContain("try again")
    expect(skeletonRows(rendered)).toBe(0)
  })

  it("shows the error rather than the threads from a stale fetch", () => {
    const rendered = markup({ threads: THREADS, failed: true })

    expect(rendered).toContain(ERROR)
    expect(rendered).not.toContain("Quicksort vs mergesort in practice")
  })

  it("loading wins over failed, so neither state is drawn twice", () => {
    const rendered = markup({ threads: [], loading: true, failed: true })

    expect(skeletonRows(rendered)).toBe(3)
    expect(rendered).not.toContain(ERROR)
  })

  it("shows neither state once the fetch succeeded with nothing in it", () => {
    const rendered = markup({ threads: [] })

    expect(skeletonRows(rendered)).toBe(0)
    expect(rendered).not.toContain(ERROR)
  })

  it("draws the threads once they have arrived", () => {
    const rendered = markup({ threads: THREADS })

    expect(rendered).toContain("Quicksort vs mergesort in practice")
    expect(rendered).toContain("Week 6 reading questions")
    expect(skeletonRows(rendered)).toBe(0)
    expect(rendered).not.toContain(ERROR)
  })
})

describe("the thread a reader arrived naming (SA:1546)", () => {
  it("opens the named thread rather than the first one", () => {
    const rendered = markup({ threads: THREADS, openThreadId: "d2" })

    expect(rendered).toContain(
      "Anything from the worked examples you want opened up?"
    )
    expect(rendered).not.toContain("Which would you reach for, and why?")
  })

  it("opens the first thread when no thread was named", () => {
    const rendered = markup({ threads: THREADS })

    expect(rendered).toContain("Which would you reach for, and why?")
  })

  it("opens nothing while the threads are still loading", () => {
    const rendered = markup({
      threads: THREADS,
      openThreadId: "d2",
      loading: true,
    })

    expect(rendered).not.toContain(
      "Anything from the worked examples you want opened up?"
    )
    expect(skeletonRows(rendered)).toBe(3)
  })
})
