import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  Messages,
  type MessageThread,
} from "@/modules/learn/components/Messages"

/**
 * Q100 on the conversation list, which is this screen's body.
 *
 * Nothing is drawn for a student with no conversations, so a list with no
 * rows in it is read as "nobody has written to you" — which a request still
 * in flight, or one that failed, has no standing to say.
 *
 * Rendered to a string on the server; the suite is node-only and holds no JSX.
 */

const THREADS: MessageThread[] = [
  {
    id: "t1",
    name: "Dr Folake Adeyemi",
    course: "CSC 201",
    when: "2h ago",
    unread: true,
    messages: [
      {
        who: "Dr Folake Adeyemi",
        mine: false,
        when: "2h ago",
        text: "Your submission came through — I will mark it this week.",
      },
    ],
  },
  {
    id: "t2",
    name: "Dr Uche Okafor",
    course: "BIO 102",
    when: "Yesterday",
    unread: false,
    messages: [],
  },
]

function markup(state: {
  threads?: MessageThread[]
  loading?: boolean
  failed?: boolean
}): string {
  return renderToStaticMarkup(
    createElement(Messages, {
      threads: state.threads ?? [],
      recipients: [],
      onSend: vi.fn(),
      onOpen: vi.fn(),
      sending: false,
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

describe("Messages table states (Q100)", () => {
  it("draws exactly three skeleton rows while the inbox is loading", () => {
    const rendered = markup({ threads: [], loading: true })

    expect(skeletonRows(rendered)).toBe(3)
    expect(rendered).not.toContain(ERROR)
  })

  it("keeps the header and the composer's own control while loading", () => {
    const rendered = markup({ threads: [], loading: true })

    expect(rendered).toContain("New message")
  })

  it("does not render conversations it has not received yet", () => {
    const rendered = markup({ threads: THREADS, loading: true })

    expect(rendered).not.toContain("Dr Folake Adeyemi")
  })

  it("replaces the list with the sentence and a retry when it failed", () => {
    const rendered = markup({ threads: [], failed: true })

    expect(rendered).toContain(ERROR)
    expect(rendered).toContain("try again")
    expect(skeletonRows(rendered)).toBe(0)
  })

  it("shows the error rather than conversations from a stale fetch", () => {
    const rendered = markup({ threads: THREADS, failed: true })

    expect(rendered).toContain(ERROR)
    expect(rendered).not.toContain("Dr Folake Adeyemi")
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

  it("draws the conversations once they have arrived", () => {
    const rendered = markup({ threads: THREADS })

    expect(rendered).toContain("Dr Folake Adeyemi")
    expect(rendered).toContain("Dr Uche Okafor")
    expect(skeletonRows(rendered)).toBe(0)
    expect(rendered).not.toContain(ERROR)
  })
})
