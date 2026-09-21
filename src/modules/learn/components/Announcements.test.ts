import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  Announcements,
  type Announcement,
} from "@/modules/learn/components/Announcements"

/**
 * Q100 on the announcements feed.
 *
 * Two sources fill this one list, so it is still loading while either is and
 * failed if either did — and until then it must not render as a feed with
 * nothing in it. "Nothing has been announced to you" is the one claim an
 * announcements screen cannot afford to make by accident.
 *
 * Rendered to a string on the server; the suite is node-only and holds no JSX.
 */

const ITEMS: Announcement[] = [
  {
    kind: "GENERAL",
    title: "Registration closes Friday",
    when: "21/09/2026",
    from: "Registry · University of Lagos · to 100L",
    body: "Course registration for the first semester closes at 17:00 on Friday.",
  },
  {
    kind: "MAINTENANCE",
    title: "Planned maintenance on Sunday",
    when: "19/09/2026",
    from: "Qverse",
    body: "The portal will be unavailable between 02:00 and 04:00.",
  },
]

function markup(state: {
  items?: Announcement[]
  loading?: boolean
  failed?: boolean
}): string {
  return renderToStaticMarkup(
    createElement(Announcements, {
      items: state.items ?? [],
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

describe("Announcements table states (Q100)", () => {
  it("draws exactly three skeleton rows while the feed is loading", () => {
    const rendered = markup({ items: [], loading: true })

    expect(skeletonRows(rendered)).toBe(3)
    expect(rendered).not.toContain(ERROR)
  })

  it("does not render announcements it has not received yet", () => {
    const rendered = markup({ items: ITEMS, loading: true })

    expect(rendered).not.toContain("Registration closes Friday")
  })

  it("replaces the feed with the sentence and a retry when it failed", () => {
    const rendered = markup({ items: [], failed: true })

    expect(rendered).toContain(ERROR)
    expect(rendered).toContain("try again")
    expect(skeletonRows(rendered)).toBe(0)
  })

  it("shows the error rather than announcements from a stale fetch", () => {
    const rendered = markup({ items: ITEMS, failed: true })

    expect(rendered).toContain(ERROR)
    expect(rendered).not.toContain("Registration closes Friday")
  })

  it("loading wins over failed, so neither state is drawn twice", () => {
    const rendered = markup({ items: [], loading: true, failed: true })

    expect(skeletonRows(rendered)).toBe(3)
    expect(rendered).not.toContain(ERROR)
  })

  it("shows neither state once the fetch succeeded with nothing in it", () => {
    const rendered = markup({ items: [] })

    expect(skeletonRows(rendered)).toBe(0)
    expect(rendered).not.toContain(ERROR)
  })

  it("draws the announcements once they have arrived", () => {
    const rendered = markup({ items: ITEMS })

    expect(rendered).toContain("Registration closes Friday")
    expect(rendered).toContain("Planned maintenance on Sunday")
    expect(skeletonRows(rendered)).toBe(0)
    expect(rendered).not.toContain(ERROR)
  })
})
