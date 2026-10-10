import { describe, expect, it, vi } from "vitest"

/*
 * The drawn dates are a student's own local clock — the canvas reads
 * `Date#getDate` and `Date#getFullYear` with no zone argument, and a student in
 * Lagos should read a Lagos date. So the fixtures are written in +01:00 and the
 * run is pinned to that zone, as `accommodation.test.ts` pins it, rather than
 * the assertions being loosened to whatever zone the machine happens to be in.
 */
vi.hoisted(() => {
  process.env.TZ = "Africa/Lagos"
})

import {
  NO_PRIORITY_CLAIM,
  PRIORITY_NAMES,
  STEP_LABELS,
  TRACKER_BUTTONS,
  TRACKER_FIELD_LABELS,
  TRACKER_NOTICES,
  TRACK_STATUSES,
  applicationBadge,
  applicationSteps,
  checkInWindow,
  damagesCharge,
  hostelFeeCharge,
  longDate,
  refundCharge,
  trackerCard,
  trackerIsDrawn,
  unpaidDamagesCharge,
  withdrawDialogSub,
} from "./accommodationTracker"
import {
  applicationFixture,
  chargeFixture,
  cycleFixture,
} from "./accommodationStates.fixtures"

/**
 * The tracker card, the rail and the badge map — every drawn string, every
 * branch, and every absence.
 *
 * WHAT THIS SUITE IS FOR. A lift's failure mode is not a crash, it is a string
 * that drifted a word from the drawing or a branch that fell through to the
 * wrong sentence, and neither shows up in a typecheck. So the assertions below
 * are the canvas's words in full rather than substrings, and every branch the
 * canvas draws has one — including the five this API cannot serve, which are
 * asserted to be NULL so that a later round cannot quietly fill them with a
 * guess and go green.
 */

describe("the cycle date formats", () => {
  it("prints a cycle date with its year, as `dIso` does", () => {
    expect(longDate("2026-10-19T09:00:00+01:00")).toBe("19 Oct 2026")
  })

  it("answers null for a date the API did not send", () => {
    expect(longDate(null)).toBeNull()
    expect(longDate("")).toBeNull()
    expect(longDate("not a date")).toBeNull()
  })

  it("prints the check-in window with one year at the end", () => {
    expect(
      checkInWindow("2026-10-26T08:00:00+01:00", "2026-11-01T17:00:00+01:00")
    ).toBe("26 Oct – 1 Nov 2026")
  })

  it("prints both years when the window straddles New Year", () => {
    expect(
      checkInWindow("2026-12-28T08:00:00+01:00", "2027-01-04T17:00:00+01:00")
    ).toBe("28 Dec 2026 – 4 Jan 2027")
  })

  it("answers null when either end is missing — half a window is not one", () => {
    expect(checkInWindow(null, "2026-11-01T17:00:00+01:00")).toBeNull()
    expect(checkInWindow("2026-10-26T08:00:00+01:00", null)).toBeNull()
  })
})

describe("applicationBadge", () => {
  it("carries all twelve of the canvas's ST entries", () => {
    expect(applicationBadge("SUBMITTED")).toEqual({
      text: "SUBMITTED",
      color: "var(--series2)",
      bg: "var(--accent-soft)",
    })
    expect(applicationBadge("WAITLISTED")).toEqual({
      text: "WAITLISTED",
      color: "var(--warn)",
      bg: "var(--warn-bg)",
    })
    expect(applicationBadge("OFFERED").text).toBe("OFFER OUT")
    expect(applicationBadge("PAID").text).toBe("PAID · AWAITING CHECK-IN")
    expect(applicationBadge("CHECKED_IN").text).toBe("CHECKED IN")
    expect(applicationBadge("CHECKED_OUT").text).toBe("CHECKED OUT")
    expect(applicationBadge("LAPSED")).toEqual({
      text: "LAPSED",
      color: "var(--neg)",
      bg: "var(--neg-bg)",
    })
    expect(applicationBadge("DECLINED").text).toBe("DECLINED")
    expect(applicationBadge("WITHDRAWN").text).toBe("WITHDRAWN")
    expect(applicationBadge("REVOKED").color).toBe("var(--neg)")
    expect(applicationBadge("NOT_OFFERED").text).toBe("NOT OFFERED")
    expect(applicationBadge("SURRENDERED")).toEqual({
      text: "SURRENDERED",
      color: "var(--txt3)",
      bg: "var(--panel)",
    })
  })

  it("reads an unknown status raw and mute, as the canvas's fallback does", () => {
    expect(applicationBadge("ABSCONDED")).toEqual({
      text: "ABSCONDED",
      color: "var(--txt3)",
      bg: "var(--panel)",
    })
  })
})

