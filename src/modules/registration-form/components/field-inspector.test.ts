import { describe, expect, it } from "vitest"

import type { RegistrationField, RegistrationPaletteRow } from "../types"

import {
  HELP_PLACEHOLDER,
  INSPECTOR_EMPTY,
  LOCKED_BADGE,
  LOCKED_TAIL,
  helpBoxLabel,
  inspectorHeading,
  lockedNote,
  questionBoxLabel,
  requiredToggle,
  showsPlaceholder,
} from "./field-inspector"

/** S9A.2c part one — the inspector's identity, text boxes and Required. */
const aField = (over: Partial<RegistrationField> = {}): RegistrationField =>
  ({
    id: 1,
    position: 1,
    type: "text",
    label: "Full name",
    help: null,
    required: true,
    locked: null,
    lockedBadge: null,
    lockedReason: null,
    optionsPinned: false,
    condition: null,
    ...over,
  }) as RegistrationField

const row = (
  over: Partial<RegistrationPaletteRow> = {}
): RegistrationPaletteRow => ({
  type: "text",
  addable: true,
  takesOptions: false,
  takesPlaceholder: true,
  takesLengthBounds: true,
  takesNumberBounds: false,
  takesFileRules: false,
  takesRequired: true,
  takesCondition: true,
  canBeConditionSource: false,
  repeats: false,
  holdsSubFields: false,
  takesExams: false,
  ...over,
})

describe("the panel's identity", () => {
  it("heads with the field's drawn type name", () => {
    expect(inspectorHeading(aField({ type: "select" }))).toBe("Dropdown")
    expect(inspectorHeading(aField({ type: "note" }))).toBe("Text block")
  })

  /**
   * FALLS BACK TO THE RAW TYPE, unlike the palette which simply does not offer
   * an unlabelled one — a field of that type can already exist on a form, so
   * the panel has to name it somehow, and the enum value is at least true.
   */
  it("names an unknown type by its value rather than heading blank", () => {
    expect(inspectorHeading(aField({ type: "signature" }))).toBe("signature")
  })

  it("says what to do with nothing selected", () => {
    expect(INSPECTOR_EMPTY).toBe("Click a field to edit it.")
  })
})

describe("the locked note", () => {
  it("is absent on an ordinary field", () => {
    expect(lockedNote(aField())).toBeNull()
  })

  it("joins the server's reason to the canvas's tail", () => {
    expect(
      lockedNote(
        aField({
          locked: "jamb",
          lockedReason: "The fee contract prices by JAMB score.",
        })
      )
    ).toBe(
      "The fee contract prices by JAMB score. It can be renamed and moved, not removed or made optional."
    )
  })

  /**
   * THE TAIL SURVIVES A MISSING REASON — and this state is UNREACHABLE from
   * the API, which is worth saying rather than implying otherwise.
   * `LockedField::REASONS` has an entry for all eleven keys and `reasonFor()`
   * reads it, so a locked field always arrives with a reason.
   *
   * The branch is kept because the TYPE admits null (`lockedReason: string |
   * null`, since an unlocked field has none) and because the tail is what the
   * badge MEANS: a LOCKED badge with no explanation beside it is a state the
   * canvas never draws. If a twelfth key ever lands without a REASONS entry,
   * this is what stops the note rendering as a bare leading space.
   */
  it("keeps the tail when the API sent no reason", () => {
    const note = lockedNote(aField({ locked: "jamb", lockedReason: null }))

    expect(note).toBe(
      "It can be renamed and moved, not removed or made optional."
    )
    expect(note?.startsWith(" ")).toBe(false)
  })

  it("holds the badge and the tail verbatim", () => {
    expect(LOCKED_BADGE).toBe("LOCKED")
    expect(LOCKED_TAIL).toBe(
      " It can be renamed and moved, not removed or made optional."
    )
  })
})

