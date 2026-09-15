import { describe, expect, it } from "vitest"

import { threadWhen, toTicket } from "@/modules/portal/data/tickets"
import type { WireTicket } from "@/services/supportApi"

// 3 September 2026, 18:00 WAT.
const NOW = new Date("2026-09-03T17:00:00Z")

const wire = (over: Partial<WireTicket> = {}): WireTicket => ({
  id: 12,
  reference: "TKT-5102",
  subject: "Result upload validation rejecting a whole faculty",
  category: "BUG",
  priority: "HIGH",
  status: "OPEN",
  raisedBy: "R. Osei",
  createdAt: "2026-09-02T14:20:00+00:00",
  lastActivityAt: "2026-09-02T16:05:00+00:00",
  ...over,
})

describe("threadWhen", () => {
  it("names today and yesterday rather than dating them", () => {
    expect(threadWhen("2026-09-03T08:15:00+00:00", NOW)).toBe("Today · 09:15")
    expect(threadWhen("2026-09-02T13:20:00+00:00", NOW)).toBe(
      "Yesterday · 14:20"
    )
  })

  it('dates anything older day first, as "28 Aug · 08:05"', () => {
    // The ruled time form (README bundle 60); ICU's en-GB month was "Sept".
    expect(threadWhen("2026-08-28T07:05:00+00:00", NOW)).toBe("28 Aug · 08:05")
    expect(threadWhen("2026-08-04T07:05:00+00:00", NOW)).toBe("4 Aug · 08:05")
  })

  it("reads today, yesterday and the clock in WAT, in every zone", () => {
    // 23:30Z on the 2nd is 00:30 on the 3rd in Lagos — today there, and still
    // the 2nd in Los Angeles.
    expect(threadWhen("2026-09-02T23:30:00+00:00", NOW)).toBe("Today · 00:30")
    // 14:30Z on the 3rd is 15:30 today in Lagos — and 23:30 on the 3rd in
    // Tokyo, whose own today is already the 4th.
    expect(threadWhen("2026-09-03T14:30:00+00:00", NOW)).toBe("Today · 15:30")
    // 22:30Z on the 1st is 23:30 on the 1st in Lagos, two days back.
    expect(threadWhen("2026-09-01T22:30:00+00:00", NOW)).toBe("1 Sep · 23:30")
    // At 00:30 on the 4th in Lagos (still the 3rd in Los Angeles), 23:00 WAT
    // on the 3rd is yesterday.
    expect(
      threadWhen("2026-09-03T22:00:00+00:00", new Date("2026-09-03T23:30:00Z"))
    ).toBe("Yesterday · 23:00")
  })

  it("is empty for a timestamp it cannot read", () => {
    expect(threadWhen("nonsense", NOW)).toBe("")
  })

  it("has nothing to say about a message with no timestamp", () => {
    expect(threadWhen(null, NOW)).toBe("")
  })
})

describe("toTicket", () => {
  it("keys by reference and keeps the id for addressing", () => {
    const t = toTicket(wire(), NOW)

    expect(t.ref).toBe("TKT-5102")
    expect(t.id).toBe(12)
    expect(t.pri).toBe("HIGH")
    expect(t.status).toBe("OPEN")
  })

  it("has an empty thread from the list endpoint, which strips messages", () => {
    expect(toTicket(wire(), NOW).thread).toEqual([])
  })

  it("marks the institution's own messages, and nobody else's", () => {
    // SIDE_INSTITUTION is the backend's constant. A near-miss here — "TENANT",
    // say — would silently attribute the institution's own words to the
    // platform team, which is why it is asserted rather than assumed.
    const t = toTicket(
      wire({
        messages: [
          {
            id: 1,
            side: "INSTITUTION",
            author: "R. Osei",
            body: "Every CSV fails validation.",
            isInternal: false,
            createdAt: "2026-09-02T14:20:00+00:00",
          },
          {
            id: 2,
            side: "PLATFORM",
            author: "Qverse support",
            body: "Looking now.",
            isInternal: false,
            createdAt: "2026-09-02T16:05:00+00:00",
          },
        ],
      }),
      NOW
    )

    expect(t.thread[0]?.who).toBe("R. Osei (you)")
    expect(t.thread[1]?.who).toBe("Qverse support")
    expect(t.thread[1]?.who).not.toContain("(you)")
  })
})
