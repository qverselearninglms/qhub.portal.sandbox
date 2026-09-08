import { describe, expect, it } from "vitest"

import {
  length,
  toSchedule,
  toStaffLiveClass,
  when,
} from "@/modules/portal/data/live"
import type { WireLiveSession } from "@/services/liveApi"

/**
 * The composer hands back display strings, and the API stores real instants.
 * Everything that can go wrong between those two lives here.
 */
const NOW = new Date(2026, 8, 7, 12, 0)

describe("toSchedule", () => {
  it("reads the picker's own label into an instant, in WAT", () => {
    // Lagos is UTC+1 and does not observe daylight saving, so 10:00 on the
    // wall is 09:00Z — all year.
    expect(toSchedule("Sep 20 · 10:00", "1h", NOW)).toEqual({
      startsAt: "2026-09-20T09:00:00.000Z",
      endsAt: "2026-09-20T10:00:00.000Z",
      timezone: "Africa/Lagos",
    })
  })

  it("adds the length the lecturer picked, in every drawn form", () => {
    const at = (d: string) => toSchedule("Sep 20 · 10:00", d, NOW)?.endsAt

    expect(at("30m")).toBe("2026-09-20T09:30:00.000Z")
    expect(at("45m")).toBe("2026-09-20T09:45:00.000Z")
    expect(at("1h")).toBe("2026-09-20T10:00:00.000Z")
    expect(at("2h")).toBe("2026-09-20T11:00:00.000Z")
  })

  it("always ends after it starts, which is what the server insists on", () => {
    const s = toSchedule("Sep 20 · 10:00", "30m", NOW)!

    expect(new Date(s.endsAt).getTime()).toBeGreaterThan(
      new Date(s.startsAt).getTime()
    )
  })

  it("takes the year from the clock, since the picker does not ask", () => {
    expect(
      toSchedule("Sep 20 · 10:00", "1h", new Date(2031, 0, 1))?.startsAt
    ).toBe("2031-09-20T09:00:00.000Z")
  })

  it("keeps an early class on its own day, not the one before", () => {
    // 00:30 WAT is the previous day in UTC. A correct instant, not a rollover.
    expect(toSchedule("Sep 20 · 00:30", "30m", NOW)?.startsAt).toBe(
      "2026-09-19T23:30:00.000Z"
    )
  })

  it("refuses a day the month never had", () => {
    expect(toSchedule("Feb 31 · 10:00", "1h", NOW)).toBeNull()
  })

  it("refuses a length nobody drew", () => {
    expect(toSchedule("Sep 20 · 10:00", "3h", NOW)).toBeNull()
  })

  it("refuses a label it cannot read rather than guessing a time", () => {
    expect(toSchedule("Sep 20", "1h", NOW)).toBeNull()
    expect(toSchedule("", "1h", NOW)).toBeNull()
    expect(toSchedule("Smorgasbord 20 · 10:00", "1h", NOW)).toBeNull()
  })
})

describe("length", () => {
  it("reads the length back off the two instants", () => {
    const l = (from: string, to: string) =>
      length(`2026-09-20T${from}:00.000Z`, `2026-09-20T${to}:00.000Z`)

    expect(l("09:00", "09:30")).toBe("30m")
    expect(l("09:00", "10:00")).toBe("1h")
    expect(l("09:00", "11:00")).toBe("2h")
    expect(l("09:00", "10:45")).toBe("1h 45m")
  })

  it("is empty rather than negative or zero", () => {
    expect(length("2026-09-20T10:00:00Z", "2026-09-20T09:00:00Z")).toBe("")
    expect(length("2026-09-20T10:00:00Z", "2026-09-20T10:00:00Z")).toBe("")
    expect(length("nonsense", "2026-09-20T10:00:00Z")).toBe("")
  })
})

describe("when", () => {
  it("reads back the wall clock that was picked, on any machine", () => {
    // THE round trip. It used to render in the viewer's own zone, so a
    // lecturer outside Nigeria picked 10:00 and the table said something
    // else — and it agreed by accident on a Lagos machine, which is how
    // that survives review.
    const at = toSchedule("Sep 20 · 10:00", "1h", NOW)!

    expect(when(at.startsAt, NOW)).toBe("Sep 20 · 10:00")
  })

  it("round-trips every time the picker offers", () => {
    for (const clock of [
      "08:00",
      "10:00",
      "12:00",
      "14:00",
      "16:00",
      "18:00",
    ]) {
      const at = toSchedule(`Sep 20 · ${clock}`, "1h", NOW)!

      expect(when(at.startsAt, NOW)).toBe(`Sep 20 · ${clock}`)
    }
  })

  it("names today and tomorrow in WAT, not in the viewer's zone", () => {
    // Midday WAT, built as instants so the assertion does not depend on
    // where the test happens to run.
    const watNoon = (d: number) =>
      `2026-09-${String(d).padStart(2, "0")}T11:00:00.000Z`
    const now = new Date(watNoon(7))

    expect(when(watNoon(7), now)).toBe("Today · 12:00")
    expect(when(watNoon(8), now)).toBe("Tomorrow · 12:00")
    expect(when(watNoon(20), now)).toBe("Sep 20 · 12:00")
  })

  it("degrades to empty on a time it cannot read", () => {
    expect(when("nonsense", NOW)).toBe("")
  })
})

describe("toStaffLiveClass", () => {
  const session = (over: Partial<WireLiveSession> = {}): WireLiveSession =>
    ({
      id: "0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0",
      title: "Trees and heaps",
      courseCode: "CSC101",
      status: "SCHEDULED",
      startsAt: new Date(2026, 8, 20, 10, 0).toISOString(),
      endsAt: new Date(2026, 8, 20, 11, 0).toISOString(),
      hostJoinedAt: null,
      ...over,
    }) as WireLiveSession

  it("draws the row from the two instants", () => {
    const row = toStaffLiveClass(
      session({
        startsAt: "2026-09-20T09:00:00.000Z",
        endsAt: "2026-09-20T10:00:00.000Z",
      }),
      NOW
    )!

    expect(row.course).toBe("CSC101")
    expect(row.title).toBe("Trees and heaps")
    expect(row.when).toBe("Sep 20 · 10:00")
    expect(row.dur).toBe("1h")
    expect(row.status).toBe("SCHEDULED")
  })

  it("leaves attendance empty rather than claiming a zero", () => {
    // A class with no recurring slot has no register to write one to.
    const row = toStaffLiveClass(session({ status: "ENDED" }), NOW)!

    expect(row.att).toBeNull()
    expect(row.present).toBe("")
  })

  it("names no host, because the server does not answer one", () => {
    // It was a hardcoded person's name, shown to every lecturer in the estate.
    expect(toStaffLiveClass(session(), NOW)!.host).toBe("")
  })

  it("drops a status the table cannot draw rather than crashing it", () => {
    // The table reads its status map by destructuring, so an unknown key is a
    // crash, not a blank cell.
    expect(
      toStaffLiveClass(session({ status: "CANCELLED" as never }), NOW)
    ).toBeNull()
  })
})
