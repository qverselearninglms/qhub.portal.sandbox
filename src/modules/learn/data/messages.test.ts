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
 * Every time here is a WAT wall clock turned into its instant (Lagos is UTC+1
 * all year), because the days and clocks are read back in WAT whatever zone
 * the machine is in (README bundle 60).
 */
const at = (y: number, m: number, d: number, hh: number, mm: number): string =>
  new Date(Date.UTC(y, m - 1, d, hh - 1, mm)).toISOString()

// 7 September 2026, 15:00 WAT.
const NOW = new Date(at(2026, 9, 7, 15, 0))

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
    expect(sentAt(at(2026, 9, 6, 22, 3), NOW)).toBe("Yesterday · 22:03")
  })

  it("dates anything older, because a clock alone would be ambiguous", () => {
    expect(sentAt(at(2026, 8, 12, 9, 15), NOW)).toBe("12 Aug · 09:15")
  })

  it("crosses the end of a month", () => {
    expect(sentAt(at(2026, 8, 31, 8, 0), new Date(at(2026, 9, 1, 10, 0)))).toBe(
      "Yesterday · 08:00"
    )
  })

  it("crosses the end of a year", () => {
    expect(
      sentAt(at(2025, 12, 31, 23, 45), new Date(at(2026, 1, 1, 9, 0)))
    ).toBe("Yesterday · 23:45")
  })

  it("names today and yesterday by Lagos's day, not the browser's", () => {
    // 00:30 WAT on the 8th is still the 7th in UTC and in Los Angeles, where
    // a message from 23:45 WAT on the 7th reads as today. In Lagos it is
    // yesterday.
    const edge = new Date(at(2026, 9, 8, 0, 30))

    expect(sentAt(at(2026, 9, 7, 23, 45), edge)).toBe("Yesterday · 23:45")
    expect(sentAt(at(2026, 9, 8, 0, 10), edge)).toBe("00:10")
    // At 23:30 WAT on the 7th it is already the 8th in Tokyo, where 09:00
    // WAT on the 7th would read as yesterday.
    expect(sentAt(at(2026, 9, 7, 9, 0), new Date(at(2026, 9, 7, 23, 30)))).toBe(
      "09:00"
    )
    // 23:30 WAT on the 6th is already the 7th in Tokyo.
    expect(sentAt(at(2026, 9, 6, 23, 30), NOW)).toBe("Yesterday · 23:30")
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

describe("an office thread, which has no offering", () => {
  /*
   * THE KEY USED TO SAY "null", AND THE REFUSAL WAS AN ACCIDENT.
   *
   * `offeringId` was typed `number` while the wire serves null for a
   * conversation with an office, so `toThread` produced `replyTo: "11:null"`
   * and `recipientParts` rejected it on `Number("null")` being NaN. The
   * reply box disappeared and nothing said why.
   *
   * The refusal is still the right answer — `send()` opens a conversation
   * and must name a course, so it cannot express an office thread — but it
   * is now reached on the rule that is actually about missing offerings,
   * not on a string that failed to parse.
   */
  it("builds a key that names no offering", () => {
    expect(toThread(wireThread({ offeringId: null })).replyTo).toBe("11:")
  })

  it("is refused by recipientParts, deliberately", () => {
    // `replyTo` is optional on the component's thread type though `toThread`
    // always sets it; the assertion above pins the actual value, so the
    // fallback here only satisfies the compiler and is never reached.
    const key = toThread(wireThread({ offeringId: null })).replyTo ?? ""

    expect(recipientParts(key)).toBeNull()
  })

  it("still round-trips a thread that does have one", () => {
    const key = toThread(wireThread()).replyTo ?? ""

    expect(recipientParts(key)).toEqual({ to: 11, offeringId: 3 })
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
