import { describe, expect, it } from "vitest"

import { clockInZone } from "@/lib/datetime"

/**
 * "STARTS 10:00 WAT" — canvas L76, and the reason `live_sessions.timezone` is
 * stored and served.
 */

// 09:00 UTC, which is 10:00 in Lagos and 09:00 in Accra.
const AT = "2026-10-14T09:00:00.000Z"

describe("the wall clock in the session's own zone", () => {
  it("renders Lagos as the canvas draws it", () => {
    expect(clockInZone(AT, "Africa/Lagos")).toBe("10:00 WAT")
  })

  it("renders a DIFFERENT zone differently, which is the whole point", () => {
    /*
     * The discriminating case. Africa/Accra is GMT+0, so a reader that
     * hardcoded Lagos — as `clockWat` does, correctly, for its own callers —
     * would answer "10:00 WAT" here and pass any single-zone test.
     */
    const accra = clockInZone(AT, "Africa/Accra")

    expect(accra).not.toBe("10:00 WAT")
    expect(accra).toContain("09:00")
  })

  it("keeps the hour in 24-hour form rather than am/pm", () => {
    // An afternoon lecture, where 12-hour formatting would show "2:00 pm" and
    // the drawn heading is a 24-hour clock.
    expect(clockInZone("2026-10-14T13:00:00.000Z", "Africa/Lagos")).toBe(
      "14:00 WAT"
    )
  })

  it("pads a single-digit hour, as the drawing does", () => {
    expect(clockInZone("2026-10-14T07:05:00.000Z", "Africa/Lagos")).toBe(
      "08:05 WAT"
    )
  })

  it("takes WAT from the map, because the runtime does not have it", () => {
    /*
     * VERIFIED AGAINST THIS RUNTIME, after assuming the opposite and being
     * wrong by it. `timeZoneName: "short"` yields "GMT+1" for Africa/Lagos —
     * ICU abbreviates only where CLDR carries one. So the canvas's "WAT" has
     * to come from the map, and this case fails if the map is removed in
     * favour of trusting Intl.
     */
    expect(clockInZone(AT, "Africa/Lagos")).not.toContain("GMT+1")
    expect(clockInZone(AT, "Africa/Lagos")).toContain("WAT")
  })

  it("falls through to the runtime for a zone the map does not carry", () => {
    /*
     * The map holds only zones WITHOUT daylight saving, where a static
     * abbreviation is year-round. Europe/London observes it, so it must NOT be
     * in the map — and Intl gets it right, answering BST in October rather
     * than GMT.
     */
    expect(clockInZone(AT, "Europe/London")).toBe("10:00 BST")
  })

  it("is empty rather than throwing on an unreadable instant", () => {
    expect(clockInZone("not a date", "Africa/Lagos")).toBe("")
  })

  it("is empty rather than throwing on an unknown zone", () => {
    // A heading is not worth a crashed page, and Intl THROWS on a bad zone
    // rather than falling back.
    expect(clockInZone(AT, "Mars/Olympus_Mons")).toBe("")
  })
})
