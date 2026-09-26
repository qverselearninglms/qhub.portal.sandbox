// @vitest-environment happy-dom
import { act, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  readSessionDrafts,
  resetKeptSessionDrafts,
  resetSessionDrafts,
  seedSessionDrafts,
} from "@/lib/session/drafts"
import {
  Discussions,
  replyPlaceholder,
  type Discussion,
} from "@/modules/learn/components/Discussions"

/**
 * The two things a student can be half-way through on this screen, kept: a post
 * to a thread (`discDraft`, SA:1742) and a reply to a post inside it
 * (`replyDraft`, SA:1743).
 *
 * The canvas keeps both with one regex over its component state; production has
 * to name them, and each is scoped to what it was written against — the thread
 * for a post, the post for a reply. A sentence restored under somebody else's
 * question is worse than one not restored at all, and the reply's key carries
 * both halves (`thread|post`) so the right thread is what opens.
 */

const actEnv = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }

let host: HTMLElement
let root: ReturnType<typeof createRoot>

const render = async (element: ReactElement) => {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => {
    root.render(element)
  })
}

beforeEach(() => {
  actEnv.IS_REACT_ACT_ENVIRONMENT = true
  resetSessionDrafts("student")
  resetKeptSessionDrafts("student")
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

const typeInto = async (el: HTMLInputElement, value: string) => {
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value"
  )!.set!

  await act(async () => {
    setter.call(el, value)
    el.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

const thread = (id: string, title: string): Discussion => ({
  id,
  title,
  course: "CSC 201",
  meta: "Graded · 10 pts · closes Fri",
  badge: "GRADED",
  tone: "accent",
  prompt: "Why does an AVL tree rebalance on insert?",
  posts: [
    {
      id: "p1",
      name: "Dr. F. Adeyemi",
      initials: "FA",
      when: "2h ago · 1 reply",
      text: "Start from the height invariant.",
      replies: [{ name: "N. Okoro", when: "1h ago", text: "Got it." }],
    },
    {
      id: "p2",
      name: "N. Okoro",
      initials: "NO",
      when: "1h ago",
      text: "Is a single rotation ever enough?",
      replies: [],
    },
  ],
  closed: false,
  score: null,
  graded: true,
})

const THREADS = [thread("d1", "Week 6 — trees"), thread("d2", "Week 7 — heaps")]

const card = () => (
  <Discussions
    threads={THREADS}
    onPost={vi.fn()}
    onReply={vi.fn()}
    posting={null}
  />
)

const postBox = () =>
  host.querySelector<HTMLInputElement>(
    'input[placeholder="Add to the discussion — posts carry your name"]'
  )

const replyBox = () =>
  host.querySelector<HTMLInputElement>(
    `input[placeholder="${replyPlaceholder(true)}"]`
  )

const openThread = async (title: string) => {
  const row = Array.from(host.querySelectorAll("button")).find((b) =>
    b.textContent?.includes(title)
  )!

  await act(async () => {
    row.dispatchEvent(new MouseEvent("click", { bubbles: true }))
  })
}

describe("a post the session engine can keep", () => {
  it("names what is typed, against the thread it is being written to", async () => {
    // The first thread opens on arrival, as the canvas has it.
    await render(card())

    await typeInto(postBox()!, "An AVL rotation keeps")

    expect(readSessionDrafts("student")).toEqual({
      "discDraft:d1": "An AVL rotation keeps",
    })
  })

  it("follows the reader to another thread without taking the words along", async () => {
    await render(card())
    await typeInto(postBox()!, "An AVL rotation keeps")
    await openThread("Week 7 — heaps")

    // The second thread's box is its own and empty, and the first thread's
    // words are still the first thread's — the card keeps a draft per thread.
    expect(postBox()?.value).toBe("")
    expect(readSessionDrafts("student")).toEqual({})
  })
})

describe("a post an ended session kept", () => {
  it("opens that thread with the sentence in its box", async () => {
    seedSessionDrafts("student", { "discDraft:d2": "A single rotation fails" })

    await render(card())

    expect(postBox()?.value).toBe("A single rotation fails")
    expect(host.textContent).toContain("Week 7 — heaps")
  })

  it("is spent once restored", async () => {
    seedSessionDrafts("student", { "discDraft:d2": "A single rotation fails" })

    await render(card())
    expect(postBox()?.value).toBe("A single rotation fails")

    await act(async () => root.unmount())
    host.remove()

    await render(card())
    // Back to the first thread, with an empty box: a draft restored is spent.
    expect(postBox()?.value).toBe("")
  })
})

describe("a reply an ended session kept", () => {
  it("reopens the reply box on the post it was written under", async () => {
    // The key carries both halves, so the thread is what opens and the reply
    // box is the one belonging to that post.
    seedSessionDrafts("student", {
      "replyDraft:d2|p2": "Only when the balance factor",
    })

    await render(card())

    expect(replyBox()?.value).toBe("Only when the balance factor")
    expect(host.textContent).toContain("Week 7 — heaps")
    expect(readSessionDrafts("student")).toEqual({
      "replyDraft:d2|p2": "Only when the balance factor",
    })
  })

  it("registers a reply under its own post, not the thread's post box", async () => {
    await render(card())

    const reply = Array.from(host.querySelectorAll("button")).find(
      (b) => b.textContent === "Reply"
    )!
    await act(async () => {
      reply.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })

    await typeInto(replyBox()!, "Because the invariant")

    expect(readSessionDrafts("student")).toEqual({
      "replyDraft:d1|p1": "Because the invariant",
    })
  })
})
