import { describe, expect, it } from "vitest"

import {
  REFUSAL_FALLBACK,
  RANGE_INVERTED,
  attributeSentence,
  rangeInverted,
  refusalSentence,
  stepRefusalSentence,
} from "@/modules/registration-form/components/refusal-copy"
import type { RegistrationDraft } from "@/modules/registration-form/types"

/**
 * THE BUILDER'S REFUSAL COPY — B110.
 *
 * THE DRAFT BELOW CARRIES TWO LOCKED FIELDS WITH DIFFERENT QUESTIONS, one of
 * them RENAMED away from its seeded default, and a `short` that is a distinct
 * string from both. Each of those three is a dimension a wrong composition
 * reads: the wrong field's label, the seeded label instead of the row's, and
 * the school's name interpolated into the one sentence B110 writes without
 * it.
 */
const field = (id: number, label: string, locked: string | null = null) => ({
  id,
  position: id,
  type: "text",
  label,
  help: null,
  required: true,
  locked,
  lockedBadge: locked === null ? null : "LOCKED",
  lockedReason: null,
  optionsPinned: false,
  condition: null,
})

const DRAFT = {
  slug: "kasu",
  school: "Kaduna State University",
  short: "KASU",
  brand: {
    color: "#000",
    logo: null,
    title: "",
    welcome: "",
    helpEmail: "",
  },
  settings: {
    session: "2026/2027",
    opensOn: null,
    closesOn: null,
    lateUntil: null,
    matricPattern: "",
    matricExample: "",
    admissionCheck: true,
    oneSubmissionPerMatric: true,
    indigeneState: "Kaduna",
    afterSubmitMessage: "",
  },
  steps: [
    {
      id: 1,
      position: 1,
      title: "About you",
      description: null,
      editable: true,
      fields: [
        /* Renamed: the seed calls this one "Matric number". */
        field(11, "Your admission number", "matric"),
        field(12, "Surname", "surname"),
      ],
    },
  ],
  consent: field(
    99,
    "I confirm the information I've given is true.",
    "consent"
  ),
  footer: { notice: "" },
} as unknown as RegistrationDraft

/** A refusal as `refuseRule()` builds it: `{ error: { code, …operands } }`. */
const refused = (code: string, operands: Record<string, unknown> = {}) => ({
  status: 422,
  data: { error: { code, ...operands } },
})

/** A Laravel validation failure, which carries no code. */
const invalid = (keys: Record<string, string[]>) => ({
  status: 422,
  data: { message: "The given data was invalid.", errors: keys },
})

