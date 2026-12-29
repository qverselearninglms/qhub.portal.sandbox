import { describe, expect, it } from "vitest"

import type { RegistrationField, RegistrationPaletteRow } from "../types"

import {
  CONDITION_LABEL_MAX,
  FIELDS_EMPTY,
  conditionTag,
  fieldRows,
  fieldTags,
  fieldTypeChip,
  movedFieldIds,
} from "./field-rows"

/** S9A.2c — the field list under a step. */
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

const palette = (): RegistrationPaletteRow[] => [
  row({ type: "text" }),
  row({ type: "note", takesRequired: false, takesCondition: false }),
]

describe("the type chip", () => {
  it("names the type as it is drawn", () => {
    expect(fieldTypeChip(aField({ type: "checks" }))).toBe("Checkboxes")
  })

  it("falls back to the raw value rather than an empty chip", () => {
    expect(fieldTypeChip(aField({ type: "signature" }))).toBe("signature")
  })
})

describe("the required tag", () => {
  it("says REQUIRED or OPTIONAL", () => {
    expect(fieldTags(aField(), row()).map((t) => t.text)).toEqual(["REQUIRED"])
    expect(
      fieldTags(aField({ required: false }), row()).map((t) => t.text)
    ).toEqual(["OPTIONAL"])
  })

  /**
   * GATED ON THE SERVED FLAG, where the canvas uses `x.type !== "note"`. They
   * agree — a text block has no answer to require — but the flag is what the
   * write consults.
   */
  it("is absent where the type takes no required flag", () => {
    expect(
      fieldTags(aField({ type: "note" }), row({ takesRequired: false }))
    ).toEqual([])
  })

  it("is absent when the palette has no row for the type", () => {
    expect(fieldTags(aField(), undefined)).toEqual([])
  })
})

describe("the locked badge", () => {
  /**
   * THE SERVER'S OWN STRING. `LockedField::badgeFor()` answers exactly
   * "LOCKED" or "LOCKED · USED FOR FEES", and the canvas recomputes it from a
   * local `FEEKEYS` copy that is ALREADY WRONG — five entries where the
   * server has four.
   */
  it("draws the badge the server sent, verbatim", () => {
    expect(
      fieldTags(
        aField({ locked: "jamb", lockedBadge: "LOCKED · USED FOR FEES" }),
        row()
      ).map((t) => t.text)
    ).toEqual(["REQUIRED", "LOCKED · USED FOR FEES"])
  })

  it("draws the plain badge where that is what came", () => {
    expect(
      fieldTags(
        aField({ locked: "surname", lockedBadge: "LOCKED" }),
        row()
      ).map((t) => t.text)
    ).toContain("LOCKED")
  })

  it("draws no badge on an unlocked field", () => {
    expect(fieldTags(aField(), row()).map((t) => t.text)).not.toContain(
      "LOCKED"
    )
  })

  it("warns in tone, unlike the required tag", () => {
    const tags = fieldTags(
      aField({ locked: "jamb", lockedBadge: "LOCKED" }),
      row()
    )

    expect(tags.find((t) => t.text === "LOCKED")?.color).toBe("var(--warn)")
    expect(tags.find((t) => t.text === "REQUIRED")?.color).toBe("var(--txt3)")
  })
})

describe("the conditional tag", () => {
  const conditioned = (
    op: string,
    value: string | null,
    fieldLabel = "JAMB score"
  ) =>
    aField({
      condition: { fieldId: 9, fieldLabel, op, value },
    } as Partial<RegistrationField>)

  it("says ANSWERED for the filled operator", () => {
    expect(conditionTag(conditioned("filled", null))).toBe(
      "IF JAMB SCORE ANSWERED"
    )
  })

  it("draws an equals sign for is", () => {
    expect(conditionTag(conditioned("is", "Kaduna", "State"))).toBe(
      "IF STATE = KADUNA"
    )
  })

  it("draws a not-equals sign for not", () => {
    expect(conditionTag(conditioned("not", "Kaduna", "State"))).toBe(
      "IF STATE ≠ KADUNA"
    )
  })

  /**
   * THE SOURCE LABEL IS THE SERVER'S (`condition.fieldLabel`). Looking it up
   * among the loaded fields would answer "?" for a source on a step the
   * client has not drawn.
   */
  it("stands in when the server sent no source label", () => {
    expect(conditionTag(conditioned("filled", null, ""))).toBe("IF ? ANSWERED")
  })

  it("cuts a long source name to the canvas's limit", () => {
    const long = "A very long question about your previous education"
    const tag = conditionTag(conditioned("filled", null, long)) ?? ""

    expect(tag).toBe(
      `IF ${long.toUpperCase().slice(0, CONDITION_LABEL_MAX)} ANSWERED`
    )
    expect(CONDITION_LABEL_MAX).toBe(22)
  })

  /** A tag slightly wrong beats none: the row must still say it is conditional. */
  it("draws the equals form for an operator it does not know", () => {
    expect(conditionTag(conditioned("startsWith", "K", "State"))).toBe(
      "IF STATE = K"
    )
  })

  it("draws nothing for a field with no condition", () => {
    expect(conditionTag(aField())).toBeNull()
  })

  it("joins the tags in the canvas's order", () => {
    const field = aField({
      locked: "jamb",
      lockedBadge: "LOCKED",
      condition: { fieldId: 9, fieldLabel: "State", op: "is", value: "Kano" },
    } as Partial<RegistrationField>)

    expect(fieldTags(field, row()).map((t) => t.text)).toEqual([
      "REQUIRED",
      "LOCKED",
      "IF STATE = KANO",
    ])
  })
})

