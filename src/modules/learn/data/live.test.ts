import { describe, expect, it } from "vitest"

import { toLiveClass, when } from "@/modules/learn/data/live"
import type { WireLiveSession } from "@/services/liveApi"

const NOW = new Date(2026, 8, 6, 9, 30)

const session = (over: Partial<WireLiveSession> = {}): WireLiveSession => ({
  id: "11111111-2222-3333-4444-555555555555",
  title: "Trees and heaps — live walkthrough",
  courseCode: "CSC101",
  status: "SCHEDULED",
  startsAt: new Date(2026, 8, 7, 10, 0).toISOString(),
  endsAt: new Date(2026, 8, 7, 11, 0).toISOString(),
  hostJoinedAt: null,
  ...over,
})

describe("when", () => {
  it("names today and tomorrow rather than dating them", () => {
    expect(when(new Date(2026, 8, 6, 14, 0).toISOString(), NOW)).toBe(
      "Today · 14:00"
    )
    expect(when(new Date(2026, 8, 7, 10, 0).toISOString(), NOW)).toBe(
      "Tomorrow · 10:00"
    )
    expect(when(new Date(2026, 7, 26, 9, 0).toISOString(), NOW)).toBe(
      "Aug 26 · 09:00"
    )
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
        hostJoinedAt: new Date(2026, 8, 6, 9, 0).toISOString(),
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
