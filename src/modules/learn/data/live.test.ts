import { describe, expect, it } from "vitest"

import { toLiveClass, when } from "@/modules/learn/data/live"
import type { WireLiveSession } from "@/services/liveApi"

// 6 September 2026, 09:30 WAT.
const NOW = new Date("2026-09-06T08:30:00Z")

const session = (over: Partial<WireLiveSession> = {}): WireLiveSession => ({
  id: "11111111-2222-3333-4444-555555555555",
  title: "Trees and heaps — live walkthrough",
  courseCode: "CSC101",
  status: "SCHEDULED",
  // 10:00 and 11:00 WAT tomorrow.
  startsAt: "2026-09-07T09:00:00.000Z",
  endsAt: "2026-09-07T10:00:00.000Z",
  hostJoinedAt: null,
  ...over,
})

describe("when", () => {
  it("names today and tomorrow rather than dating them", () => {
    expect(when("2026-09-06T13:00:00.000Z", NOW)).toBe("Today · 14:00")
    expect(when("2026-09-07T09:00:00.000Z", NOW)).toBe("Tomorrow · 10:00")
  })

  it('dates anything further day first in WAT: "26 Aug · 10:00"', () => {
    // Run under TZ=Asia/Tokyo and TZ=America/Los_Angeles: 09:00Z is 18:00
    // and 02:00 there, and the old browser-zone reading was month first.
    expect(when("2026-08-26T09:00:00.000Z", NOW)).toBe("26 Aug · 10:00")
    // 23:30 WAT stays on its Lagos day; Tokyo is already on the 27th.
    expect(when("2026-08-26T22:30:00.000Z", NOW)).toBe("26 Aug · 23:30")
  })

  it("names today and tomorrow by Lagos's day at WAT midnight", () => {
    // 23:30Z on the 6th is 00:30 on the 7th in Lagos, still the 6th in Los
    // Angeles and already the 7th in Tokyo.
    const edge = new Date("2026-09-06T23:30:00Z")

    expect(when("2026-09-07T09:00:00.000Z", edge)).toBe("Today · 10:00")
    expect(when("2026-09-08T09:00:00.000Z", edge)).toBe("Tomorrow · 10:00")

    // 22:30Z on the 6th is still 23:30 on the 6th in Lagos — and already the
    // morning of the 7th in Tokyo, where the 7th would read as today.
    const lateEvening = new Date("2026-09-06T22:30:00Z")

    expect(when("2026-09-07T09:00:00.000Z", lateEvening)).toBe(
      "Tomorrow · 10:00"
    )
  })

  it("is empty for a time it cannot read", () => {
    expect(when("nonsense", NOW)).toBe("")
  })
})

describe("toLiveClass", () => {
  it("is upcoming until the lecturer arrives", () => {
    // The host's arrival is what opens the attendance window, so it is also
    // what the row is allowed to call live. A scheduled start is not a class.
    const row = toLiveClass(session({ status: "LIVE" }), NOW)

    expect(row.badge).toBe("UPCOMING")
    expect(row.join?.open).toBe(false)
    expect(row.join?.label).toBe("Join opens 10:00")
  })

  it("is live once they have", () => {
    const row = toLiveClass(
      session({
        status: "LIVE",
        // 09:00 WAT.
        hostJoinedAt: "2026-09-06T08:00:00.000Z",
      }),
      NOW
    )

    expect(row.badge).toBe("LIVE NOW")
    expect(row.join).toEqual({ label: "Join in Qverse", open: true })
    expect(row.meta).toBe("CSC101 · started 09:00")
  })

  it("carries the session id, because a row with no room cannot be entered", () => {
    expect(toLiveClass(session(), NOW).sessionId).toBe(
      "11111111-2222-3333-4444-555555555555"
    )
  })

  it("drops the course segment rather than leaving a separator", () => {
    expect(toLiveClass(session({ courseCode: "" }), NOW).meta).toBe(
      "Tomorrow · 10:00"
    )
  })
})