describe("trackerIsDrawn", () => {
  it("is the canvas's eight and only those", () => {
    expect([...TRACK_STATUSES]).toEqual([
      "SUBMITTED",
      "WAITLISTED",
      "LAPSED",
      "DECLINED",
      "REVOKED",
      "NOT_OFFERED",
      "SURRENDERED",
      "CHECKED_OUT",
    ])

    for (const status of TRACK_STATUSES) {
      expect(trackerIsDrawn(status)).toBe(true)
    }

    // The four statuses that select another card, or none.
    expect(trackerIsDrawn("OFFERED")).toBe(false)
    expect(trackerIsDrawn("PAID")).toBe(false)
    expect(trackerIsDrawn("CHECKED_IN")).toBe(false)
    expect(trackerIsDrawn("WITHDRAWN")).toBe(false)
  })
})

describe("applicationSteps", () => {
  it("draws the five labels and their subs off the application's own cycle", () => {
    const steps = applicationSteps(applicationFixture())

    expect(steps.map((step) => step.label)).toEqual([...STEP_LABELS])
    expect(steps.map((step) => step.sub)).toEqual([
      "12 Oct",
      "19 Oct 2026",
      "48h to pay",
      "26 Oct – 1 Nov 2026",
      "2026/2027",
    ])
  })

  it("walks the dot, the colour and the rule off the status", () => {
    // SUBMITTED is done index 1: step 0 is behind, step 1 is current.
    const steps = applicationSteps(applicationFixture({ status: "SUBMITTED" }))

    expect(steps.map((step) => step.dot)).toEqual([
      "var(--accent)",
      "var(--series2)",
      "var(--line-strong)",
      "var(--line-strong)",
      "var(--line-strong)",
    ])
    expect(steps.map((step) => step.color)).toEqual([
      "var(--txt)",
      "var(--txt)",
      "var(--txt4)",
      "var(--txt4)",
      "var(--txt4)",
    ])
    expect(steps.map((step) => step.line)).toEqual([
      "var(--accent)",
      "var(--line-strong)",
      "var(--line-strong)",
      "var(--line-strong)",
      "var(--line-strong)",
    ])
    expect(steps.map((step) => step.lineOn)).toEqual([
      true,
      true,
      true,
      true,
      false,
    ])
  })

  it("puts CHECKED_OUT past the end of the rail, as the canvas's map does", () => {
    const steps = applicationSteps(
      applicationFixture({ status: "CHECKED_OUT" })
    )

    expect(steps.every((step) => step.dot === "var(--accent)")).toBe(true)
    expect(steps.every((step) => step.color === "var(--txt)")).toBe(true)
  })

  /*
   * WITHDRAWN is absent from the canvas's own `done` map and falls to its
   * `|| 0`, which is a rail with nothing done on it and the first step current.
   * That is the one case where the rail co-exists with a no-application state.
   */
  it("draws a WITHDRAWN application's rail with nothing done", () => {
    const steps = applicationSteps(applicationFixture({ status: "WITHDRAWN" }))

    expect(steps[0]?.dot).toBe("var(--series2)")
    expect(steps[1]?.dot).toBe("var(--line-strong)")
    expect(steps[0]?.color).toBe("var(--txt)")
    expect(steps[1]?.color).toBe("var(--txt4)")
  })

  it("drops only the sub whose instant is missing, and keeps the step", () => {
    const steps = applicationSteps(
      applicationFixture({
        submittedAt: null,
        cycle: cycleFixture({ allocDate: null, session: null }),
      })
    )

    expect(steps).toHaveLength(5)
    expect(steps.map((step) => step.sub)).toEqual([
      null,
      null,
      "48h to pay",
      "26 Oct – 1 Nov 2026",
      null,
    ])
  })

  it("draws the rail with no subs at all when there is no cycle", () => {
    const steps = applicationSteps(applicationFixture({ cycle: null }))

    expect(steps.map((step) => step.sub)).toEqual([
      "12 Oct",
      null,
      null,
      null,
      null,
    ])
  })
})

