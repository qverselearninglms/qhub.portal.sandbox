import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { noticeWhen } from "@/modules/learn/data/bell"
import {
  RECENT_ACTIVITY_LIMIT,
  RecentActivity,
  activityDot,
  toActivityRows,
  type ActivityRow,
} from "@/modules/learn/components/RecentActivity"
import type { WireNotification } from "@/services/notificationsApi"

/**
 * Bundle 67 ruling 43 (README:1567-1568): "Recent activity = the student's
 * in-app notifications, newest 5, no new feed."
 *
 * Both halves are asserted here. "Newest 5" is the mapper's job and is tested
 * against a list longer than five and handed over in the wrong order. "No new
 * feed" is not visible in a rendered string at all, so it is tested against
 * the shipped source: the card reaches for no client, and the page feeds it
 * the bell's existing query rather than a second one.
 *
 * Rendered to a string on the server; the suite is node-only and holds no JSX.
 */

const read = (file: string) =>
  readFileSync(path.join(process.cwd(), file), "utf8")

const SOURCE = read("src/modules/learn/components/RecentActivity.tsx")
const PAGE = read("src/app/(learn)/learn/page.tsx")

function notice(over: Partial<WireNotification> & { id: number }) {
  return {
    subject: `Notice ${over.id}`,
    body: "",
    topic: null,
    channel: "IN_APP",
    status: "READ",
    sentAt: null,
    readAt: null,
    createdAt: null,
    ...over,
  } satisfies WireNotification
}

function markup(state: {
  rows?: ActivityRow[]
  loading?: boolean
  failed?: boolean
}): string {
  return renderToStaticMarkup(
    createElement(RecentActivity, {
      rows: state.rows ?? [],
      ...(state.loading === undefined ? {} : { loading: state.loading }),
      ...(state.failed === undefined ? {} : { failed: state.failed }),
      onRetry: vi.fn(),
    })
  )
}

/** An activity row is the only thing on this card padded 8px by 0. */
function rows(rendered: string): number {
  return rendered.split("padding:8px 0").length - 1
}

/** A skeleton row is the only thing in the product padded 14px by 4px. */
function skeletonRows(rendered: string): number {
  return rendered.split("padding:14px 4px").length - 1
}

const ERROR = "We couldn&#x27;t load this just now"

describe("Recent activity · newest five (ruling 43)", () => {
  it("renders five rows out of eight notifications", () => {
    const eight = Array.from({ length: 8 }, (_, i) => notice({ id: i + 1 }))

    const rendered = markup({ rows: toActivityRows(eight) })

    expect(RECENT_ACTIVITY_LIMIT).toBe(5)
    expect(rows(rendered)).toBe(5)
  })

  it("keeps the newest five, newest first, whatever order they arrive in", () => {
    const shuffled = [3, 8, 1, 6, 4, 7, 2, 5].map((id) => notice({ id }))

    const rendered = markup({ rows: toActivityRows(shuffled) })
    const at = (id: number) => rendered.indexOf(`Notice ${id}`)

    // The five newest, in descending order down the card.
    expect(at(8)).toBeGreaterThan(-1)
    expect(at(7)).toBeGreaterThan(at(8))
    expect(at(6)).toBeGreaterThan(at(7))
    expect(at(5)).toBeGreaterThan(at(6))
    expect(at(4)).toBeGreaterThan(at(5))
    // The three oldest are not on the card at all.
    expect(at(3)).toBe(-1)
    expect(at(2)).toBe(-1)
    expect(at(1)).toBe(-1)
  })

  it("renders every notification it has when there are fewer than five", () => {
    const three = [notice({ id: 11 }), notice({ id: 12 }), notice({ id: 13 })]

    expect(rows(markup({ rows: toActivityRows(three) }))).toBe(3)
  })
})

describe("Recent activity · the drawn copy (SA:375-387)", () => {
  it("renders the card's two strings", () => {
    const rendered = markup({ rows: toActivityRows([notice({ id: 1 })]) })

    expect(rendered).toContain("Recent activity")
    expect(rendered).toContain("Across your courses")
  })

  it("keeps the heading and the sub-line while the list is loading", () => {
    const rendered = markup({ rows: [], loading: true })

    expect(rendered).toContain("Recent activity")
    expect(rendered).toContain("Across your courses")
  })
})

describe("Recent activity · the rows are the notifications' own words", () => {
  it("renders each subject verbatim, whole, and adds nothing to it", () => {
    const subject =
      "New lesson — Week 6: Trees, worked examples (video · audio · notes)"

    const rendered = markup({
      rows: toActivityRows([notice({ id: 1, subject })]),
    })

    expect(rendered).toContain(subject)
  })

  it("does not fall back to the body, or to any authored sentence", () => {
    const rendered = markup({
      rows: toActivityRows([
        notice({ id: 1, subject: "Recording available", body: "A body." }),
      ]),
    })

    expect(rendered).toContain("Recording available")
    expect(rendered).not.toContain("A body.")
  })

  it("takes the time from the notification through the bell's own mapper", () => {
    const createdAt = "2026-08-28T09:15:00.000Z"

    const rendered = markup({
      rows: toActivityRows([notice({ id: 1, createdAt })]),
    })

    expect(rendered).toContain(noticeWhen(createdAt))
  })
})

