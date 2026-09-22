import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  Discussions,
  repliesLabel,
  replyPlaceholder,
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
    course: "CSC 201",
    meta: "Graded · 10 pts · closes Fri",
    badge: "GRADED",
    tone: "accent",
    prompt: "Which would you reach for, and why?",
    posts: [],
    score: null,
    graded: true,
  },
  {
    id: "d2",
    title: "Week 6 reading questions",
    course: "CSC 201",
    meta: "Open · 12 posts",
    badge: "OPEN",
    tone: "muted",
    prompt: "Anything from the worked examples you want opened up?",
    posts: [],
    score: null,
    graded: false,
  },
]

/** One thread, opened, with one post and the replies under it. */
const ANSWERED: Discussion[] = [
  {
    id: "d1",
    title: "Quicksort vs mergesort in practice",
    course: "CSC 201",
    meta: "Graded · 10 pts · closes Fri",
    badge: "YOU POSTED",
    tone: "accent",
    prompt: "Which would you reach for, and why?",
    score: "8/10",
    graded: true,
    posts: [
      {
        id: "p1",
        name: "You",
        initials: "AO",
        when: "2h ago · 2 replies",
        text: "Quicksort wins on cache locality.",
        isYou: true,
        replies: [
          {
            name: "Chioma Obi",
            when: "1h ago",
            text: "The locality point cuts both ways.",
          },
          {
            name: "Prof. C. Okonkwo",
            when: "40m ago",
            text: "Bring the stability argument to Friday's class.",
          },
        ],
      },
      {
        id: "p2",
        name: "Ibrahim Lawal",
        initials: "IL",
        when: "5h ago",
        text: "Nobody ships textbook quicksort.",
        replies: [],
      },
    ],
  },
]

function markup(state: {
  threads?: Discussion[]
  loading?: boolean
  failed?: boolean
  openThreadId?: string | null
  /** Off by default, as the unwired caller leaves it. */
  canReply?: boolean
}): string {
  return renderToStaticMarkup(
    createElement(Discussions, {
      threads: state.threads ?? [],
      onPost: vi.fn(),
      ...(state.canReply === true ? { onReply: vi.fn() } : {}),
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

describe("the released mark on the thread row (SA:560-562)", () => {
  it("draws YOUR MARK with the score once the lecturer released it", () => {
    expect(markup({ threads: ANSWERED })).toContain("YOUR MARK · 8/10")
  })

  it("draws nothing there while the marks are held back", () => {
    // A thread nobody released is not a thread you scored nothing on.
    expect(markup({ threads: THREADS })).not.toContain("YOUR MARK")
  })

  it("puts the chip before the badge, as the row is drawn", () => {
    const rendered = markup({ threads: ANSWERED })

    expect(rendered.indexOf("YOUR MARK")).toBeLessThan(
      rendered.indexOf("YOU POSTED")
    )
  })
})

describe("the course code on the row (README 781-782)", () => {
  it("names the course, since the list spans every one you are on", () => {
    const rendered = markup({ threads: ANSWERED })

    expect(rendered).toContain("CSC 201")
    expect(rendered.indexOf("CSC 201")).toBeLessThan(
      rendered.indexOf("Quicksort vs mergesort in practice")
    )
  })

  it("draws no prefix at all where the thread's course is unknown", () => {
    // An empty prefix is a gap in the row, not a course with no name.
    const nameless = ANSWERED.map((d) => ({ ...d, course: "" }))
    const rendered = markup({ threads: nameless })

    expect(rendered).not.toContain("CSC 201")
    expect(rendered).toContain("Quicksort vs mergesort in practice")
  })
})

describe("the replies expander (D21)", () => {
  it("counts the replies under a post rather than opening with them", () => {
    const rendered = markup({ threads: ANSWERED })

    expect(rendered).toContain("2 replies")
    expect(rendered).not.toContain("The locality point cuts both ways.")
  })

  it("offers nothing to expand on a post nobody answered", () => {
    // "0 replies" is a control that does nothing.
    expect(markup({ threads: ANSWERED })).not.toContain("0 replies")
  })

  it("agrees with itself on one reply", () => {
    expect(repliesLabel(1, false)).toBe("1 reply")
    expect(repliesLabel(3, false)).toBe("3 replies")
  })

  it("says how to put them away once they are open", () => {
    expect(repliesLabel(3, true)).toBe("Hide replies")
  })
})

describe("the per-post Reply control (D21)", () => {
  it("is offered on an open thread", () => {
    expect(markup({ threads: ANSWERED, canReply: true })).toContain(">Reply<")
  })

  it("is withheld on a closed thread, which the API refuses anyway", () => {
    const closed = ANSWERED.map((d) => ({ ...d, closed: true }))

    expect(markup({ threads: closed, canReply: true })).not.toContain(">Reply<")
  })

  it("is withheld while no caller can send the reply's parent with it", () => {
    // A Reply whose answer lands as a fresh top-level post is worse than no
    // Reply at all.
    expect(markup({ threads: ANSWERED })).not.toContain(">Reply<")
  })
})

describe("what the reply box asks for (README 1218-1219)", () => {
  it("says replies count as taking part on a graded thread", () => {
    expect(replyPlaceholder(true)).toBe(
      "Reply — one level deep; replies count as taking part"
    )
  })

  it("claims nothing of the sort on an ungraded one", () => {
    // The canvas draws the clause unconditionally (SA:592); the README is
    // later and narrower.
    expect(replyPlaceholder(false)).toBe("Reply — one level deep")
    expect(replyPlaceholder(false)).not.toContain("taking part")
  })
})