describe("the charges the tracker reads", () => {
  const fee = chargeFixture()
  const damages = chargeFixture({
    id: 91,
    reference: "DMG-204",
    kind: "DAMAGES",
    status: "UNPAID",
    amountMinor: 3_700_000,
    items: ["Ceiling fan", "Door lock & key"],
    paidAt: null,
  })

  it("finds the hostel fee, the damages and the unpaid damages", () => {
    const application = applicationFixture({ charges: [damages, fee] })

    expect(hostelFeeCharge(application)?.reference).toBe("HST-1042")
    expect(damagesCharge(application)?.reference).toBe("DMG-204")
    expect(unpaidDamagesCharge(application)?.reference).toBe("DMG-204")
  })

  it("does not offer a paid damages charge to the pay control", () => {
    const application = applicationFixture({
      charges: [{ ...damages, status: "PAID" }],
    })

    expect(damagesCharge(application)).not.toBeNull()
    expect(unpaidDamagesCharge(application)).toBeNull()
  })

  /*
   * The refund is written onto the charge that was paid rather than raised as a
   * second charge (tracker test:575-576), so the row is the hostel fee itself
   * and the status is the branch.
   */
  it("finds the refund in either of its two statuses", () => {
    const due = { ...fee, status: "REFUND_DUE", refundMinor: 12_000_000 }
    const paid = { ...fee, status: "REFUNDED", refundMinor: 6_000_000 }

    expect(
      refundCharge(applicationFixture({ charges: [due] }))?.refundMinor
    ).toBe(12_000_000)
    expect(
      refundCharge(applicationFixture({ charges: [paid] }))?.refundMinor
    ).toBe(6_000_000)
    expect(refundCharge(applicationFixture({ charges: [fee] }))).toBeNull()
  })

  /*
   * The canvas looks this row up by `a.payRef`, which is the HOSTEL payment's
   * reference — so a refunded DAMAGES charge is not the surrender refund, and
   * reading it as one would print the wrong figure in a sentence about a bed.
   */
  it("does not read a refunded damages charge as the surrender refund", () => {
    const refundedDamages = {
      ...damages,
      status: "REFUNDED",
      refundMinor: 3_700_000,
    }

    expect(
      refundCharge(applicationFixture({ charges: [refundedDamages] }))
    ).toBeNull()

    // With both rows present it still picks the hostel fee's own figure.
    const both = applicationFixture({
      charges: [
        refundedDamages,
        { ...fee, status: "REFUND_DUE", refundMinor: 12_000_000 },
      ],
    })

    expect(refundCharge(both)?.refundMinor).toBe(12_000_000)
  })
})

describe("trackerCard — the eight titles", () => {
  const titleFor = (status: string, over = {}) =>
    trackerCard(applicationFixture({ status, ...over })).title

  it("quotes the allocation date on SUBMITTED", () => {
    expect(titleFor("SUBMITTED")).toBe(
      "Application in — allocation runs 19 Oct 2026"
    )
  })

  /*
   * THE POSITION AND NOT THE RANK. Ranks are never renumbered, which is how a
   * card came to read "#3 of 2"; this asserts the card reads the counted place
   * even when the two disagree.
   */
  it("prints the counted position on WAITLISTED, not the ticket number", () => {
    expect(
      titleFor("WAITLISTED", { waitlistPosition: 2, waitlistRank: 3 })
    ).toBe("You're #2 on the waitlist")
  })

  it("draws no title when the position was not counted", () => {
    expect(titleFor("WAITLISTED", { waitlistPosition: null })).toBeNull()
  })

  it("draws the other six as the canvas's literals", () => {
    expect(titleFor("LAPSED")).toBe("Your offer lapsed")
    expect(titleFor("DECLINED")).toBe("You declined your offer")
    expect(titleFor("REVOKED")).toBe("Your offer was withdrawn")
    expect(titleFor("NOT_OFFERED")).toBe("No bed this cycle")
    expect(titleFor("SURRENDERED")).toBe("You gave up your bed")
    expect(titleFor("CHECKED_OUT")).toBe("You've checked out")
  })
})

