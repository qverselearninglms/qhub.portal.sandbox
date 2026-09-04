import { describe, expect, it } from "vitest"

import { greetingFor } from "@/modules/learn/greeting"

/** A local Date at the given hour — the greeting reads getHours(), not UTC. */
const at = (hour: number) => new Date(2026, 8, 4, hour, 30)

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
})
