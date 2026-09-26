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
import { Messages } from "@/modules/portal/components/Messages"
import type { MessageThread } from "@/modules/portal/seed"

/**
 * The reply the warning promises to keep, kept — and handed back.
 *
 * The portal's session engine writes down "open drafts" at the instant a
 * session ends (bundle 46 §"Bundle 72"), and the expired banner then promises
 * "with any open draft restored." Neither half is provable by reading this
 * component's source: a card can name the right key and still register nothing,
 * or register it and never read the kept one back. So it mounts here for real.
 *
 * Scoped to the thread, which is the one departure from the canvas's flat
 * `msgDraft` (IP:1975) and the reason for these two tests: the canvas has one
 * open thread, production has a list of them, and a reply restored into the
 * wrong student's conversation is worse than one not restored at all.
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

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

beforeEach(() => {
  actEnv.IS_REACT_ACT_ENVIRONMENT = true
  resetSessionDrafts("portal")
  resetKeptSessionDrafts("portal")
})

/**
 * Types through the DOM's own value setter, not the element's.
 *
 * React patches `value` on a mounted input to track what it last rendered, so a
 * plain `el.value = x` moves that tracker too and the change looks, to React,
 * like nothing at all. Going through the prototype setter leaves the tracker
 * stale, which is what a real keystroke does.
 */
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

const THREADS: MessageThread[] = [
  {
    id: "t-4",
    student: "A. Bello",
    matric: "UL/CS/21/0412",
    course: "CSC 201",
    when: "2h ago",
    unread: false,
    msgs: [{ who: "them", when: "2h ago", text: "Is the resit confirmed?" }],
  },
  {
    id: "t-9",
    student: "N. Okoro",
    matric: "UL/CS/21/0918",
    course: "CSC 305",
    when: "Yesterday",
    unread: false,
    msgs: [{ who: "them", when: "Yesterday", text: "Thank you." }],
  },
]

const card = (threads: MessageThread[] = THREADS) => (
  <Messages
    threads={threads}
    onReply={vi.fn()}
    onOpen={vi.fn()}
    sending={null}
  />
)

const replyBox = () =>
  host.querySelector<HTMLInputElement>(
    'input[placeholder="Reply — lands in their student app"]'
  )

describe("a reply the session engine can keep", () => {
  it("registers nothing while no thread is open", async () => {
    await render(card())

    expect(replyBox()).toBeNull()
    expect(readSessionDrafts("portal")).toEqual({})
  })

  it("names what is typed, under the drawn key and its thread", async () => {
    await render(card())

    const row = host.querySelectorAll('[role="button"][aria-expanded]')[0]!
    await act(async () => {
      row.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })

    await typeInto(replyBox()!, "Your resit is on the")

    expect(readSessionDrafts("portal")).toEqual({
      "msgDraft:t-4": "Your resit is on the",
    })
  })
})

describe("a reply an ended session kept", () => {
  it("comes back in the box, on the thread it was written to", async () => {
    seedSessionDrafts("portal", { "msgDraft:t-9": "The mark was released on" })

    await render(card())

    // Opened on the right conversation, with the sentence in it — not painted
    // empty first and filled by an effect afterwards.
    expect(replyBox()?.value).toBe("The mark was released on")
    expect(
      host.querySelectorAll('[role="button"][aria-expanded="true"]')
    ).toHaveLength(1)
    expect(
      host.querySelectorAll('[role="button"][aria-expanded="true"]')[0]
        ?.textContent
    ).toContain("N. Okoro")
  })

  it("is spent once restored, so the next mount offers an empty box", async () => {
    seedSessionDrafts("portal", { "msgDraft:t-9": "The mark was released on" })

    await render(card())
    expect(replyBox()?.value).toBe("The mark was released on")

    await act(async () => root.unmount())
    host.remove()

    await render(card())
    expect(replyBox()).toBeNull()
  })
})
