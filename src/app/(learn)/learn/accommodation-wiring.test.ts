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

describe("the four reads", () => {
  it("are asked for when the view opens, not on every page load", () => {
    // Every path in this tree is behind `feature:accommodation`, so at a
    // school without the module these would be four 403s per student per load,
    // on screens they are not looking at.
    expect(PAGE).toContain('const accOn = signedIn && view === "acc"')

    for (const read of [
      "myAccommodationQueryOptions.application()",
      "myAccommodationQueryOptions.residency()",
      "myAccommodationQueryOptions.repairs()",
      "myAccommodationQueryOptions.requests()",
    ]) {
      expect(PAGE).toContain(read)
    }

    expect(PAGE.match(/enabled: accOn,/g)).toHaveLength(4)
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

  it("takes the first refusal any of the four reads carried", () => {
    for (const source of [
      "accApplicationQuery.error",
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

describe("the three dialogs", () => {
  it("are mounted from the branch, one at a time", () => {
    expect(PAGE).toContain('accDialog === "repair" && (')
    expect(PAGE).toContain('accDialog === "roomChange" && (')
    expect(PAGE).toContain('accDialog === "checkOut" && (')
  })

  it("name the bed from the residency's own server-composed label", () => {
    expect(PAGE).toContain(
      'bedLabel={accResidencyQuery.data?.place?.label ?? ""}'
    )
  })

  it("carry the server's refusal, so a typed reason survives it", () => {
    expect(PAGE.match(/refusal=\{accRefusal\}/g)).toHaveLength(3)
  })
})