describe("trackerCard — the eight bodies", () => {
  const bodyFor = (
    status: string,
    over = {},
    appCloseAt: string | null = null
  ) => trackerCard(applicationFixture({ status, ...over }), appCloseAt).body

  it("names the allocation date once applications have closed", () => {
    expect(
      bodyFor("SUBMITTED", { cycle: cycleFixture({ phase: "closed" }) })
    ).toBe(
      "Applications are closed. The allocation runs on 19 Oct 2026 — you'll get a notification either way."
    )
  })

  /*
   * THIS PAIR REPLACES A PIN WHOSE PREMISE WAS WRONG, and the premise is worth
   * recording because the pin was deliberate. It read: "the open branch reads
   * `cy.appClose` and `appCloseAt` is not a field of `application.cycle`. This
   * assertion exists so that a later round cannot fill the sentence from
   * `GET /me/cycle` — a different cycle — and have the suite stay green."
   *
   * The two reads CAN name different cycles, and in this branch they cannot.
   * It is reached only when the application's own cycle is in phase `open`;
   * `open` is in `APPLICANT_LIVE_PHASES`, that tier resolves first in
   * `Cycle::applicantCycle()`, and `CycleService::openApplications()` refuses a
   * second applicant-live cycle under lock. At most one cycle is `open`, so if
   * the application's is, it is the one `/me/cycle` answered. The page already
   * relied on this for `savedNotice`, which quotes the same instant from the
   * same read — withholding here while quoting it there was the contradiction.
   *
   * So the rule is now about whether the CALLER HAS the instant, and both
   * halves are asserted: without it the sentence is still withheld rather than
   * drawn with a hole, and with it the canvas's sentence is drawn.
   */
  it("draws the open body from the applicant cycle's close instant", () => {
    expect(
      bodyFor(
        "SUBMITTED",
        { cycle: cycleFixture({ phase: "open" }) },
        "2026-10-17T12:00:00+01:00"
      )
    ).toBe(
      "You can change your choices until 17 Oct 2026. Nothing is decided until the allocation runs."
    )
  })

  it("withholds the open body when the caller has no close instant", () => {
    expect(
      bodyFor("SUBMITTED", { cycle: cycleFixture({ phase: "open" }) }, null)
    ).toBeNull()
  })

  it("counts the cohort and the hours on WAITLISTED", () => {
    expect(
      bodyFor("WAITLISTED", {
        gender: "F",
        cycle: cycleFixture({ waitlistSize: 15, offerHours: 48 }),
      })
    ).toBe(
      "Out of 15 women waiting. When a bed in one of your halls frees up, it's offered to the next person in line automatically — you'll have 48 hours to pay."
    )
  })

  /*
   * THE GENDERED-VOCABULARY GAP, PINNED. "women" is the only noun the canvas
   * draws for this cohort and it drew it under a women's hall. A men's hall
   * applicant has no drawn sentence, so none is drawn.
   */
  it("draws no WAITLISTED body for a men's hall applicant", () => {
    expect(bodyFor("WAITLISTED", { gender: "M" })).toBeNull()
  })

  it("draws no WAITLISTED body when the cohort was not counted", () => {
    expect(
      bodyFor("WAITLISTED", { cycle: cycleFixture({ waitlistSize: null }) })
    ).toBeNull()
  })

  it("offers the rejoin once on LAPSED, and says so after it is used", () => {
    expect(bodyFor("LAPSED", { rejoined: false })).toBe(
      "It wasn't paid within 48 hours, so the bed went to the next student. You can rejoin the waitlist once."
    )
    expect(bodyFor("LAPSED", { rejoined: true })).toBe(
      "It wasn't paid within 48 hours, so the bed went to the next student. You've already rejoined once this cycle."
    )
  })

  it("draws DECLINED and NOT_OFFERED as literals", () => {
    expect(bodyFor("DECLINED")).toBe(
      "The bed went to the next student on the waitlist. You can't apply again this cycle."
    )
    expect(bodyFor("NOT_OFFERED")).toBe(
      "Your level isn't eligible this cycle. Late requests go to the Student Affairs hall office."
    )
  })

  it("reads the registry's reason off the newest revoking history line", () => {
    expect(
      bodyFor("REVOKED", {
        history: [
          { body: "Offer revoked — the claim was not verified", at: null },
          { body: "Offer revoked — an earlier reason", at: null },
          { body: "Offered — first choice", at: null },
        ],
      })
    ).toBe(
      "The registry withdrew it: the claim was not verified. Contact Student Affairs if this is wrong."
    )
  })

  /*
   * The canvas's own fallback here is `{ text: "" }`, which prints the sentence
   * with its subject missing — "withdrew it: . Contact …". The line is dropped
   * instead, under the rule the resident card is lifted with.
   */
  it("draws no REVOKED body when no history line names the revocation", () => {
    expect(bodyFor("REVOKED", { history: [] })).toBeNull()
  })

  it("says where the refund is on SURRENDERED", () => {
    const due = chargeFixture({ status: "REFUND_DUE", refundMinor: 12_000_000 })
    const paid = chargeFixture({ status: "REFUNDED", refundMinor: 6_000_000 })

    expect(bodyFor("SURRENDERED", { charges: [due] })).toBe(
      "Your refund of ₦120,000 is with the bursary — you'll be told when it's paid."
    )
    expect(bodyFor("SURRENDERED", { charges: [paid] })).toBe(
      "Your refund of ₦60,000 has been paid."
    )
  })

  it("draws no SURRENDERED body without a refund row to read", () => {
    expect(bodyFor("SURRENDERED", { charges: [] })).toBeNull()
  })

  it("itemises the damages on CHECKED_OUT, and thanks a clean room", () => {
    expect(
      bodyFor("CHECKED_OUT", {
        charges: [
          chargeFixture({
            kind: "DAMAGES",
            status: "UNPAID",
            amountMinor: 3_700_000,
            items: ["Ceiling fan", "Door lock & key"],
          }),
        ],
      })
    ).toBe(
      "Damages of ₦37,000 were billed at inspection (Ceiling fan, Door lock & key)."
    )

    expect(bodyFor("CHECKED_OUT", { charges: [] })).toBe(
      "Inspection found no damages. Thank you."
    )
  })
})

