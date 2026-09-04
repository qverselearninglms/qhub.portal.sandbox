import { describe, expect, it } from "vitest"

import { threadWhen, toTicket } from "@/modules/portal/data/tickets"
import type { WireTicket } from "@/services/supportApi"

const NOW = new Date(2026, 8, 3, 18, 0)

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
    expect(threadWhen("2026-09-03T09:15:00", NOW)).toBe("Today 09:15")
    expect(threadWhen("2026-09-02T14:20:00", NOW)).toBe("Yesterday 14:20")
  })

  it("dates anything older", () => {
    expect(threadWhen("2026-08-28T08:05:00", NOW)).toBe("Aug 28 08:05")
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
            createdAt: "2026-09-02T14:20:00",
          },
          {
            id: 2,
            side: "PLATFORM",
            author: "Qverse support",
            body: "Looking now.",
            isInternal: false,
            createdAt: "2026-09-02T16:05:00",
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
