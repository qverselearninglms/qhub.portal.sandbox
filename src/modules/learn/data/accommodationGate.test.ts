import { describe, expect, it } from "vitest"

import {
  FEATURE_REFUSAL_CODES,
  accommodationGateNotice,
  featureRefusalCode,
  featureRefusalFeature,
} from "@/modules/learn/data/accommodationGate"
import { learnModuleNotice } from "@/modules/learn/data/moduleGate"

/**
 * B81 #5 on the student side: the three codes, and the one card all of them
 * draw.
 *
 * The ruling's clause this suite exists for is "the server sends `message` and
 * clients render it verbatim […] clients never compose their own." So the
 * assertions below are not that the heading is SOME sentence about the module
 * — they are that it is the exact bytes the server sent, including the three
 * different sentences the three codes carry.
 */

/**
 * What `apiClient` hands a caller for a refused request: the whole body on
 * `.data`, the status on `.status`. The envelope lives at `data.error`.
 */
const refusal = (error: Record<string, unknown>) => ({
  status: 403,
  message: "Forbidden",
  data: { error },
})

const DISABLED = refusal({
  code: "FEATURE_DISABLED",
  feature: "accommodation",
  label: "Accommodation & hostels",
  requires: [],
  message: "Accommodation & hostels isn't enabled for University of Lagos.",
})

const DEPENDENCY_OFF = refusal({
  code: "FEATURE_DEPENDENCY_OFF",
  feature: "accommodation",
  label: "Accommodation & hostels",
  requires: ["payments"],
  message: "Accommodation & hostels needs Fee payments on first.",
})

const NOT_RELEASED = refusal({
  code: "FEATURE_NOT_RELEASED",
  feature: "accommodation",
  label: "Accommodation & hostels",
  requires: [],
  message: "Accommodation & hostels is on its way — it isn't available yet.",
})

describe("which refusals are feature refusals", () => {
  it("names the three the middleware answers with", () => {
    expect([...FEATURE_REFUSAL_CODES]).toEqual([
      "FEATURE_DISABLED",
      "FEATURE_DEPENDENCY_OFF",
      "FEATURE_NOT_RELEASED",
    ])
  })

  it("reads each one off the typed envelope", () => {
    expect(featureRefusalCode(DISABLED)).toBe("FEATURE_DISABLED")
    expect(featureRefusalCode(DEPENDENCY_OFF)).toBe("FEATURE_DEPENDENCY_OFF")
    expect(featureRefusalCode(NOT_RELEASED)).toBe("FEATURE_NOT_RELEASED")
  })

  it("is not fooled by a 403 that is a permission refusal", () => {
    expect(
      featureRefusalCode(refusal({ code: "PERMISSION_DENIED", message: "No." }))
    ).toBeNull()
  })

  it("answers null for a failure that carried no envelope at all", () => {
    expect(featureRefusalCode(null)).toBeNull()
    expect(featureRefusalCode(undefined)).toBeNull()
    expect(featureRefusalCode(new Error("Network Error"))).toBeNull()
    expect(
      featureRefusalCode({ status: 500, data: { message: "Server error" } })
    ).toBeNull()
  })

  it("reads the module the refusal was about, which the client keys its copy on", () => {
    expect(featureRefusalFeature(DISABLED)).toBe("accommodation")
    expect(
      featureRefusalFeature(refusal({ code: "FEATURE_DISABLED" }))
    ).toBeNull()
  })
})

describe("the card a refusal draws", () => {
  it("makes the server's sentence the heading, byte for byte", () => {
    expect(
      accommodationGateNotice(DISABLED, "University of Lagos")?.heading
    ).toBe("Accommodation & hostels isn't enabled for University of Lagos.")
  })

  it("renders the dependency sentence verbatim rather than an isn't-enabled one", () => {
    expect(
      accommodationGateNotice(DEPENDENCY_OFF, "University of Lagos")?.heading
    ).toBe("Accommodation & hostels needs Fee payments on first.")
  })

  it("renders the on-its-way sentence verbatim, in the same card", () => {
    const notice = accommodationGateNotice(NOT_RELEASED, "University of Lagos")

    expect(notice?.heading).toBe(
      "Accommodation & hostels is on its way — it isn't available yet."
    )
    // The same card, not a second one: it carries the same body, and the
    // student card has no action to suppress in the first place.
    expect(notice?.body).toBe(
      accommodationGateNotice(DISABLED, "University of Lagos")?.body
    )
  })

  it("composes no heading of its own — every one of the three is the server's", () => {
    for (const error of [DISABLED, DEPENDENCY_OFF, NOT_RELEASED]) {
      const envelope = (error.data.error as { message: string }).message

      expect(
        accommodationGateNotice(error, "University of Lagos")?.heading
      ).toBe(envelope)
    }
  })

  it("keeps the drawn body, read from the one copy of it", () => {
    expect(accommodationGateNotice(DISABLED, "University of Lagos")?.body).toBe(
      learnModuleNotice("acc", "University of Lagos")?.body
    )
    expect(accommodationGateNotice(DISABLED, "University of Lagos")?.body).toBe(
      "University of Lagos hasn't switched on hostel applications in Qverse. For a bed this session, go to the Student Affairs hall office."
    )
  })

  it("draws nothing for a failure that is not one of the three", () => {
    expect(
      accommodationGateNotice({ status: 500 }, "University of Lagos")
    ).toBeNull()
    expect(accommodationGateNotice(undefined, "University of Lagos")).toBeNull()
  })

  it("draws nothing for another module's feature refusal", () => {
    expect(
      accommodationGateNotice(
        refusal({
          code: "FEATURE_DISABLED",
          feature: "payments",
          message: "Fee payments isn't enabled for University of Lagos.",
        }),
        "University of Lagos"
      )
    ).toBeNull()
  })

  it("draws nothing when the envelope carried no sentence, rather than a stand-in", () => {
    expect(
      accommodationGateNotice(
        refusal({ code: "FEATURE_DISABLED", feature: "accommodation" }),
        "University of Lagos"
      )
    ).toBeNull()

    expect(
      accommodationGateNotice(
        refusal({
          code: "FEATURE_DISABLED",
          feature: "accommodation",
          message: "",
        }),
        "University of Lagos"
      )
    ).toBeNull()
  })

  it("draws nothing before the host has resolved to a school", () => {
    expect(accommodationGateNotice(DISABLED, "")).toBeNull()
  })
})
