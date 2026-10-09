import { describe, expect, it } from "vitest"

import {
  accommodationPortalGateNotice,
  firstFeatureRefusal,
} from "@/modules/portal/data/accommodationGate"

/**
 * The admin card for a module the API has just refused (B81 #5, B82 #1).
 *
 * The ruling is narrow and it is what this file proves: the server sends
 * `message` and the client renders it VERBATIM as the heading, never composing
 * one — and FEATURE_NOT_RELEASED draws the same card with no support-ticket
 * action.
 */

const SCHOOL = "University of Lagos"

/**
 * What `apiClient` hands a caller for a refused request: the whole body on
 * `.data`, the status on `.status`. The envelope lives at `data.error` — the
 * same fixture shape the student-side suite uses.
 */
const refusal = (error: Record<string, unknown>): unknown => ({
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

describe("the heading is the server's sentence", () => {
  it("renders FEATURE_DISABLED's message verbatim", () => {
    expect(accommodationPortalGateNotice(DISABLED, SCHOOL)?.heading).toBe(
      "Accommodation & hostels isn't enabled for University of Lagos."
    )
  })

  it("renders the dependency sentence verbatim, not an isn't-enabled one", () => {
    expect(accommodationPortalGateNotice(DEPENDENCY_OFF, SCHOOL)?.heading).toBe(
      "Accommodation & hostels needs Fee payments on first."
    )
  })

  it("renders the not-released sentence verbatim", () => {
    expect(accommodationPortalGateNotice(NOT_RELEASED, SCHOOL)?.heading).toBe(
      "Accommodation & hostels is on its way — it isn't available yet."
    )
  })

  /*
   * The point of the ruling: no code path here builds a heading, so a client
   * sentence can never stand where the server's belongs.
   */
  it("composes nothing when the envelope carried no message", () => {
    const silent = refusal({
      code: "FEATURE_DISABLED",
      feature: "accommodation",
    })

    expect(accommodationPortalGateNotice(silent, SCHOOL)).toBeNull()
  })

  it("composes nothing for an empty message", () => {
    const empty = refusal({
      code: "FEATURE_DISABLED",
      feature: "accommodation",
      message: "",
    })

    expect(accommodationPortalGateNotice(empty, SCHOOL)).toBeNull()
  })
})

describe("the body and the action stay the client's", () => {
  it("keeps the drawn second paragraph, curly quotes and all", () => {
    expect(accommodationPortalGateNotice(DISABLED, SCHOOL)?.body).toBe(
      "Qverse switches modules on when your institution asks for them. " +
        "Raise a support ticket naming “Accommodation & hostels” — halls, " +
        "applications and allocation appear here as soon as it's on."
    )
  })

  it("keeps the drawn support ticket on FEATURE_DISABLED", () => {
    expect(accommodationPortalGateNotice(DISABLED, SCHOOL)?.cta).toEqual({
      label: "Raise a support ticket",
      ticket: {
        subject: "Enable Accommodation & hostels",
        body: "Please switch on the Accommodation & hostels module for University of Lagos (it needs Fee payments on).",
      },
    })
  })

  it("keeps it on FEATURE_DEPENDENCY_OFF too", () => {
    expect(
      accommodationPortalGateNotice(DEPENDENCY_OFF, SCHOOL)?.cta?.label
    ).toBe("Raise a support ticket")
  })

  /*
   * B82 #1: FEATURE_NOT_RELEASED renders "in the same isn't-enabled card (no
   * new card), without the support-ticket action". `cta: null` is the drawn
   * Instalments variant of the same card, so nothing new is invented for it.
   */
  it("drops the ticket on FEATURE_NOT_RELEASED, as B82 #1 asks", () => {
    const notice = accommodationPortalGateNotice(NOT_RELEASED, SCHOOL)

    expect(notice?.cta).toBeNull()
    // Same card: the body is unchanged.
    expect(notice?.body).toBe(
      accommodationPortalGateNotice(DISABLED, SCHOOL)?.body
    )
  })
})

describe("what is not a claim about this school", () => {
  it("draws nothing for a failure that is not a feature refusal", () => {
    expect(
      accommodationPortalGateNotice(
        refusal({ code: "PERMISSION_DENIED" }),
        SCHOOL
      )
    ).toBeNull()
    expect(
      accommodationPortalGateNotice(new Error("socket hang up"), SCHOOL)
    ).toBeNull()
    expect(accommodationPortalGateNotice(null, SCHOOL)).toBeNull()
  })

  it("draws nothing for a refusal about another module", () => {
    const payments = refusal({
      code: "FEATURE_DISABLED",
      feature: "payments",
      message: "Fee payments isn't enabled for University of Lagos.",
    })

    expect(accommodationPortalGateNotice(payments, SCHOOL)).toBeNull()
  })

  it("draws nothing on a host where no school resolved", () => {
    expect(accommodationPortalGateNotice(DISABLED, "")).toBeNull()
  })
})

describe("which of several refused reads speaks", () => {
  it("takes the first refusal carrying the envelope", () => {
    expect(firstFeatureRefusal([null, undefined, DISABLED])).toBe(DISABLED)
  })

  it("ignores an ordinary failure sitting beside one", () => {
    expect(firstFeatureRefusal([new Error("timeout"), NOT_RELEASED])).toBe(
      NOT_RELEASED
    )
  })

  it("answers null when nothing refused for a feature reason", () => {
    expect(firstFeatureRefusal([null, undefined])).toBeNull()
    expect(firstFeatureRefusal([new Error("timeout")])).toBeNull()
  })
})