describe("Recent activity · the drawn dot tones (SA:1539-1542)", () => {
  it("marks an unread notification with the surface's unread tone", () => {
    expect(activityDot(notice({ id: 1, status: "SENT" }))).toBe(
      "var(--series2)"
    )
    expect(activityDot(notice({ id: 2, status: "PENDING" }))).toBe(
      "var(--series2)"
    )
    // FAILED is unread too — nobody has dealt with it (bell.ts).
    expect(activityDot(notice({ id: 3, status: "FAILED" }))).toBe(
      "var(--series2)"
    )
  })

  it("marks a read announcement with the accent tone", () => {
    expect(
      activityDot(notice({ id: 1, status: "READ", topic: "ANNOUNCEMENT" }))
    ).toBe("var(--accent)")
  })

  it("leaves everything else on the quiet tone", () => {
    expect(activityDot(notice({ id: 1, status: "READ", topic: null }))).toBe(
      "var(--txt4)"
    )
    expect(
      activityDot(notice({ id: 2, status: "READ", topic: "MARKING" }))
    ).toBe("var(--txt4)")
  })

  it("draws the tone it was given on the row's 7px dot", () => {
    const rendered = markup({
      rows: toActivityRows([
        notice({ id: 1, status: "SENT" }),
        notice({ id: 2, status: "READ", topic: "ANNOUNCEMENT" }),
      ]),
    })

    expect(rendered).toContain("background:var(--series2)")
    expect(rendered).toContain("background:var(--accent)")
    expect(rendered).toContain("flex:0 0 7px")
  })
})

describe("Recent activity · nothing to show (Q100)", () => {
  it("still draws the card, its heading and its sub-line, with no rows", () => {
    const rendered = markup({ rows: [] })

    // The card itself is there — not a hole, and not a bare heading.
    expect(rendered).toContain("background:var(--card)")
    expect(rendered).toContain("Recent activity")
    expect(rendered).toContain("Across your courses")
    expect(rows(rendered)).toBe(0)
    expect(skeletonRows(rendered)).toBe(0)
    expect(rendered).not.toContain(ERROR)
  })

  it("draws skeleton rows while the list is still being fetched", () => {
    const rendered = markup({ rows: [], loading: true })

    expect(skeletonRows(rendered)).toBe(3)
    expect(rendered).not.toContain(ERROR)
  })

  it("replaces the body with the sentence and a retry when it failed", () => {
    const rendered = markup({ rows: [], failed: true })

    expect(rendered).toContain(ERROR)
    expect(rendered).toContain("try again")
    expect(skeletonRows(rendered)).toBe(0)
    // The body only — the heading and the sub-line above it stay.
    expect(rendered).toContain("Recent activity")
    expect(rendered).toContain("Across your courses")
  })

  it("shows the error rather than rows held from a stale fetch", () => {
    const rendered = markup({
      rows: toActivityRows([notice({ id: 1, subject: "Notice 1" })]),
      failed: true,
    })

    expect(rendered).toContain(ERROR)
    expect(rendered).not.toContain("Notice 1")
    expect(rows(rendered)).toBe(0)
  })

  it("does not render rows it has not received yet", () => {
    const rendered = markup({
      rows: toActivityRows([notice({ id: 1, subject: "Notice 1" })]),
      loading: true,
    })

    expect(rendered).not.toContain("Notice 1")
  })
})

/**
 * The file's runtime code: comments and type-only imports taken out.
 *
 * The comments NAME the query the card is fed from, which is the point of
 * them, and the wire type is imported from the same module as the client —
 * `import type` is erased at build time and calls nothing. A scan that read
 * either would report the card as making the request it is proving it does
 * not make.
 */
function codeOf(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "")
    .replace(/import type [\s\S]*?from\s+"[^"]*"/g, "")
}

describe("Recent activity · no new feed (ruling 43, second clause)", () => {
  it("makes no request of its own", () => {
    const code = codeOf(SOURCE)

    for (const forbidden of [
      "fetch(",
      "apiClient",
      "useQuery",
      "queryOptions",
      "notificationsApi",
      "axios",
    ]) {
      expect(code).not.toContain(forbidden)
    }
  })

  it("is fed from the query the bell already reads", () => {
    expect(PAGE).toContain(
      "const recentActivity = toActivityRows(notificationsQuery.data?.data ?? [])"
    )
    expect(PAGE).toContain("rows={recentActivity}")
  })

  it("adds no second notifications query to the page", () => {
    expect(PAGE.split("notificationsQueryOptions").length - 1).toBe(2)
  })
})
