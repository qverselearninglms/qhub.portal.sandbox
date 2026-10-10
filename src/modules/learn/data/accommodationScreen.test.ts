import { describe, expect, it } from "vitest"

import {
  accommodationScreen,
  WITHDRAWN,
  type AccommodationCard,
} from "@/modules/learn/data/accommodationScreen"
import { TRACK_STATUSES } from "@/modules/learn/data/accommodationTracker"
import { applicationFixture } from "@/modules/learn/data/accommodationStates.fixtures"
import type { WireMyCycle } from "@/services/myAccommodationApi"

/**
 * THE SELECTOR, CALLED.
 *
 * Seven drawn states share one screen, so the thing that can go wrong is not a
 * card drawing badly — each card has its own suite for that — it is TWO cards
 * drawing at once, or the one card for a status being the wrong one. Neither is
 * visible from a render test of a single state, and neither is assertable by
 * grepping the view, which is why the predicate is a named function.
 *
 * The statuses below are `Application::STATUS_*` (Application.php:69-91). All
 * twelve are enumerated here on purpose: the partition that makes the card
 * order a convenience rather than a tie-break is only true while it is
 * exhaustive, so a thirteenth status added server-side should fail this file.
 */

/** The twelve, verbatim. */
const STATUSES = [
  "SUBMITTED",
  "WAITLISTED",
  "OFFERED",
  "PAID",
  "CHECKED_IN",
  "CHECKED_OUT",
  "LAPSED",
  "DECLINED",
  "REVOKED",
  "NOT_OFFERED",
  "SURRENDERED",
  WITHDRAWN,
] as const

const cycle = (over: Partial<WireMyCycle> = {}): WireMyCycle => ({
  id: 7,
  session: { id: 3, name: "2026/2027" },
  phase: "open",
  applicationsOpen: true,
  appOpenAt: "2026-10-01T09:00:00+01:00",
  appCloseAt: "2026-10-17T17:00:00+01:00",
  allocDate: "2026-10-19T09:00:00+01:00",
  checkinFrom: "2026-10-26T08:00:00+01:00",
  checkinTo: "2026-11-01T17:00:00+01:00",
  offerHours: 72,
  refundPercent: 100,
  priorityGroups: { medical: true },
  claimableGroups: ["medical"],
  levelEligible: true,
  ...over,
})

const open = cycle()
const shut = cycle({ phase: "closed", applicationsOpen: false })

/** The screen for one status, against an open cycle and no draft. */
const cardFor = (status: string, phaseCycle = open): AccommodationCard | null =>
  accommodationScreen({
    application: applicationFixture({ status }),
    cycle: phaseCycle,
    draftOpen: false,
  }).card

describe("no application yet", () => {
  it("draws the intro while applications are open, and no rail", () => {
    const screen = accommodationScreen({
      application: null,
      cycle: open,
      draftOpen: false,
    })

    expect(screen).toEqual({ formOn: false, stepsOn: false, card: "intro" })
  })

  it("draws the closed notice in every phase that is not open", () => {
    for (const phase of [
      "draft",
      "closed",
      "offers",
      "checkin",
      "session",
    ] as const) {
      const screen = accommodationScreen({
        application: null,
        cycle: cycle({ phase, applicationsOpen: false }),
        draftOpen: false,
      })

      expect(screen.card).toBe("closed")
    }
  })

  it("reads the server's applicationsOpen and not the phase string", () => {
    /*
     * A DISCRIMINATING CHECK, not one that passes either way. `applicationsOpen`
     * is computed server-side (controller:172) and this selector is told to use
     * it; a selector that compared `phase === "open"` itself would answer
     * "intro" for this cycle, because its phase says open while the server's own
     * verdict says shut. Only the field-reading selector answers "closed".
     */
    const screen = accommodationScreen({
      application: null,
      cycle: cycle({ phase: "open", applicationsOpen: false }),
      draftOpen: false,
    })

    expect(screen.card).toBe("closed")
  })

  it("selects the closed notice for a cycle the registry has not made", () => {
    // `cycle: null` is a served state (controller:145-147) with no drawn card.
    // It is not open, so the closed branch takes it and withholds its sentence.
    const screen = accommodationScreen({
      application: null,
      cycle: null,
      draftOpen: false,
    })

    expect(screen).toEqual({ formOn: false, stepsOn: false, card: "closed" })
  })
})

