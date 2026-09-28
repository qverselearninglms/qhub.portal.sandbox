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
  Messages,
  type MessageThread,
} from "@/modules/learn/components/Messages"

/**
 * The reply a student was half-way through, kept — and handed back.
 *
 * The student app has no idle timeout and no absolute cap (bundle 46 §"Bundle
 * 71"), so the session this survives ended on its 30-day refresh window — the
 * client's own clock reaching it, or the server refusing to rotate — or was
 * revoked. The banner on the way back in still
 * promises "with any open draft restored", and this card owns half of that.
 *
 * Neither half is provable by reading the source: a card can name the right key
 * and register nothing, or register it and never read the kept one back. So it
 * mounts here for real.
 *
 * Scoped to the conversation, which is the one departure from the canvas's flat
 * `msgDraft` (SA:2071) and the reason for these tests: the canvas has one open
 * thread, production has a list, and half a sentence to one lecturer turning up
 * addressed to another is the failure this card already clears drafts to avoid.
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
    id: "th1",
    name: "Dr. F. Adeyemi",
    course: "CSC 201",
    when: "2h ago",
    unread: false,
    replyTo: "lect-4|off-9",
    messages: [
      {
        who: "Dr. F. Adeyemi",
        mine: false,
        when: "2h ago",
        text: "Week 6 slides are corrected.",
      },
    ],
  },
  {
    id: "th2",
    name: "Mrs. B. Okon",
    course: "CSC 305",
    when: "Yesterday",
    unread: false,
    replyTo: "lect-7|off-3",
    messages: [
      {
        who: "Mrs. B. Okon",
        mine: false,
        when: "Yesterday",
        text: "Noted, thank you.",
      },
    ],
  },
]

const card = () => (
  <Messages
    threads={THREADS}
    recipients={[]}
    onSend={vi.fn()}
    onOpen={vi.fn()}
    sending={false}
  />
)

const replyBox = (name: string) =>
  host.querySelector<HTMLInputElement>(`input[placeholder="Write to ${name}…"]`)

const openRow = async (label: string) => {
  const row = Array.from(host.querySelectorAll("button")).find((b) =>
    b.textContent?.includes(label)
  )!

  await act(async () => {
    row.dispatchEvent(new MouseEvent("click", { bubbles: true }))
  })
}

describe("a reply the session engine can keep", () => {
  it("registers nothing while no conversation is open", async () => {
    await render(card())

    expect(replyBox("Dr. F. Adeyemi")).toBeNull()
    expect(readSessionDrafts("student")).toEqual({})
  })

  it("names what is typed, under the drawn key and its conversation", async () => {
    await render(card())
    await openRow("Dr. F. Adeyemi")

    await typeInto(replyBox("Dr. F. Adeyemi")!, "Could I resit the")

    expect(readSessionDrafts("student")).toEqual({
      "msgDraft:th1": "Could I resit the",
    })
  })

  it("forgets it when the conversation is closed again", async () => {
    // The card clears the draft on toggle, and a draft nobody has open is not
    // one the banner should promise to restore.
    await render(card())
    await openRow("Dr. F. Adeyemi")
    await typeInto(replyBox("Dr. F. Adeyemi")!, "Could I resit the")
    await openRow("Dr. F. Adeyemi")

    expect(readSessionDrafts("student")).toEqual({})
  })
})

describe("a reply an ended session kept", () => {
  it("comes back in the box, in the conversation it was written to", async () => {
    seedSessionDrafts("student", { "msgDraft:th2": "Thank you — could you" })

    await render(card())

    // Painted with the sentence on the first render, not empty and then filled.
    expect(replyBox("Mrs. B. Okon")?.value).toBe("Thank you — could you")
    // And the other conversation stays closed: this was written to one lecturer.
    expect(replyBox("Dr. F. Adeyemi")).toBeNull()
  })

  it("is spent once restored, so the next mount offers an empty box", async () => {
    seedSessionDrafts("student", { "msgDraft:th2": "Thank you — could you" })

    await render(card())
    expect(replyBox("Mrs. B. Okon")?.value).toBe("Thank you — could you")

    await act(async () => root.unmount())
    host.remove()

    await render(card())
    expect(replyBox("Mrs. B. Okon")).toBeNull()
  })
})