describe("the rows", () => {
  /*
   * DISTINCT POSITIONS, DESCENDING-DIFFERENT FROM THE SERVED ORDER. With the
   * fixture's default `position: 1` on all three, a mutation that re-sorted by
   * position changed nothing and SURVIVED — the two instances have to differ
   * in the dimension the code might read.
   */
  const three = () => [
    aField({ id: 1, position: 1, label: "Full name" }),
    aField({ id: 2, position: 2, label: "Email" }),
    aField({ id: 3, position: 3, type: "note", label: "A note" }),
  ]

  it("marks the selected row and no other", () => {
    const rows = fieldRows(three(), palette(), 2)

    expect(rows.filter((r) => r.active).map((r) => r.id)).toEqual([2])
    expect(rows.find((r) => r.id === 2)).toMatchObject({
      background: "var(--accent-soft)",
      border: "var(--accent-brd)",
    })
  })

  it("names an untitled field rather than drawing a blank row", () => {
    expect(
      fieldRows([aField({ label: "  " })], palette(), null)[0]?.label
    ).toBe("Untitled field")
  })

  it("offers no up on the first and no down on the last", () => {
    expect(
      fieldRows(three(), palette(), null).map((r) => [r.upOn, r.downOn])
    ).toEqual([
      [false, true],
      [true, true],
      [true, false],
    ])
  })

  /**
   * ORDER IS THE SERVER'S, as served. `position` is what the reorder writes
   * and the snapshot returns them ordered by it, so re-sorting here would mean
   * two orders to keep in step — and the one that drew the rows would not be
   * the one the ↑/↓ sent.
   */
  it("keeps the served order rather than re-sorting", () => {
    expect(fieldRows(three(), palette(), null).map((r) => r.id)).toEqual([
      1, 2, 3,
    ])
  })

  it("keeps a served order that disagrees with position", () => {
    const shuffled = [
      aField({ id: 7, position: 3, label: "Last" }),
      aField({ id: 8, position: 1, label: "First" }),
    ]

    expect(fieldRows(shuffled, palette(), null).map((r) => r.id)).toEqual([
      7, 8,
    ])
  })

  it("tags each row against its own type's flags", () => {
    const rows = fieldRows(three(), palette(), null)

    expect(rows[0]?.tags.map((t) => t.text)).toEqual(["REQUIRED"])
    /* The note takes no required flag, so it carries no tag. */
    expect(rows[2]?.tags).toEqual([])
  })

  it("says so when a step has no fields", () => {
    expect(FIELDS_EMPTY).toBe("No fields yet — add one below.")
  })
})

describe("moving a field", () => {
  const three = () => [aField({ id: 1 }), aField({ id: 2 }), aField({ id: 3 })]

  /**
   * THE COMPLETE SET OF THAT STEP'S FIELD IDS. A partial order is a 422, and
   * an id from another step is refused.
   */
  it("answers the whole order with two positions swapped", () => {
    expect(movedFieldIds(three(), 2, "up")).toEqual([2, 1, 3])
    expect(movedFieldIds(three(), 2, "down")).toEqual([1, 3, 2])
  })

  it("answers nothing at either end", () => {
    expect(movedFieldIds(three(), 1, "up")).toBeNull()
    expect(movedFieldIds(three(), 3, "down")).toBeNull()
  })

  it("answers nothing for a field that is not in the step", () => {
    expect(movedFieldIds(three(), 99, "up")).toBeNull()
  })
})