describe("one card per status, and the rail above it", () => {
  it("gives each of the twelve exactly one card", () => {
    const cards = STATUSES.map((status) => cardFor(status))

    expect(cards).toEqual([
      "tracker", // SUBMITTED
      "tracker", // WAITLISTED
      "offer", // OFFERED
      "paid", // PAID
      "resident", // CHECKED_IN
      "tracker", // CHECKED_OUT
      "tracker", // LAPSED
      "tracker", // DECLINED
      "tracker", // REVOKED
      "tracker", // NOT_OFFERED
      "tracker", // SURRENDERED
      "intro", // WITHDRAWN, against an open cycle
    ])
  })

  it("draws the rail for every application, including a withdrawn one", () => {
    for (const status of STATUSES) {
      const screen = accommodationScreen({
        application: applicationFixture({ status }),
        cycle: open,
        draftOpen: false,
      })

      expect(screen.stepsOn).toBe(true)
    }
  })

  it("puts the rail above the INTRO for a withdrawn application", () => {
    /*
     * js:668's `!formOn && !!a` has no status term, so the one case where the
     * rail co-exists with a no-application card is this one. It is the canvas's
     * behaviour and not a bug to tidy.
     */
    const screen = accommodationScreen({
      application: applicationFixture({ status: WITHDRAWN }),
      cycle: open,
      draftOpen: false,
    })

    expect(screen).toEqual({ formOn: false, stepsOn: true, card: "intro" })
  })

  it("sends a withdrawn application to the closed notice once applications shut", () => {
    expect(cardFor(WITHDRAWN, shut)).toBe("closed")
  })

  it("keeps the other eleven on their own card whatever the phase", () => {
    // Only `reapply` reads the applicant cycle's phase. The other eleven are
    // selected on status alone, so closing applications must not move any of
    // them — a SUBMITTED student does not get the intro back.
    for (const status of STATUSES.filter((s) => s !== WITHDRAWN)) {
      expect(cardFor(status, shut)).toBe(cardFor(status, open))
    }
  })
})

describe("the ties the order resolves", () => {
  it("has the twelve statuses partitioned with no overlap and no remainder", () => {
    /*
     * THE ARGUMENT THAT MAKES THE ORDER A CONVENIENCE, asserted rather than
     * described. Every status lands in exactly one of the four groups, and the
     * four cover all twelve.
     */
    const single = ["OFFERED", "PAID", "CHECKED_IN"]
    const groups = STATUSES.map((status) => [
      status === WITHDRAWN,
      single.includes(status),
      TRACK_STATUSES.includes(status as (typeof TRACK_STATUSES)[number]),
    ])

    for (const row of groups) {
      expect(row.filter((inGroup) => inGroup)).toHaveLength(1)
    }

    expect(TRACK_STATUSES).toHaveLength(8)
    expect(STATUSES).toHaveLength(12)
  })

  it("never selects the tracker for WITHDRAWN, because the list excludes it", () => {
    // The two halves of the claim, so a change to either is caught: the list
    // really does exclude WITHDRAWN (js:731), and the selector really does
    // answer the intro for it. If `TRACK_STATUSES` ever gained WITHDRAWN the
    // first assertion fails here rather than the card quietly changing.
    expect(
      TRACK_STATUSES.includes(WITHDRAWN as (typeof TRACK_STATUSES)[number])
    ).toBe(false)
    expect(cardFor(WITHDRAWN)).toBe("intro")
  })

  it("draws no card for a status the API does not serve today", () => {
    // Unreachable against the twelve; a thirteenth added server-side reaches
    // it and has no drawn card by definition. The rail still draws.
    const screen = accommodationScreen({
      application: applicationFixture({ status: "ESCROWED" }),
      cycle: open,
      draftOpen: false,
    })

    expect(screen).toEqual({ formOn: false, stepsOn: true, card: null })
  })
})

describe("the form wins over everything", () => {
  it("replaces every card, and the rail with it", () => {
    for (const status of STATUSES) {
      const screen = accommodationScreen({
        application: applicationFixture({ status }),
        cycle: open,
        draftOpen: true,
      })

      expect(screen).toEqual({ formOn: true, stepsOn: false, card: null })
    }
  })

  it("replaces the intro for a student with no application", () => {
    const screen = accommodationScreen({
      application: null,
      cycle: open,
      draftOpen: true,
    })

    expect(screen).toEqual({ formOn: true, stepsOn: false, card: null })
  })

  it("closes itself when the registry closes applications under an open draft", () => {
    /*
     * `formOn = !!S.form && ph === "open"` (js:667). The local flag alone is not
     * the form: when the phase moves, the student falls through to the state
     * underneath with the draft still held and nothing drawn for it. Which is
     * the canvas's behaviour, and is reported rather than papered over.
     */
    const screen = accommodationScreen({
      application: null,
      cycle: shut,
      draftOpen: true,
    })

    expect(screen).toEqual({ formOn: false, stepsOn: false, card: "closed" })
  })

  it("cannot open against a cycle the registry has not made", () => {
    const screen = accommodationScreen({
      application: null,
      cycle: null,
      draftOpen: true,
    })

    expect(screen.formOn).toBe(false)
  })

  it("falls back to the tracker, not the intro, for a SUBMITTED draft that closes", () => {
    const screen = accommodationScreen({
      application: applicationFixture({ status: "SUBMITTED" }),
      cycle: shut,
      draftOpen: true,
    })

    expect(screen).toEqual({ formOn: false, stepsOn: true, card: "tracker" })
  })
})
