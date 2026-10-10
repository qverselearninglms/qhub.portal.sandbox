import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

/**
 * Where the student page wires the Accommodation view.
 *
 * A SECONDARY CHECK, like its sibling `module-gate.test.ts`: what each piece
 * ANSWERS is tested by calling it, in the data modules' own suites and in the
 * components' render tests. What a scan of the page adds is that the page
 * reaches for each piece at all — a read enabled on the wrong condition, a
 * notice composed inline instead of lifted, or a gate branch that can draw
 * twice are all invisible to a unit test of the parts.
 */

const PAGE = readFileSync(
  path.join(process.cwd(), "src/app/(learn)/learn/page.tsx"),
  "utf8"
)

describe("the six reads", () => {
  it("are asked for when the view opens, not on every page load", () => {
    // Every path in this tree is behind `feature:accommodation`, so at a
    // school without the module these would be six 403s per student per load,
    // on screens they are not looking at.
    expect(PAGE).toContain('const accOn = signedIn && view === "acc"')

    for (const read of [
      "myAccommodationQueryOptions.application()",
      // The two the no-application states need: the APPLICANT cycle and the
      // applicant hall catalogue. Neither is reachable off
      // `/me/application`, which answers null for the student they are for.
      "myAccommodationQueryOptions.cycle()",
      "myAccommodationQueryOptions.halls()",
      "myAccommodationQueryOptions.residency()",
      "myAccommodationQueryOptions.repairs()",
      "myAccommodationQueryOptions.requests()",
    ]) {
      expect(PAGE).toContain(read)
    }

    // The count, so a seventh read added on `signedIn` instead of `accOn` is
    // caught rather than merely present.
    expect(PAGE.match(/enabled: accOn,/g)).toHaveLength(6)
  })
})

describe("the gated state", () => {
  it("renders the server's own sentence, through the one reader of that envelope", () => {
    expect(PAGE).toContain("accommodationGateNotice(refusal,")
    expect(PAGE).toContain("<ModuleNotEnabled notice={gate} />")
  })

  it("cannot draw at the same time as the flag-off card, NOR BEFORE EITHER IS KNOWN", () => {
    /*
     * Both branches are real and different — one answers a definite OFF on a
     * three-minute-stale flag read, the other answers the API refusing a
     * module the flag said was on — but two cards on one screen reads as two
     * problems.
     *
     * AND THE NEGATION IS NOT THE OTHER HALF. `!learnShowsNotEnabled` was the
     * condition here, and it is false while the flag state is "unknown", so
     * the module drew before anybody knew whether this school had it. The
     * positive gate requires a definite "on" AND the built surface.
     */
    expect(PAGE).toContain("learnViewOpens(view, flags) &&")
    expect(PAGE).not.toContain("!learnShowsNotEnabled(view, flags) &&")
  })

  it("takes the first refusal any of the six reads carried", () => {
    for (const source of [
      "accApplicationQuery.error",
      "accCycleQuery.error",
      "accHallsQuery.error",
      "accResidencyQuery.error",
      "accRepairsQuery.error",
      "accRequestsQuery.error",
    ]) {
      expect(PAGE).toContain(source)
    }
  })

  it("sits behind the same overlay gate as every other view", () => {
    expect(PAGE).toContain('overlay === null &&\n        view === "acc" &&')
  })
})

describe("the six acts", () => {
  it("each call the resident's own client and nothing else", () => {
    for (const call of [
      "myAccommodationApi.recordCondition(items)",
      "myAccommodationApi.reportRepair(body)",
      "myAccommodationApi.confirmRepair(id)",
      "myAccommodationApi.reopenRepair(id)",
      "myAccommodationApi.requestRoomChange(body)",
      "myAccommodationApi.requestCheckOut(body)",
    ]) {
      expect(PAGE).toContain(call)
    }
  })

  it("re-reads the repair list after a condition report, because a dispute raises one", () => {
    expect(PAGE).toContain(
      "// A dispute RAISES a repair, so the list that draws it has to be re-read."
    )
    expect(PAGE).toContain("void accRepairsQuery.refetch()")
  })

  it("acknowledges each one with the canvas's own notify string", () => {
    for (const notice of [
      "ACC_NOTICES.conditionConfirmed",
      "ACC_NOTICES.conditionDisputed",
      "ACC_NOTICES.repairReported",
      "ACC_NOTICES.repairClosed(repair.reference)",
      "ACC_NOTICES.repairReopened(repair.reference)",
      "ACC_NOTICES.roomChangeRequested",
      "ACC_NOTICES.checkOutRequested",
    ]) {
      expect(PAGE).toContain(notice)
    }
  })

  it("puts those acknowledgements on the bell, which is this shell's only channel", () => {
    // There is no toast on these surfaces: `sonner` belongs to the legacy app.
    expect(PAGE).toContain(
      'setLocalNotices((all) => [{ text, when: "Just now" }'
    )
    expect(PAGE).not.toContain('from "sonner"')
  })

  it("reads a refusal's words off the server and NEVER composes one", () => {
    /*
     * This used to assert `errorMessage(e, fallback)` — which reads the
     * server's words first and then falls back to a sentence the CALLER wrote.
     * Five were written here, one per act, and the canvas draws no failure
     * state for any of them. `serverWords` has no fallback slot, so there is
     * nowhere for an authored sentence to sit.
     */
    expect(PAGE).toContain("const said = serverWords(e)")
    expect(PAGE).not.toContain("errorMessage(e, fallback)")

    // And none of the five is anywhere in the page any more.
    for (const invented of [
      "That could not be recorded just now",
      "That repair could not be sent just now",
      "That could not be closed just now",
      "That could not be reopened just now",
      "That request could not be sent just now",
    ]) {
      expect(PAGE).not.toContain(invented)
    }
  })

  it("says nothing at all when the refusal carried no words", () => {
    // The alternative is one invented sentence instead of five, which is the
    // same rule broken once. The missing generic failure state is a reported
    // design gap.
    expect(PAGE).toContain("if (said === null) return")
    expect(PAGE).toContain("if (said !== null) accNotice(said)")
  })
})