describe("trackerCard — the fact grid", () => {
  it("labels both rows as drawn", () => {
    expect(TRACKER_FIELD_LABELS.choices).toBe("Your choices")
    expect(TRACKER_FIELD_LABELS.priority).toBe("Priority")
  })

  it("ranks the hall NAMES, three spaces apart, and flags any-hall", () => {
    expect(trackerCard(applicationFixture({ anyHall: true })).choices).toBe(
      "1. Moremi Hall   2. Fagunwa Hall   · any hall if full"
    )
    expect(trackerCard(applicationFixture({ anyHall: false })).choices).toBe(
      "1. Moremi Hall   2. Fagunwa Hall"
    )
  })

  it("reads all three claim statuses, with the registry's reason", () => {
    const claimFor = (status: string, reason: string | null = null) =>
      trackerCard(
        applicationFixture({
          claim: {
            type: "medical",
            status,
            auto: false,
            note: null,
            document: null,
            reason,
          },
        })
      )

    expect(claimFor("PENDING").claim).toBe(
      "Medical or disability — under review"
    )
    expect(claimFor("PENDING").claimTone).toBe("var(--txt3)")

    expect(claimFor("VERIFIED").claim).toBe("Medical or disability — verified")
    expect(claimFor("VERIFIED").claimTone).toBe("var(--accent)")

    expect(claimFor("REJECTED", "no report was attached").claim).toBe(
      "Medical or disability — not accepted: no report was attached"
    )
    expect(claimFor("REJECTED").claim).toBe(
      "Medical or disability — not accepted"
    )
    expect(claimFor("REJECTED").claimTone).toBe("var(--neg)")
  })

  it("carries the canvas's six priority labels", () => {
    expect(PRIORITY_NAMES).toEqual({
      medical: "Medical or disability",
      final: "Final year",
      fresher: "Fresher",
      intl: "International student",
      sports: "University sports team",
      union: "Student union executive",
    })
  })

  it("reads no claim, and a claim of type none, as the drawn line", () => {
    expect(trackerCard(applicationFixture({ claim: null })).claim).toBe(
      NO_PRIORITY_CLAIM
    )
    expect(
      trackerCard(
        applicationFixture({
          claim: {
            type: "none",
            status: "NONE",
            auto: false,
            note: null,
            document: null,
            reason: null,
          },
        })
      ).claim
    ).toBe("No priority claim")
  })

  it("draws no claim line for a type the canvas has no label for", () => {
    expect(
      trackerCard(
        applicationFixture({
          claim: {
            type: "carer",
            status: "PENDING",
            auto: false,
            note: null,
            document: null,
            reason: null,
          },
        })
      ).claim
    ).toBeNull()
  })
})

