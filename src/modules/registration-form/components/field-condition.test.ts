import { describe, expect, it } from "vitest"

import {
  CONDITION_OPERATORS,
  OP_ANSWERED,
  conditionOffPatch,
  conditionOnPatch,
  conditionOpPatch,
  conditionSectionShown,
  conditionSourcePatch,
  conditionValueControl,
  conditionValuePatch,
  earlierSources,
  sourceAnswers,
} from "@/modules/registration-form/components/field-condition"
import { NIGERIAN_STATES } from "@/modules/registration-form/fixed-answers"
import type {
  RegistrationField,
  RegistrationPaletteRow,
  RegistrationStep,
} from "@/modules/registration-form/types"

/**
 * THE CONDITION EDITOR'S VIEW MODEL — S9A.3.
 *
 * THE FIXTURES BELOW ARE BUILT TO DISCRIMINATE, not merely to be valid. Three
 * pairs carry the weight, and each pair differs in the one dimension the code
 * reads:
 *
 *  - two STEPS at different positions, handed in the WRONG array order, so
 *    that reading `position` and reading the array index give different
 *    answers;
 *  - two FIELDS in one step at different positions, likewise reversed in the
 *    array;
 *  - two fields at the SAME position, which is the only state in which
 *    `position >= position` and `position > position` disagree.
 *
 * Without the reversal the sorts are invisible; without the collision the
 * comparison's boundary is.
 */

function paletteRow(
  type: string,
  overrides: Partial<RegistrationPaletteRow> = {}
): RegistrationPaletteRow {
  return {
    type,
    addable: true,
    takesOptions: false,
    takesPlaceholder: false,
    takesLengthBounds: false,
    takesNumberBounds: false,
    takesFileRules: false,
    takesRequired: true,
    takesCondition: true,
    canBeConditionSource: false,
    repeats: false,
    holdsSubFields: false,
    takesExams: false,
    ...overrides,
  }
}

/** The palette as the controller sends it, narrowed to the types used here. */
const PALETTE: RegistrationPaletteRow[] = [
  paletteRow("text", { canBeConditionSource: true, takesPlaceholder: true }),
  paletteRow("select", { canBeConditionSource: true, takesOptions: true }),
  paletteRow("yesno", { canBeConditionSource: true }),
  paletteRow("state", { canBeConditionSource: true }),
  /* A date is drawn by the palette and cannot be a source — the pair that
   * makes the `canBeConditionSource` filter load-bearing. */
  paletteRow("date"),
  paletteRow("file"),
  paletteRow("consent", { takesCondition: false, takesRequired: false }),
]

function field(
  id: number,
  position: number,
  type: string,
  overrides: Partial<RegistrationField> = {}
): RegistrationField {
  return {
    id,
    position,
    type,
    label: `Field ${id}`,
    help: null,
    required: false,
    locked: null,
    lockedBadge: null,
    lockedReason: null,
    optionsPinned: false,
    condition: null,
    ...overrides,
  }
}

function step(
  id: number,
  position: number,
  fields: RegistrationField[]
): RegistrationStep {
  return {
    id,
    position,
    title: `Step ${id}`,
    description: null,
    editable: true,
    fields,
  }
}

describe("conditionSectionShown", () => {
  it("is drawn on a type whose served flag takes a condition", () => {
    expect(conditionSectionShown(paletteRow("text"))).toBe(true)
  })

  it("is not drawn on the consent box, whose flag is false", () => {
    const consent = PALETTE.find((row) => row.type === "consent")

    /* The fixture's consent row has takesRequired false as well, so a gate
     * reading the wrong flag still answers false here — which is why the
     * positive case above uses a row where the two flags differ. */
    expect(consent?.takesCondition).toBe(false)
    expect(conditionSectionShown(consent)).toBe(false)
  })

  it("is not drawn for a type the palette does not describe", () => {
    expect(conditionSectionShown(undefined)).toBe(false)
  })

  it("reads takesCondition and not another true flag", () => {
    /* takesRequired is true and takesCondition false: a gate on the wrong
     * flag answers true. */
    const row = paletteRow("note", {
      takesCondition: false,
      takesRequired: true,
    })

    expect(conditionSectionShown(row)).toBe(false)
  })
})

