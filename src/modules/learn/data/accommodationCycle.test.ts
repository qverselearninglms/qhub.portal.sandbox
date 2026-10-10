import { describe, expect, it } from "vitest"

import {
  checkInWindow,
  longDate,
  sessionName,
} from "@/modules/learn/data/accommodationCycle"
import type { WireMyCycle } from "@/services/myAccommodationApi"

/**
 * The cycle's prose forms, against the canvas's own strings.
 *
 * The dates are built with a local-time `Date` and serialised, which is what
 * the formatters read back — `toIso8601String()` carries an offset and these
 * helpers print the instant in the reader's zone, exactly as the resident
 * state's `shortDate` already does.
 */

const iso = (y: number, m: number, d: number) =>
  new Date(y, m, d, 12).toISOString()

const cycle = (over: Partial<WireMyCycle> = {}): WireMyCycle => ({
  id: 7,
  session: { id: 3, name: "2026/2027" },
  phase: "open",
  applicationsOpen: true,
  appOpenAt: iso(2026, 9, 1),
  appCloseAt: iso(2026, 9, 17),
  allocDate: iso(2026, 9, 19),
  checkinFrom: iso(2026, 9, 26),
  checkinTo: iso(2026, 10, 1),
  offerHours: 72,
  refundPercent: 100,
  priorityGroups: { medical: true },
  claimableGroups: ["medical"],
  levelEligible: true,
  ...over,
})

describe("longDate", () => {
  /** The canvas's `dIso` (accommodation.js:18): day, short month, full year. */
  it("prints the canvas's long form", () => {
    expect(longDate(iso(2026, 9, 17))).toBe("17 Oct 2026")
    expect(longDate(iso(2026, 10, 1))).toBe("1 Nov 2026")
  })

  /**
   * Null in, null out — the whole point of diverging from the canvas's `dIso`,
   * which answers "" and leaves a hole in whatever sentence quoted it.
   */
  it("answers null for absent, empty and unparseable", () => {
    expect(longDate(null)).toBeNull()
    expect(longDate("")).toBeNull()
    expect(longDate("not a date")).toBeNull()
  })
})

describe("checkInWindow", () => {
  /** The canvas's one "26 Oct – 1 Nov 2026", from its two instants (js:34). */
  it("prints the year once when both ends share it", () => {
    expect(checkInWindow(iso(2026, 9, 26), iso(2026, 10, 1))).toBe(
      "26 Oct – 1 Nov 2026"
    )
  })

  /** The canvas's other branch: both long dates in full across a new year. */
  it("prints both long dates when the window crosses a year", () => {
    expect(checkInWindow(iso(2026, 11, 28), iso(2027, 0, 4))).toBe(
      "28 Dec 2026 – 4 Jan 2027"
    )
  })

  /** A half window is not a range, so neither half is drawn on its own. */
  it("answers null unless both ends are served", () => {
    expect(checkInWindow(iso(2026, 9, 26), null)).toBeNull()
    expect(checkInWindow(null, iso(2026, 10, 1))).toBeNull()
    expect(checkInWindow(null, null)).toBeNull()
  })
})

describe("sessionName", () => {
  it("reads the name the header opens with", () => {
    expect(sessionName(cycle())).toBe("2026/2027")
  })

  it("answers null for no cycle and for a cycle with no session", () => {
    expect(sessionName(null)).toBeNull()
    expect(sessionName(cycle({ session: null }))).toBeNull()
  })
})
