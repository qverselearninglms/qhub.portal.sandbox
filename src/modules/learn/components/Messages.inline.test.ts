import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  inlineReply,
  Messages,
  threadInitials,
  threadPreview,
  type MessageThread,
} from "@/modules/learn/components/Messages"
import { toThread } from "@/modules/learn/data/messages"
import type { WireMessageThread } from "@/services/messagesApi"

/**
 * The inline reply (SA:1258-1278).
 *
 * Until this, a student reading a lecturer's message had no way to answer it:
 * the reading pane drew the conversation and nothing else, so replying meant
 * opening "New message" and picking out of a list the lecturer they were
 * already looking at. The reply has to go into the conversation it is a reply
 * to, which is the whole of what is checked here.
 *
 * Rendered to a string on the server; the suite is node-only and holds no JSX,
 * so a row is opened by naming it rather than by clicking it.
 */

const at = (y: number, m: number, d: number, hh: number, mm: number): string =>
  new Date(Date.UTC(y, m - 1, d, hh - 1, mm)).toISOString()

const NOW = new Date(at(2026, 9, 7, 15, 0))

const THREAD: MessageThread = {
  id: "t1",
  name: "Dr. F. Adeyemi",
  course: "CSC 201",
  when: "Yesterday",
  unread: true,
  replyTo: "41:7",
  messages: [
    {
      who: "Dr. F. Adeyemi",
      mine: false,
      when: "Yesterday · 22:03",
      text: "Well spotted — the video is correct.",
    },
    {
      who: "You",
      mine: true,
      when: "14:32",
      text: "Thank you, that settles it.",
    },
  ],
}

const OTHER: MessageThread = {
  id: "t2",
  name: "Prof. C. Okonkwo",
  course: "GST 103",
  when: "26 Aug",
  unread: false,
  replyTo: "58:12",
  messages: [
    {
      who: "Prof. C. Okonkwo",
      mine: false,
      when: "26 Aug · 13:40",
      text: "It's graded — do post.",
    },
  ],
}

function markup(state: {
  threads?: MessageThread[]
  openThreadId?: string | null
}): string {
  return renderToStaticMarkup(
    createElement(Messages, {
      threads: state.threads ?? [THREAD, OTHER],
      recipients: [],
      onSend: vi.fn(),
      onOpen: vi.fn(),
      sending: false,
      ...(state.openThreadId === undefined
        ? {}
        : { openThreadId: state.openThreadId }),
      onRetry: vi.fn(),
    })
  )
}

describe("what the inline Send hands up (SA:1276)", () => {
  it("answers into the conversation being read, not a picked recipient", () => {
    expect(inlineReply(THREAD, "Thank you sir")).toEqual({
      recipientId: "41:7",
      body: "Thank you sir",
    })
  })

  it("keys the reply to that thread's own counterpart and offering", () => {
    // The same lecturer on two of your courses is two conversations, and the
    // key is what keeps a reply out of the other one.
    expect(inlineReply(OTHER, "Noted")?.recipientId).toBe("58:12")
  })

  it("trims what was typed, so trailing space is not sent as a message", () => {
    expect(inlineReply(THREAD, "  Thank you sir  ")?.body).toBe("Thank you sir")
  })

  it("sends nothing when the box is empty", () => {
    expect(inlineReply(THREAD, "")).toBeNull()
  })

  it("sends nothing when the box holds only whitespace", () => {
    expect(inlineReply(THREAD, "   \n ")).toBeNull()
  })

  it("refuses a thread that names nobody rather than guessing one", () => {
    const { replyTo: _replyTo, ...noCounterpart } = THREAD

    expect(inlineReply(noCounterpart, "Thank you sir")).toBeNull()
  })
})

describe("the counterpart the row carries", () => {
  const wire = (over: Partial<WireMessageThread> = {}): WireMessageThread => ({
    id: 3,
    offeringId: 7,
    courseCode: "CSC201",
    name: "Folake Adeyemi",
    matric: null,
    counterpartId: 41,
    lastAt: at(2026, 9, 6, 22, 3),
    unread: true,
    messages: [],
    ...over,
  })

  it("is read off the conversation itself, in the key a send speaks", () => {
    expect(toThread(wire(), NOW).replyTo).toBe("41:7")
  })

  it("follows the offering, so two courses are two conversations", () => {
    expect(toThread(wire({ offeringId: 9 }), NOW).replyTo).toBe("41:9")
  })

  it("is what the inline reply then sends on", () => {
    const t = toThread(wire(), NOW)

    expect(inlineReply(t, "Thank you sir")?.recipientId).toBe("41:7")
  })
})

describe("the conversation as it opens in place (SA:1258-1278)", () => {
  it("draws the box addressed to the lecturer being read", () => {
    const rendered = markup({ openThreadId: "t1" })

    expect(rendered).toContain("Write to Dr. F. Adeyemi…")
    expect(rendered).toContain(">Send</button>")
  })

  it("addresses the box to whichever conversation is the open one", () => {
    const rendered = markup({ openThreadId: "t2" })

    expect(rendered).toContain("Write to Prof. C. Okonkwo…")
    expect(rendered).not.toContain("Write to Dr. F. Adeyemi…")
  })

  it("opens one conversation at a time, so one box is drawn", () => {
    expect(markup({ openThreadId: "t1" }).split("Write to ").length - 1).toBe(1)
  })

  it("draws the exchange above the box, both sides of it", () => {
    const rendered = markup({ openThreadId: "t1" })

    expect(rendered).toContain("Well spotted — the video is correct.")
    expect(rendered).toContain("Thank you, that settles it.")
  })

  it("holds no reply box while the list is closed", () => {
    const rendered = markup({})

    expect(rendered).not.toContain("Write to ")
  })

  it("still lists every conversation while one is open", () => {
    const rendered = markup({ openThreadId: "t1" })

    expect(rendered).toContain("Prof. C. Okonkwo")
  })
})

describe("the single card (SA:1233-1241)", () => {
  it("carries the title and the subtitle that states the contract", () => {
    const rendered = markup({})

    expect(rendered).toContain("Messages")
    expect(rendered).toContain(
      "Your lecturers reply within 2 working days · conversations stay inside the platform"
    )
  })

  it("keeps the New message composer's own control", () => {
    expect(markup({})).toContain("New message")
  })

  it("reads the row's one line from the last thing said in it", () => {
    expect(threadPreview(THREAD)).toBe("Thank you, that settles it.")
  })

  it("draws no preview for a conversation nothing has been said in", () => {
    expect(threadPreview({ ...THREAD, messages: [] })).toBe("")
  })

  it("initialises the person, not their title", () => {
    expect(threadInitials("Dr. F. Adeyemi")).toBe("FA")
    expect(threadInitials("Prof. C. Okonkwo")).toBe("CO")
    expect(threadInitials("Folake Adeyemi")).toBe("FA")
  })

  it("retires the unread dot on the conversation that is open", () => {
    const dots = (rendered: string): number =>
      rendered.split("background:var(--series2)").length - 1

    expect(dots(markup({}))).toBe(1)
    expect(dots(markup({ openThreadId: "t1" }))).toBe(0)
  })
})