describe("refusalSentence", () => {
  /**
   * B219 §28 — THE PUBLISH REFUSAL.
   *
   * The count is the ENVELOPE's `blocks` length, not a number recomputed from
   * the reader's own checklist, so these cases vary the array and not a
   * count field: two sources for one figure is how the toast comes to
   * disagree with the list on screen.
   */
  it("counts the blocking items and points at the drawn heading", () => {
    expect(
      refusalSentence(
        refused("PUBLISH_BLOCKED", { blocks: ["fees", "consent", "steps"] }),
        DRAFT
      )
    ).toBe(
      "This form can't be published yet. Fix the 3 items under Before publishing."
    )
  })

  it("says item, not items, for a single block", () => {
    expect(
      refusalSentence(refused("PUBLISH_BLOCKED", { blocks: ["fees"] }), DRAFT)
    ).toBe(
      "This form can't be published yet. Fix the 1 item under Before publishing."
    )
  })

  /*
   * A REFUSAL WITH NOTHING TO FIX FALLS BACK. "Fix the 0 items" would tell
   * somebody to fix nothing while refusing their publish, which is worse than
   * the generic line — so an empty or missing array is not worded.
   */
  it("falls back when the envelope carries no blocking list", () => {
    expect(
      refusalSentence(refused("PUBLISH_BLOCKED", { blocks: [] }), DRAFT)
    ).toBe(REFUSAL_FALLBACK)

    expect(refusalSentence(refused("PUBLISH_BLOCKED"), DRAFT)).toBe(
      REFUSAL_FALLBACK
    )
  })

  it("names the field by the question it now asks, not its seeded default", () => {
    expect(
      refusalSentence(
        refused("LOCKED_FIELD_CANNOT_BE_OPTIONAL", {
          fieldId: 11,
          lockedField: "matric",
        }),
        DRAFT
      )
    ).toBe(
      "Your admission number is required on every KASU form, so it can't be made optional."
    )
  })

  it("names the field the refusal was about and not another", () => {
    /* The same code, the other field — two labels that differ. */
    expect(
      refusalSentence(
        refused("LOCKED_FIELD_CANNOT_BE_OPTIONAL", { fieldId: 12 }),
        DRAFT
      )
    ).toContain("Surname is required")
  })

  it("says a locked field cannot depend on another answer", () => {
    expect(
      refusalSentence(
        refused("LOCKED_FIELD_CANNOT_BE_CONDITIONAL", { fieldId: 12 }),
        DRAFT
      )
    ).toBe(
      "Surname is asked of every student, so it can't depend on another answer."
    )
  })

  it("leaves the school out of the removal sentence, as B110 words it", () => {
    const said = refusalSentence(
      refused("LOCKED_FIELD_CANNOT_BE_REMOVED", { fieldId: 12 }),
      DRAFT
    )

    expect(said).toBe(
      "Surname is required on every form, so it can't be removed."
    )
    /* "KASU" appears in the optional sentence and must not appear here. */
    expect(said).not.toContain("KASU")
  })

  it("sends the registrar to the fee contract for pinned options", () => {
    expect(refusalSentence(refused("PINNED_OPTIONS_NOT_EDITABLE"), DRAFT)).toBe(
      "These options come from KASU's Fees & contract. Change them there."
    )
  })

  it("names the type by the builder's own word, lower-cased", () => {
    expect(
      refusalSentence(
        refused("ATTRIBUTE_NOT_ON_THIS_TYPE", {
          fieldId: 12,
          attribute: "placeholder",
          type: "select",
        }),
        DRAFT
      )
    ).toBe("A dropdown field doesn't have that setting.")
  })

  it("does not print the raw enum value for a type it cannot name", () => {
    const said = refusalSentence(
      refused("ATTRIBUTE_NOT_ON_THIS_TYPE", {
        attribute: "options",
        type: "signature",
      }),
      DRAFT
    )

    expect(said).toBe(REFUSAL_FALLBACK)
    expect(said).not.toContain("signature")
  })

  it("falls back rather than composing a sentence with a hole in it", () => {
    /* The code is one it knows; the field is not on this draft. */
    expect(
      refusalSentence(
        refused("LOCKED_FIELD_CANNOT_BE_OPTIONAL", { fieldId: 404 }),
        DRAFT
      )
    ).toBe(REFUSAL_FALLBACK)
  })

  it("falls back with no draft to read a label from", () => {
    expect(
      refusalSentence(
        refused("LOCKED_FIELD_CANNOT_BE_CONDITIONAL", { fieldId: 12 }),
        undefined
      )
    ).toBe(REFUSAL_FALLBACK)
  })

  it("falls back on a code it does not know", () => {
    expect(
      refusalSentence(refused("CONDITION_SOURCE_UNSUPPORTED"), DRAFT)
    ).toBe(REFUSAL_FALLBACK)
  })

  it("falls back on a failure that carried no envelope at all", () => {
    expect(refusalSentence(new Error("Network Error"), DRAFT)).toBe(
      REFUSAL_FALLBACK
    )
  })

  /**
   * THE CONSENT FIELD SITS OUTSIDE THE STEPS and is still reached — but it
   * is reported by its SHORT NAME (B111 §3, which names B110 §1 as one of
   * the three places that applies).
   *
   * THIS TEST ASSERTED THE DEFECT. It pinned the agreement paragraph
   * appearing in the sentence, which is what a registrar saw after trying to
   * make the box optional: the whole text to tick, followed by "is required
   * on every KASU form". The second assertion is the one that would catch a
   * regression.
   */
  it("reaches the consent field by its short name, not its agreement", () => {
    const said = refusalSentence(
      refused("LOCKED_FIELD_CANNOT_BE_REMOVED", { fieldId: 99 }),
      DRAFT
    )

    expect(said).toContain("The consent box")
    expect(said).not.toContain("I confirm the information I've given is true.")
  })

  /**
   * EVERY OTHER FIELD IS STILL REPORTED BY ITS LIVE LABEL, and this fixture
   * makes the reason visible: field 11 is the matric field RENAMED to "Your
   * admission number". A canned name would report "Matric number" — a
   * question the registrar no longer sees anywhere on their form, which is
   * exactly what B110 §1 refuses.
   *
   * SO THE CONSENT EXCEPTION IS NARROW: its label is a text to tick rather
   * than a name, and nothing else gets canned.
   */
  it("still names an ordinary field by whatever it is called now", () => {
    expect(
      refusalSentence(
        refused("LOCKED_FIELD_CANNOT_BE_REMOVED", { fieldId: 11 }),
        DRAFT
      )
    ).toBe(
      "Your admission number is required on every form, so it can't be removed."
    )
  })

  it("answers an attribute 422 even though it carries no code", () => {
    expect(refusalSentence(invalid({ maxMB: ["bad"] }), DRAFT)).toBe(
      "Choose 1, 2, 5 or 10 MB."
    )
  })
})

