import { describe, expect, it } from "vitest"

import { greetingFor } from "@/modules/learn/greeting"

/**
 * The instant at which Lagos's clock reads `hour`:30 on 4 September 2026.
 *
 * The greeting reads the Lagos hour, never the browser's (README bundle 63),
 * and Lagos is UTC+1 all year — so every expectation here holds whatever zone
 * the suite runs in. Run it under TZ=America/Los_Angeles, TZ=Asia/Tokyo and
 * TZ=Africa/Lagos.
 */
const at = (hour: number) => new Date(Date.UTC(2026, 8, 4, hour - 1, 30))

describe("greetingFor", () => {
  it("greets the small hours as evening, not morning", () => {
    // The case the canvas orders its branches to get right.
    expect(greetingFor(at(0))).toBe("Good evening")
    expect(greetingFor(at(3))).toBe("Good evening")
    expect(greetingFor(at(4))).toBe("Good evening")
  })

  it("changes on the canvas's boundaries", () => {
    // Each pair is the last hour of one greeting and the first of the next,
    // which is where an off-by-one would land.
    expect(greetingFor(at(4))).toBe("Good evening")
    expect(greetingFor(at(5))).toBe("Good morning")

    expect(greetingFor(at(11))).toBe("Good morning")
    expect(greetingFor(at(12))).toBe("Good afternoon")

    expect(greetingFor(at(16))).toBe("Good afternoon")
    expect(greetingFor(at(17))).toBe("Good evening")
  })

  it("stays evening to the end of the day", () => {
    expect(greetingFor(at(23))).toBe("Good evening")
  })

  it("covers every hour with one of the three greetings", () => {
    const seen = new Set(
      Array.from({ length: 24 }, (_, h) => greetingFor(at(h)))
    )

    expect(seen).toEqual(
      new Set(["Good morning", "Good afternoon", "Good evening"])
    )
  })

  it("reads Lagos's hour, not the browser's", () => {
    // 06:30Z is 07:30 in Lagos — morning — while Los Angeles is still at
    // 23:30 the night before and Tokyo is at 15:30.
    expect(greetingFor(new Date("2026-09-04T06:30:00Z"))).toBe("Good morning")
    // 11:30Z is 12:30 in Lagos — afternoon — and 04:30 in Los Angeles, 20:30
    // in Tokyo: evening in both.
    expect(greetingFor(new Date("2026-09-04T11:30:00Z"))).toBe("Good afternoon")
    // 04:30Z is 05:30 in Lagos, the first morning hour, and still 04:30 by
    // UTC's clock.
    expect(greetingFor(new Date("2026-09-04T04:30:00Z"))).toBe("Good morning")
  })

  it("falls through to evening on a time it cannot read, as before", () => {
    expect(greetingFor(new Date(Number.NaN))).toBe("Good evening")
  })
})