describe("the seven dialogs", () => {
  it("are mounted from the branch, one at a time", () => {
    expect(PAGE).toContain('accDialog === "repair" && (')
    expect(PAGE).toContain('accDialog === "roomChange" && (')
    expect(PAGE).toContain('accDialog === "checkOut" && (')
    expect(PAGE).toContain('accDialog === "decline" && (')
    expect(PAGE).toContain('accDialog === "withdraw" && (')
    expect(PAGE).toContain(
      'accDialog === "giveUp" && application !== null && ('
    )
    expect(PAGE).toContain('accDialog === "pay" &&')
  })

  it("name the bed from the residency's own server-composed label", () => {
    expect(PAGE).toContain(
      'bedLabel={accResidencyQuery.data?.place?.label ?? ""}'
    )
  })

  it("carry the server's refusal, so a typed reason survives it", () => {
    // One per dialog. Each of the seven keeps the student's typed reason on
    // screen with the server's own sentence beside it, rather than closing on
    // a refusal and throwing the reason away.
    expect(PAGE.match(/refusal=\{accRefusal\}/g)).toHaveLength(7)
  })
})

describe("the seven states", () => {
  it("are selected by the named predicate and not by a condition inlined here", () => {
    /*
     * The selection itself is asserted by CALLING it, in
     * `accommodationScreen.test.ts`. What a scan adds is that the page reaches
     * for that function at all: a second copy of the condition written inline
     * here would pass every one of those unit tests while drawing the wrong
     * card.
     */
    expect(PAGE).toContain("const screen = accommodationScreen({")
    expect(PAGE).toContain("draftOpen: accFormOpen,")
    expect(PAGE).toContain("screen={screen}")
  })

  it("reads the applicant cycle for the form and the no-application states", () => {
    // `cycle: cycleRead?.cycle ?? null` — the APPLICANT cycle. Anything drawn
    // beside an application reads `application.cycle` inside its own model,
    // because the two reads can be different rows (controller:745-757).
    expect(PAGE).toContain("cycle: cycleRead?.cycle ?? null,")
  })

  it("holds the form's draft locally, as the canvas holds S.form", () => {
    expect(PAGE).toContain(
      "const [accFormOpen, setAccFormOpen] = useState(false)"
    )
    expect(PAGE).toContain("useState<FormDraft>(EMPTY_DRAFT)")

    // Cancel clears the flag and the step and NOT the draft (js:713).
    expect(PAGE).toContain("const accCloseForm = () => {")
  })

  it("seeds the draft from the application when the tracker opens the form", () => {
    expect(PAGE).toContain("setAccFormDraft(seedFromApplication(application))")
  })

  it("takes the PUT for a SUBMITTED application and the POST otherwise", () => {
    expect(PAGE).toContain("myAccommodationApi.edit(editBody(accFormDraft))")
    expect(PAGE).toContain(
      "myAccommodationApi.submit(submitBody(accFormDraft))"
    )
  })

  it("calls each new act on the student's own client", () => {
    for (const call of [
      "myAccommodationApi.withdraw()",
      "myAccommodationApi.rejoinWaitlist()",
      "myAccommodationApi.declineOffer()",
      "myAccommodationApi.giveUpBed()",
      "myAccommodationApi.acceptOffer(method)",
    ]) {
      expect(PAGE).toContain(call)
    }
  })

  it("lifts every new acknowledgement rather than writing one here", () => {
    for (const notice of [
      "TRACKER_NOTICES.applicationWithdrawn",
      "TRACKER_NOTICES.rejoinedWaitlist",
      "TRACKER_NOTICES.offerDeclined",
      "TRACKER_NOTICES.bedGivenUp(",
      "submittedNotice(",
      "savedNotice(",
    ]) {
      expect(PAGE).toContain(notice)
    }
  })

  it("drops a notice whose own cycle date is not served", () => {
    // `submittedNotice` and `savedNotice` answer null for a missing date, and
    // the bell takes a sentence — so the null is dropped rather than rendered
    // as "allocation runs " with nothing after it.
    expect(PAGE).toContain("if (text !== null) accNotice(text)")
  })

  it("wires NOTHING to the two refused controls", () => {
    /*
     * "Pay damages" has no route that pays a damages charge, and the only pay
     * route bills the hostel fee — so this must not reach for it. The slip's
     * download takes no handler at all. Both are asserted as ABSENCES, which
     * is the only shape a refused control has.
     */
    expect(PAGE).not.toContain("payDamages={() => void accAcceptOffer")
    expect(PAGE).not.toContain("onDownload=")
  })

  it("keys the pay dialog's paused box on the server's own code", () => {
    // B80 #2: GATEWAY_NOT_CONFIGURED is the paused box and every other refusal
    // is the declined-payment box. The code is imported, never retyped.
    expect(PAGE).toContain(
      "errorCode(accAcceptOffer.error) === GATEWAY_NOT_CONFIGURED"
    )
  })
})
