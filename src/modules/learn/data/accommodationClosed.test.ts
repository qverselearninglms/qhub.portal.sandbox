import { describe, expect, it } from "vitest"

import {
  applicationsClosedText,
  APPLICATIONS_NOT_OPEN,
  LATE_REQUESTS_TAIL,
} from "@/modules/learn/data/accommodationClosed"
import type { MyCyclePhase, WireMyCycle } from "@/services/myAccommodationApi"

const iso = (y: number, m: number, d: number) =>
  new Date(y, m, d, 12).toISOString()

const cycle = (over: Partial<WireMyCycle> = {}): WireMyCycle => ({
  id: 7,
  session: { id: 3, name: "2026/2027" },
  phase: "closed",
  applicationsOpen: false,
  appOpenAt: iso(2026, 9, 1),
  appCloseAt: iso(2026, 9, 17),
  allocDate: iso(2026, 9, 19),
  checkinFrom: iso(2026, 9, 26),
  checkinTo: iso(2026, 10, 1),
  offerHours: 72,
  refundPercent: 100,
  priorityGroups: {},
  claimableGroups: [],
  levelEligible: true,
  ...over,
})

describe("applicationsClosedText", () => {
  /** The heading is a literal and is asserted where it is defined. */
  it("names the card the canvas draws", () => {
    expect(APPLICATIONS_NOT_OPEN).toBe("Applications aren't open")
  })

  it("points a draft cycle at the date applications open", () => {
    expect(applicationsClosedText(cycle({ phase: "draft" }))).toBe(
      "Applications for 2026/2027 open on 1 Oct 2026."
    )
  })

  it("sends a closed cycle to the hall office and the waitlist", () => {
    expect(applicationsClosedText(cycle())).toBe(
      "Applications for 2026/2027 closed on 17 Oct 2026. Late requests go to the Student Affairs hall office — beds that free up go to the waitlist first."
    )
  })

  /**
   * ALL FOUR NON-DRAFT PHASES SHARE ONE SENTENCE, which is the canvas's own
   * grouping (js:673) and not a simplification made here: a student arriving
   * during allocation reads the same card as one arriving mid-session.
   */
  it("gives offers, check-in and session the closed sentence", () => {
    for (const phase of ["closed", "offers", "checkin", "session"] as const) {
      const text = applicationsClosedText(cycle({ phase }))

      expect(text).toContain("closed on 17 Oct 2026.")
      expect(text).toContain(LATE_REQUESTS_TAIL)
    }
  })

  /** `phase: "open"` cannot reach this card, but the else branch still holds. */
  it("keeps the two branches keyed on draft alone", () => {
    const open = applicationsClosedText(cycle({ phase: "open" }))

    expect(open).toContain("closed on")
    expect(open).not.toContain("open on")
  })

  /**
   * The three reported gaps, each asserted as a withheld sentence rather than a
   * composed one. A null cycle is a state the API serves (controller:145-147)
   * and the canvas draws no copy for it at all.
   */
  it("withholds the body for a null cycle", () => {
    expect(applicationsClosedText(null)).toBeNull()
  })

  it("withholds the body when the cycle has no session name", () => {
    expect(applicationsClosedText(cycle({ session: null }))).toBeNull()
    expect(
      applicationsClosedText(cycle({ phase: "draft", session: null }))
    ).toBeNull()
  })

  it("withholds the body when the branch's own date is missing", () => {
    expect(
      applicationsClosedText(cycle({ phase: "draft", appOpenAt: null }))
    ).toBeNull()
    expect(applicationsClosedText(cycle({ appCloseAt: null }))).toBeNull()
  })

  /**
   * The draft branch reads the OPEN date and the other the CLOSE date, so a
   * cycle missing the one its branch does not quote still draws its sentence.
   */
  it("reads only the date its own branch quotes", () => {
    expect(
      applicationsClosedText(cycle({ phase: "draft", appCloseAt: null }))
    ).toBe("Applications for 2026/2027 open on 1 Oct 2026.")

    const phase: MyCyclePhase = "offers"

    expect(applicationsClosedText(cycle({ phase, appOpenAt: null }))).toContain(
      "closed on 17 Oct 2026."
    )
  })
})
