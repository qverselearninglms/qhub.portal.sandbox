import { describe, expect, it } from "vitest"

import {
  lastAt,
  sentAt,
  toStaffMessage,
  toStaffThread,
} from "@/modules/portal/data/messages"
import type { WireMessage, WireMessageThread } from "@/services/messagesApi"

/** Local date in, ISO out — so the wall clock survives any machine's zone. */
const at = (y: number, m: number, d: number, hh: number, mm: number): string =>
  new Date(y, m - 1, d, hh, mm).toISOString()

const NOW = new Date(2026, 8, 7, 15, 0)

const msg = (over: Partial<WireMessage> = {}): WireMessage => ({
  id: 1,
  mine: false,
  body: "Is the Friday class still on?",
  sentAt: at(2026, 9, 7, 14, 32),
  readAt: null,
  ...over,
})

const wireThread = (
  over: Partial<WireMessageThread> = {}
): WireMessageThread => ({
  id: 7,
  offeringId: 3,
  courseCode: "CSC201",
  name: "Amaka Obi",
  matric: "UNILAG/2023/41207",
  counterpartId: 42,
  lastAt: at(2026, 9, 7, 14, 32),
  unread: true,
  messages: [msg()],
  ...over,
})

describe("toStaffMessage", () => {
  it("puts the lecturer's own message on their side", () => {
    expect(toStaffMessage(msg({ mine: true })).who).toBe("me")
  })

  it("puts the student's on the other", () => {
    expect(toStaffMessage(msg({ mine: false })).who).toBe("them")
  })
})

describe("toStaffThread", () => {
  it("names the student, their matric and the course", () => {
    const t = toStaffThread(wireThread())

    expect(t.student).toBe("Amaka Obi")
    expect(t.matric).toBe("UNILAG/2023/41207")
    expect(t.course).toBe("CSC201")
    expect(t.unread).toBe(true)
  })

  it("degrades what it does not know to empty, never to a placeholder", () => {
    const t = toStaffThread(wireThread({ matric: null, courseCode: null }))

    expect(t.matric).toBe("")
    expect(t.course).toBe("")
  })

  it("keeps the conversation in the order it was said", () => {
    const t = toStaffThread(
      wireThread({
        messages: [msg({ id: 1, mine: false }), msg({ id: 2, mine: true })],
      })
    )

    expect(t.msgs.map((m) => m.who)).toEqual(["them", "me"])
  })
})

describe("sentAt", () => {
  it("gives today a clock, yesterday a word, and older a date", () => {
    expect(sentAt(at(2026, 9, 7, 14, 32), NOW)).toBe("14:32")
    expect(sentAt(at(2026, 9, 6, 22, 3), NOW)).toBe("Yesterday 22:03")
    expect(sentAt(at(2026, 8, 12, 9, 15), NOW)).toBe("12 Aug 09:15")
  })

  it("degrades to empty on a time it cannot read", () => {
    expect(sentAt("not a date", NOW)).toBe("")
  })
})

describe("lastAt", () => {
  it("drops the clock — the row is scanned, not read", () => {
    expect(lastAt(at(2026, 9, 6, 22, 3), NOW)).toBe("Yesterday")
    expect(lastAt(at(2026, 8, 12, 9, 15), NOW)).toBe("12 Aug")
  })

  it("is empty for a conversation with nothing in it", () => {
    expect(lastAt(null, NOW)).toBe("")
    expect(lastAt("not a date", NOW)).toBe("")
  })
})