describe("attributeSentence", () => {
  it("names the four file types for an entry outside them", () => {
    expect(attributeSentence(invalid({ "accept.0": ["bad"] }))).toBe(
      "Files can be PDF, JPG, PNG or DOCX."
    )
  })

  it("asks for one file type when the list was emptied", () => {
    /* `accept` exactly — the `min:1` rule — and not `accept.0`. */
    expect(attributeSentence(invalid({ accept: ["bad"] }))).toBe(
      "Allow at least one file type."
    )
  })

  it("tells the two accept failures apart", () => {
    expect(attributeSentence(invalid({ accept: ["bad"] }))).not.toBe(
      attributeSentence(invalid({ "accept.1": ["bad"] }))
    )
  })

  it("names the four size chips", () => {
    expect(attributeSentence(invalid({ maxMB: ["bad"] }))).toBe(
      "Choose 1, 2, 5 or 10 MB."
    )
  })

  it("gives the length range for a minimum out of bounds", () => {
    expect(attributeSentence(invalid({ minLength: ["bad"] }))).toBe(
      "Use a number from 0 to 65,535."
    )
  })

  it("gives the length range for a maximum out of bounds", () => {
    /* Both keys earn the same sentence, so each needs its own test —
     * dropping either entry would otherwise still pass. */
    expect(attributeSentence(invalid({ maxLength: ["bad"] }))).toBe(
      "Use a number from 0 to 65,535."
    )
  })

  it("calls a too-long number minimum too long", () => {
    expect(attributeSentence(invalid({ min: ["bad"] }))).toBe(
      "That number is too long — use 40 digits or fewer."
    )
  })

  it("calls a too-long number maximum too long", () => {
    expect(attributeSentence(invalid({ max: ["bad"] }))).toBe(
      "That number is too long — use 40 digits or fewer."
    )
  })

  it("prefers the longer key where two could match", () => {
    /* `minLength` shares its opening with `min`, whose sentence is about a
     * number being too long. Whichever order the table lists them in, the
     * length bound takes its own sentence. */
    expect(attributeSentence(invalid({ minLength: ["bad"] }))).toBe(
      "Use a number from 0 to 65,535."
    )
    expect(attributeSentence(invalid({ maxLength: ["bad"] }))).not.toBe(
      attributeSentence(invalid({ max: ["bad"] }))
    )
  })

  it("answers nothing for a key it has no sentence for", () => {
    expect(attributeSentence(invalid({ label: ["bad"] }))).toBeNull()
  })

  it("answers nothing for a failure with no errors bag", () => {
    expect(attributeSentence(refused("LAST_STEP_CANNOT_BE_REMOVED"))).toBeNull()
  })
})

