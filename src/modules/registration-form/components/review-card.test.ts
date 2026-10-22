import { describe, expect, it } from "vitest"

import {
  CONSENT_CHIP,
  REVIEW_HEADING,
  consentRow,
  reviewDescription,
  selectedField,
} from "@/modules/registration-form/components/review-card"
import type {
  RegistrationDraft,
  RegistrationField,
} from "@/modules/registration-form/types"

const field = (id: number, over: Partial<RegistrationField> = {}) =>
  ({
    id,
    position: 1,
    type: "text",
    label: `Field ${id}`,
    help: null,
    required: false,
    locked: null,
    lockedBadge: null,
    lockedReason: null,
    optionsPinned: false,
    condition: null,
    ...over,
  }) as RegistrationField

const draftWith = (over: Partial<RegistrationDraft> = {}) =>
  ({
    slug: "kasu",
    short: "KASU",
    steps: [
      {
        id: 1,
        position: 1,
        title: "About you",
        description: null,
        editable: true,
        fields: [field(11), field(12)],
      },
      {
        id: 2,
        position: 2,
        title: "Education",
        description: null,
        editable: true,
        fields: [field(20)],
      },
    ],
    consent: field(99, {
      type: "consent",
      label: "I confirm the information I've given is true.",
      locked: "consent",
      lockedBadge: "LOCKED",
    }),
    ...over,
  }) as unknown as RegistrationDraft

describe("reviewDescription", () => {
  it("puts the school's short name in the contract clause", () => {
    expect(reviewDescription(draftWith())).toContain(
      "KASU's published contract"
    )
  })

  it("opens with the canvas's own words", () => {
    expect(reviewDescription(draftWith())).toMatch(
      /^Built for you, always the last step: /
    )
  })

  it("names the four dimensions the fees are worked out from", () => {
    const said = reviewDescription(draftWith()) ?? ""

    /* The same four the fee contract prices against, and the same four
     * locked fields the inspector badges as USED FOR FEES. */
    for (const named of [
      "state of origin",
      "faculty",
      "level",
      "programme type",
    ]) {
      expect(said).toContain(named)
    }
  })

  it("ends by pointing at the consent row below it", () => {
    expect(reviewDescription(draftWith())).toMatch(/the consent below\.$/)
  })

  it("says nothing rather than leaving a gap where the school goes", () => {
    expect(reviewDescription(draftWith({ short: "" }))).toBeNull()
    expect(reviewDescription(undefined)).toBeNull()
  })

  it("heads the card with the same words as the strip row", () => {
    expect(REVIEW_HEADING).toBe("Review & submit")
    expect(CONSENT_CHIP).toBe("Consent")
  })
})

describe("consentRow", () => {
  it("carries the agreement the student ticks as its label", () => {
    expect(consentRow(draftWith(), null)?.label).toBe(
      "I confirm the information I've given is true."
    )
  })

  it("carries the consent field's own id", () => {
    /* 99, not any step field's id — pressing the row must select consent. */
    expect(consentRow(draftWith(), null)?.id).toBe(99)
  })

  it("is unselected while the panel is on something else", () => {
    expect(consentRow(draftWith(), 11)?.selected).toBe(false)
  })

  it("is selected when the panel is on it", () => {
    expect(consentRow(draftWith(), 99)?.selected).toBe(true)
  })

  it("is null on a form that has lost its consent field", () => {
    /* A real state: the snapshot sends `consent: null`, and the checklist
     * reports it as a missing locked field. */
    expect(consentRow(draftWith({ consent: null }), null)).toBeNull()
    expect(consentRow(undefined, null)).toBeNull()
  })
})

describe("selectedField", () => {
  it("finds a field in the first step", () => {
    expect(selectedField(draftWith(), 11)?.id).toBe(11)
  })

  it("finds a field in a later step, not only the first", () => {
    /* Two steps with different fields: a lookup over one step answers
     * undefined here. */
    expect(selectedField(draftWith(), 20)?.id).toBe(20)
  })

  /**
   * THE CONSENT LOOKUP IS WHY THIS FUNCTION EXISTS. The screen resolved the
   * selection out of the chosen step's fields alone, so the consent id — which
   * only the review card sets — found nothing and the panel stayed empty.
   */
  it("finds the consent box, which is in no step", () => {
    const got = selectedField(draftWith(), 99)

    expect(got?.id).toBe(99)
    expect(got?.locked).toBe("consent")
    /* And it really is outside the steps, so a step-only lookup would miss. */
    expect(
      draftWith()
        .steps.flatMap((step) => step.fields)
        .map((f) => f.id)
    ).not.toContain(99)
  })

  it("answers undefined with nothing selected", () => {
    expect(selectedField(draftWith(), null)).toBeUndefined()
  })

  it("answers undefined for an id the form does not hold", () => {
    expect(selectedField(draftWith(), 404)).toBeUndefined()
  })

  it("answers undefined for the consent id on a form with no consent", () => {
    expect(selectedField(draftWith({ consent: null }), 99)).toBeUndefined()
  })

  it("prefers a step field over the consent box on an id clash", () => {
    /* Ids are unique in the table, so this cannot arise from the server —
     * it pins the order so a malformed payload cannot make the panel open on
     * a field the strip is not showing. */
    const odd = draftWith({
      consent: field(11, {
        type: "consent",
        label: "Agreement",
        locked: "consent",
      }),
    })

    expect(selectedField(odd, 11)?.type).toBe("text")
  })
})