describe("earlierSources", () => {
  const target = field(50, 2, "text")

  /* Steps handed in reverse position order, and step 1's fields reversed too.
   * Reading the array rather than `position` gives a different answer. */
  const steps: RegistrationStep[] = [
    step(2, 2, [field(40, 1, "select"), target, field(60, 3, "text")]),
    step(1, 1, [field(20, 2, "yesno"), field(10, 1, "text")]),
  ]

  it("offers the earlier steps' fields and the earlier fields of its own", () => {
    expect(earlierSources(steps, target, PALETTE).map((s) => s.id)).toEqual([
      10, 20, 40,
    ])
  })

  it("orders by position and not by the order the payload arrived in", () => {
    const ids = earlierSources(steps, target, PALETTE).map((s) => s.id)

    /* 10 is second in step 1's array and first by position; 20 is first in
     * the array and second by position. */
    expect(ids.indexOf(10)).toBeLessThan(ids.indexOf(20))
  })

  it("puts the nearest field last", () => {
    const sources = earlierSources(steps, target, PALETTE)

    expect(sources[sources.length - 1]?.id).toBe(40)
  })

  it("does not offer a field below it in its own step", () => {
    expect(
      earlierSources(steps, target, PALETTE).map((s) => s.id)
    ).not.toContain(60)
  })

  it("does not offer a later step's field even when its position is lower", () => {
    const later = step(3, 3, [field(70, 1, "text")])

    /* Position 1 — lower than the target's 2 — in a step that comes after.
     * A comparison that read only the field position would offer it. */
    expect(
      earlierSources([...steps, later], target, PALETTE).map((s) => s.id)
    ).not.toContain(70)
  })

  it("does not offer a type the palette refuses as a source", () => {
    const withDate = [
      step(1, 1, [field(11, 1, "date"), field(12, 2, "text")]),
      step(2, 2, [target]),
    ]

    /* The date sits earlier than the text field and earlier than the target;
     * only its type keeps it out. */
    expect(earlierSources(withDate, target, PALETTE).map((s) => s.id)).toEqual([
      12,
    ])
  })

  it("does not offer a field sharing its position", () => {
    const collided = [step(1, 1, [field(80, 2, "text"), field(50, 2, "text")])]
    const self = collided[0]?.fields[1] as RegistrationField

    /* `isEarlier()` answers false for `2 < 2`, so neither row is earlier than
     * the other. This is the only fixture in which `>=` and `>` differ. */
    expect(earlierSources(collided, self, PALETTE)).toEqual([])
  })

  it("never offers the field itself", () => {
    expect(
      earlierSources(steps, target, PALETTE).map((s) => s.id)
    ).not.toContain(50)
  })

  it("offers nothing to the first field on the first step", () => {
    const first = field(10, 1, "text")

    expect(earlierSources([step(1, 1, [first])], first, PALETTE)).toEqual([])
  })

  it("offers nothing for a field that sits in no step", () => {
    /* The consent box: `step_id` is null on the row, and the snapshot carries
     * it outside `steps` entirely. */
    expect(earlierSources(steps, field(99, 1, "consent"), PALETTE)).toEqual([])
  })

  it("carries each source's own question as its label", () => {
    const asked = step(1, 1, [
      field(10, 1, "select", { label: "Your faculty" }),
    ])

    expect(
      earlierSources([asked, step(2, 2, [target])], target, PALETTE)
    ).toEqual([{ id: 10, label: "Your faculty" }])
  })

  it("skips the review step, which holds no fields", () => {
    const review: RegistrationStep = {
      id: "review",
      position: 9,
      title: "Review & submit",
      description: null,
      editable: false,
      fields: [],
    }

    expect(
      earlierSources([...steps, review], target, PALETTE).map((s) => s.id)
    ).toEqual([10, 20, 40])
  })
})