describe("stepRefusalSentence", () => {
  it("names the dependent field a reorder would strand", () => {
    expect(
      stepRefusalSentence(
        refused("CONDITION_MUST_REFERENCE_EARLIER_FIELD", {
          fieldId: 12,
          sourceFieldId: 11,
        }),
        DRAFT.steps
      )
    ).toBe(
      "That order would put “Surname” before the answer it depends on, so the steps weren't moved."
    )
  })

  it("names the dependent field and not the answer it depends on", () => {
    /* fieldId 12 is "Surname", sourceFieldId 11 is "Your admission number" —
     * reading the wrong operand is visible. */
    const said = stepRefusalSentence(
      refused("CONDITION_MUST_REFERENCE_EARLIER_FIELD", {
        fieldId: 12,
        sourceFieldId: 11,
      }),
      DRAFT.steps
    )

    expect(said).not.toContain("Your admission number")
  })

  it("says a form needs at least one step", () => {
    expect(
      stepRefusalSentence(
        refused("LAST_STEP_CANNOT_BE_REMOVED", { stepId: 1 }),
        DRAFT.steps
      )
    ).toBe("A form needs at least one step.")
  })

  it("falls back on a step refusal B110 gives no sentence for", () => {
    /* STEP_HOLDS_LOCKED_FIELDS keeps its visible note instead, by B110's own
     * decision — "the control stays live". */
    expect(
      stepRefusalSentence(
        refused("STEP_HOLDS_LOCKED_FIELDS", { stepId: 1, lockedCount: 3 }),
        DRAFT.steps
      )
    ).toBe(REFUSAL_FALLBACK)
  })

  it("falls back when the stranded field cannot be named", () => {
    expect(
      stepRefusalSentence(
        refused("CONDITION_MUST_REFERENCE_EARLIER_FIELD", { fieldId: 404 }),
        DRAFT.steps
      )
    ).toBe(REFUSAL_FALLBACK)
  })
})

describe("rangeInverted", () => {
  it("is true when the minimum is above the maximum", () => {
    expect(rangeInverted("5", "3")).toBe(true)
  })

  it("is false when they are equal", () => {
    expect(rangeInverted("3", "3")).toBe(false)
  })

  it("is false when the minimum is below the maximum", () => {
    expect(rangeInverted("1", "3")).toBe(false)
  })

  it("is false for a cleared maximum, which is not a ceiling of zero", () => {
    /* `boundToSend` sends null for an emptied box and the snapshot reads null
     * back; 0 arriving as a number is the same cleared state. */
    expect(rangeInverted("5", 0)).toBe(false)
  })

  it("is false while only one bound is typed", () => {
    expect(rangeInverted("5", "")).toBe(false)
    expect(rangeInverted("", "3")).toBe(false)
  })

  it("is false for bounds that are not there at all", () => {
    expect(rangeInverted(null, null)).toBe(false)
    expect(rangeInverted(undefined, 3)).toBe(false)
    expect(rangeInverted(5, null)).toBe(false)
  })

  it("is false for a half-typed number that is not one", () => {
    expect(rangeInverted("-", "3")).toBe(false)
    expect(rangeInverted("5", "e")).toBe(false)
  })

  it("reads numbers as well as the strings the number pair carries", () => {
    expect(rangeInverted(5, 3)).toBe(true)
  })

  it("compares as numbers and not as text", () => {
    /* "10" < "9" as strings; 10 > 9 as numbers. */
    expect(rangeInverted("10", "9")).toBe(true)
    expect(rangeInverted("9", "10")).toBe(false)
  })

  it("has a sentence to show when it is true", () => {
    expect(RANGE_INVERTED).toBe(
      "The minimum is above the maximum, so no answer can pass."
    )
  })
})
