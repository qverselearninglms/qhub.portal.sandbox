import { describe, expect, it } from "vitest"

import {
  lastAt,
  recipientId,
  recipientParts,
  sentAt,
  toMessage,
  toRecipient,
  toThread,
} from "@/modules/learn/data/messages"
import type {
  WireMessage,
  WireMessageThread,
  WireRecipient,
} from "@/services/messagesApi"

/**
 * Every time here is built from a LOCAL date and turned into an ISO string,
 * so it round-trips to the same wall clock on any machine. Hard-coding the
 * ISO instead would make these pass in one timezone and fail in the next.
 */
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
  name: "Folake Adeyemi",
  matric: null,
  counterpartId: 11,
  lastAt: at(2026, 9, 7, 14, 32),
  unread: true,
  messages: [msg()],
  ...over,
})

const recipient = (over: Partial<WireRecipient> = {}): WireRecipient => ({
  lecturerId: 11,
  offeringId: 3,
  name: "Folake Adeyemi",
  courseCode: "CSC201",
  courseTitle: "Data structures",
  ...over,
})

describe("sentAt", () => {
  it("gives today's messages a clock and nothing else", () => {
    expect(sentAt(at(2026, 9, 7, 14, 32), NOW)).toBe("14:32")
  })

  it("says so for yesterday, and still carries the clock", () => {
    expect(sentAt(at(2026, 9, 6, 22, 3), NOW)).toBe("Yesterday 22:03")
  })

  it("dates anything older, because a clock alone would be ambiguous", () => {
    expect(sentAt(at(2026, 8, 12, 9, 15), NOW)).toBe("12 Aug 09:15")
  })

  it("crosses the end of a month", () => {
    expect(sentAt(at(2026, 8, 31, 8, 0), new Date(2026, 8, 1, 10, 0))).toBe(
      "Yesterday 08:00"
    )
  })

  it("crosses the end of a year", () => {
    expect(sentAt(at(2025, 12, 31, 23, 45), new Date(2026, 0, 1, 9, 0))).toBe(
      "Yesterday 23:45"
    )
  })

  it("degrades to empty on a time it cannot read", () => {
    expect(sentAt("not a date", NOW)).toBe("")
  })
})

describe("lastAt", () => {
  it("is scanned, not read — yesterday drops the clock", () => {
    expect(lastAt(at(2026, 9, 6, 22, 3), NOW)).toBe("Yesterday")
  })

  it("keeps the clock only while the day is still today", () => {
    expect(lastAt(at(2026, 9, 7, 9, 5), NOW)).toBe("09:05")
  })

  it("dates older rows without the minute", () => {
    expect(lastAt(at(2026, 8, 12, 9, 15), NOW)).toBe("12 Aug")
  })

  it("is empty for a conversation with nothing in it", () => {
    expect(lastAt(null, NOW)).toBe("")
  })

  it("degrades to empty rather than to Invalid Date", () => {
    expect(lastAt("not a date", NOW)).toBe("")
  })
})

describe("toMessage", () => {
  it("names you on your own message", () => {
    expect(toMessage(msg({ mine: true }), "Folake Adeyemi", NOW).who).toBe(
      "You"
    )
  })

  it("names the other person on theirs", () => {
    expect(toMessage(msg({ mine: false }), "Folake Adeyemi", NOW).who).toBe(
      "Folake Adeyemi"
    )
  })
})

describe("toThread", () => {
  it("draws the row from the other person and their last word", () => {
    const t = toThread(wireThread(), NOW)

    expect(t.name).toBe("Folake Adeyemi")
    expect(t.course).toBe("CSC201")
    expect(t.when).toBe("14:32")
    expect(t.unread).toBe(true)
  })

  it("degrades a course it does not know to empty, never to a label", () => {
    expect(toThread(wireThread({ courseCode: null }), NOW).course).toBe("")
  })

  it("attributes every message inside it to one of the two people", () => {
    const t = toThread(
      wireThread({
        messages: [msg({ id: 1, mine: false }), msg({ id: 2, mine: true })],
      }),
      NOW
    )

    expect(t.messages.map((m) => m.who)).toEqual(["Folake Adeyemi", "You"])
  })
})

describe("toRecipient", () => {
  it("says who, and about what", () => {
    expect(toRecipient(recipient()).sub).toBe("CSC201 · Data structures")
  })

  it("drops a missing part with its separator", () => {
    expect(toRecipient(recipient({ courseTitle: null })).sub).toBe("CSC201")
    expect(toRecipient(recipient({ courseCode: null })).sub).toBe(
      "Data structures"
    )
  })

  it("is empty rather than a lone separator when it knows neither", () => {
    expect(
      toRecipient(recipient({ courseCode: null, courseTitle: null })).sub
    ).toBe("")
  })
})

describe("recipientId", () => {
  it("carries the course, so one lecturer on two of yours is two people", () => {
    const one = recipientId(recipient({ offeringId: 3 }))
    const two = recipientId(recipient({ offeringId: 4 }))

    expect(one).not.toBe(two)
  })

  it("reads the student id when a lecturer is the one asking", () => {
    expect(
      recipientId({
        studentId: 42,
        offeringId: 3,
        name: "Amaka Obi",
        courseCode: "CSC201",
        courseTitle: "Data structures",
      })
    ).toBe("42:3")
  })

  it("round-trips into what the send call needs", () => {
    expect(recipientParts(recipientId(recipient()))).toEqual({
      to: 11,
      offeringId: 3,
    })
  })
})

describe("recipientParts", () => {
  it("refuses an id naming nobody", () => {
    expect(recipientParts("0:3")).toBeNull()
    expect(recipientParts("11:0")).toBeNull()
  })

  it("refuses anything it cannot read as two numbers", () => {
    expect(recipientParts("")).toBeNull()
    expect(recipientParts("11")).toBeNull()
    expect(recipientParts("lecturer:3")).toBeNull()
  })
})