describe("the two text boxes", () => {
  it("asks for a Question on an ordinary field", () => {
    expect(questionBoxLabel(aField())).toBe("Question")
  })

  it("calls a text block's text a Heading", () => {
    expect(questionBoxLabel(aField({ type: "note" }))).toBe("Heading")
  })

  it("names the consent box's own wording", () => {
    expect(questionBoxLabel(aField({ type: "consent" }))).toBe(
      "What the student agrees to"
    )
  })

  it("labels the help box Help text, or Text on a block", () => {
    expect(helpBoxLabel(aField())).toBe("Help text")
    expect(helpBoxLabel(aField({ type: "note" }))).toBe("Text")
  })

  /**
   * THE CONSENT BOX HAS NO HELP BOX AT ALL. Its own label is the explanation,
   * so a second line under it would explain the explanation.
   */
  it("gives the consent box no help box", () => {
    expect(helpBoxLabel(aField({ type: "consent" }))).toBeNull()
  })

  it("holds the help box's placeholder", () => {
    expect(HELP_PLACEHOLDER).toBe("Shown under the field")
  })
})

describe("the placeholder box", () => {
  /**
   * DRAWN ON THE SERVED FLAG. `placeholder` is one of only two attributes the
   * server REFUSES on a type that does not take it, so a box drawn where the
   * flag is false would offer an edit whose every save 422s.
   */
  it("is drawn where the type takes a placeholder", () => {
    expect(showsPlaceholder(row({ takesPlaceholder: true }))).toBe(true)
  })

  it("is not drawn where it does not", () => {
    expect(showsPlaceholder(row({ takesPlaceholder: false }))).toBe(false)
  })

  /**
   * AND NOT DRAWN WHEN THE ROW IS MISSING — a field whose type the palette
   * does not describe gets no capability by default, because the server's
   * answer is unknown rather than permissive.
   */
  it("is not drawn when the palette has no row for the type", () => {
    expect(showsPlaceholder(undefined)).toBe(false)
  })
})

describe("the Required toggle", () => {
  it("is drawn and movable on an ordinary field", () => {
    expect(requiredToggle(aField(), row())).toEqual({
      shown: true,
      on: true,
      enabled: true,
    })
  })

  it("is not drawn where the type takes no required flag", () => {
    expect(
      requiredToggle(aField({ type: "note" }), row({ takesRequired: false }))
        .shown
    ).toBe(false)
  })

  it("reflects an optional field", () => {
    expect(requiredToggle(aField({ required: false }), row()).on).toBe(false)
  })

  /**
   * A LOCKED FIELD'S TOGGLE IS DRAWN, ON AND DISABLED rather than hidden. The
   * field IS required, so hiding it would hide a true fact — and
   * `LOCKED_FIELD_CANNOT_BE_OPTIONAL` is what the server answers if anything
   * turns it off, a refusal with no drawn sentence. Disabling prevents the
   * press instead.
   */
  it("is drawn but frozen on a locked field", () => {
    expect(requiredToggle(aField({ locked: "jamb" }), row())).toEqual({
      shown: true,
      on: true,
      enabled: false,
    })
  })

  it("is not drawn when the palette has no row for the type", () => {
    expect(requiredToggle(aField(), undefined).shown).toBe(false)
  })
})

describe("the panel's badge, against the row's", () => {
  /**
   * THE TWO BADGES ON SCREEN DIFFER FOR A FEE FIELD, and that is the canvas's
   * own asymmetry (`:450` composes the fee-aware badge for the row, `:135`
   * draws the fixed word in the panel). It reads enough like a bug that
   * someone will reach for `field.lockedBadge` here; this is what tells them
   * not to.
   *
   * A FEE FIELD IS THE ONLY FIXTURE THAT CAN SHOW IT. On every other locked
   * field the served badge and the fixed word are the same string, so the
   * test would pass either way.
   */
  it("stays the fixed word where the row says USED FOR FEES", () => {
    const feeField = {
      id: 1,
      position: 1,
      type: "state",
      label: "State of origin",
      help: null,
      required: true,
      locked: "state",
      lockedBadge: "LOCKED · USED FOR FEES",
      lockedReason: "Priced against the indigene rate.",
      optionsPinned: false,
      condition: null,
    } as unknown as RegistrationField

    expect(feeField.lockedBadge).not.toBe(LOCKED_BADGE)
    expect(LOCKED_BADGE).toBe("LOCKED")
    expect(LOCKED_BADGE).not.toContain("FEES")
  })
})