describe("trackerCard — the four controls", () => {
  it("names them as drawn", () => {
    expect(TRACKER_BUTTONS).toEqual({
      edit: "Change my choices",
      rejoin: "Rejoin the waitlist",
      payDamages: "Pay damages",
      withdraw: "Withdraw application",
    })
  })

  /*
   * THE TWO GATES WITH A SERVED ANSWER TAKE IT. Both were verified identical to
   * the canvas's own predicates, so the card must read the server's bit and not
   * recompute it — this drives them against a status the canvas's expression
   * would have answered the other way.
   */
  it("takes isEditable and canRejoinWaitlist from the server, not the status", () => {
    const served = trackerCard(
      applicationFixture({
        status: "LAPSED",
        isEditable: true,
        canRejoinWaitlist: true,
      })
    )

    expect(served.editOn).toBe(true)
    expect(served.rejoinOn).toBe(true)

    const refused = trackerCard(
      applicationFixture({
        status: "SUBMITTED",
        isEditable: false,
        canRejoinWaitlist: false,
        cycle: cycleFixture({ phase: "open" }),
      })
    )

    expect(refused.editOn).toBe(false)
    expect(refused.rejoinOn).toBe(false)
  })

  it("shows withdraw on the canvas's two statuses only", () => {
    for (const status of ["SUBMITTED", "WAITLISTED"]) {
      expect(trackerCard(applicationFixture({ status })).withdrawOn).toBe(true)
    }

    for (const status of [
      "LAPSED",
      "DECLINED",
      "REVOKED",
      "NOT_OFFERED",
      "SURRENDERED",
      "CHECKED_OUT",
    ]) {
      expect(trackerCard(applicationFixture({ status })).withdrawOn).toBe(false)
    }
  })

  it("offers the damages charge and its place, on CHECKED_OUT only", () => {
    const charges = [
      chargeFixture({
        kind: "DAMAGES",
        status: "UNPAID",
        amountMinor: 3_700_000,
        place: "Moremi Hall A104",
      }),
    ]

    expect(
      trackerCard(applicationFixture({ status: "CHECKED_OUT", charges }))
        .damages
    ).toEqual({ amountMinor: 3_700_000, what: "Damages · Moremi Hall A104" })

    expect(
      trackerCard(applicationFixture({ status: "SURRENDERED", charges }))
        .damages
    ).toBeNull()

    expect(
      trackerCard(applicationFixture({ status: "CHECKED_OUT", charges: [] }))
        .damages
    ).toBeNull()
  })
})

describe("withdrawDialogSub", () => {
  it("names the waitlist place that is lost", () => {
    expect(withdrawDialogSub("WAITLISTED", "open")).toBe(
      "You leave the waitlist and lose your place in it."
    )
  })

  it("says re-applying is closed once the phase has moved on", () => {
    expect(withdrawDialogSub("SUBMITTED", "closed")).toBe(
      "Applications are closed — you won't be able to apply again this cycle."
    )
    expect(withdrawDialogSub("SUBMITTED", null)).toBe(
      "Applications are closed — you won't be able to apply again this cycle."
    )
  })

  /* The third branch reads `cy.appClose`, which this read does not serve. */
  it("draws no sub while applications are open", () => {
    expect(withdrawDialogSub("SUBMITTED", "open")).toBeNull()
  })
})

describe("the notices", () => {
  it("are the canvas's own words", () => {
    expect(TRACKER_NOTICES.rejoinedWaitlist).toBe(
      "You're back on the waitlist — at the end of the line"
    )
    expect(TRACKER_NOTICES.applicationWithdrawn).toBe("Application withdrawn")
    expect(TRACKER_NOTICES.offerDeclined).toBe("Offer declined")
    expect(TRACKER_NOTICES.slipDownloaded).toBe("Allocation slip downloaded")
    expect(TRACKER_NOTICES.bedGivenUp("₦120,000")).toBe(
      "Bed given up — refund of ₦120,000 requested"
    )
  })
})