describe("sourceAnswers", () => {
  it("answers a yes/no field's two words, which the wire does not carry", () => {
    const yesno = field(1, 1, "yesno")

    expect(yesno.options).toBeUndefined()
    expect(sourceAnswers(yesno)).toEqual(["Yes", "No"])
  })

  it("answers the whole state list for a state-of-origin field", () => {
    const answers = sourceAnswers(field(1, 1, "state"))

    expect(answers).toHaveLength(38)
    expect(answers).toEqual(NIGERIAN_STATES)
  })

  it("answers a dropdown's served options", () => {
    const select = field(1, 1, "select", { options: ["Day", "Night"] })

    expect(sourceAnswers(select)).toEqual(["Day", "Night"])
  })

  it("prefers the type's fixed list over a stray options key", () => {
    /* A state field carries no options on the wire; one arriving anyway must
     * not displace the list the server will enforce on submit. */
    const odd = field(1, 1, "state", { options: ["Lagos"] })

    expect(sourceAnswers(odd)).toEqual(NIGERIAN_STATES)
  })

  it("answers nothing for a short answer, which has no closed set", () => {
    expect(sourceAnswers(field(1, 1, "text"))).toEqual([])
  })

  it("answers nothing for no source at all", () => {
    expect(sourceAnswers(undefined)).toEqual([])
  })
})

describe("conditionValueControl", () => {
  it("draws no value control for is-answered", () => {
    /* The source HAS a closed set, so a control would be drawn for any other
     * operator — the operator is the only reason there is none. */
    expect(conditionValueControl(field(1, 1, "yesno"), OP_ANSWERED)).toEqual({
      kind: "none",
      options: [],
    })
  })

  it("draws a select over a source with a closed answer set", () => {
    expect(conditionValueControl(field(1, 1, "yesno"), "is")).toEqual({
      kind: "select",
      options: ["Yes", "No"],
    })
  })

  it("draws a select over a dropdown's own options", () => {
    const select = field(1, 1, "select", { options: ["A", "B"] })

    expect(conditionValueControl(select, "not")).toEqual({
      kind: "select",
      options: ["A", "B"],
    })
  })

  it("draws a text box over a short answer", () => {
    expect(conditionValueControl(field(1, 1, "text"), "is")).toEqual({
      kind: "text",
      options: [],
    })
  })

  it("draws a text box over a dropdown with no options typed yet", () => {
    const empty = field(1, 1, "select", { options: [] })

    expect(conditionValueControl(empty, "is").kind).toBe("text")
  })
})

describe("the patches the editor sends", () => {
  const sources = [
    { id: 10, label: "First" },
    { id: 20, label: "Nearest" },
  ]

  it("switches on against the nearest earlier field", () => {
    /* Two sources with distinct ids: a patch built from the first and from
     * the last are different objects. */
    expect(conditionOnPatch(sources)).toEqual({
      condition: { fieldId: 20, op: "is", value: "" },
    })
  })

  it("sends nothing when there is no earlier field", () => {
    expect(conditionOnPatch([])).toBeNull()
  })

  it("switches off by clearing the condition outright", () => {
    expect(conditionOffPatch()).toEqual({ condition: null })
  })

  it("drops the value when the source changes", () => {
    expect(conditionSourcePatch(30, "not")).toEqual({
      condition: { fieldId: 30, op: "not", value: "" },
    })
  })

  it("keeps the value when the operator changes", () => {
    expect(conditionOpPatch(30, OP_ANSWERED, "Yes")).toEqual({
      condition: { fieldId: 30, op: OP_ANSWERED, value: "Yes" },
    })
  })

  it("sends an empty string where the read carried no value", () => {
    expect(conditionOpPatch(30, "is", null)).toEqual({
      condition: { fieldId: 30, op: "is", value: "" },
    })
  })

  it("carries the chosen value", () => {
    expect(conditionValuePatch(30, "is", "Lagos")).toEqual({
      condition: { fieldId: 30, op: "is", value: "Lagos" },
    })
  })
})

describe("CONDITION_OPERATORS", () => {
  it("offers the three operators the server validates against", () => {
    expect(CONDITION_OPERATORS.map((o) => o.value)).toEqual([
      "is",
      "not",
      OP_ANSWERED,
    ])
  })

  it("draws words that are not the enum values", () => {
    /* "is not" and "is answered" are copy; sending either as `op` would fail
     * the `Rule::in` check. */
    expect(CONDITION_OPERATORS.map((o) => o.label)).toEqual([
      "is",
      "is not",
      "is answered",
    ])
  })
})
