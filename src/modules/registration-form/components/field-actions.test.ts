import { describe, expect, it } from "vitest"

import {
  COPY_SUFFIX,
  DUPLICATED_TOAST,
  canDeleteField,
  copyLabel,
  duplicatedFieldId,
  homeStepId,
  removedFieldToast,
  selectionAfterFieldRemoval,
  showsFieldFooter,
  stepChoices,
} from "@/modules/registration-form/components/field-actions"
import type {
  RegistrationField,
  RegistrationStep,
} from "@/modules/registration-form/types"

/**
 * THE INSPECTOR'S FOOTER ROW — S9A.3 parts two and three.
 *
 * THE FIXTURES CARRY TWO OF EVERYTHING THAT IS READ. Two steps at different
 * positions, handed in the wrong array order; two fields in a step at
 * different positions, likewise reversed; and, for the copy lookup, a step
 * whose rows have ALREADY been renumbered around the new one, because that is
 * what the answer actually contains and a fixture holding the pre-write
 * numbering would let a wrong lookup pass.
 */
const field = (
  id: number,
  position: number,
  over: Partial<RegistrationField> = {}
): RegistrationField => ({
  id,
  position,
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
})

const step = (
  id: number | "review",
  position: number,
  fields: RegistrationField[]
): RegistrationStep => ({
  id,
  position,
  title: `Step ${id}`,
  description: null,
  editable: id !== "review",
  fields,
})

const REVIEW = step("review", 9, [])

describe("copyLabel", () => {
  it("appends the canvas's own suffix", () => {
    expect(copyLabel("Date of birth")).toBe("Date of birth (copy)")
  })

  it("appends again rather than numbering, as the canvas does", () => {
    expect(copyLabel("Date of birth (copy)")).toBe(
      "Date of birth (copy) (copy)"
    )
  })

  it("never sends an empty label, which this route alone refuses", () => {
    /* `label` is `['required', …]` on duplicate and `['sometimes','nullable']`
     * everywhere else, so a field with no question yet — legal, and only a
     * publish block — would 422 on a bare suffix. */
    expect(copyLabel("")).toBe("(copy)")
    expect(copyLabel("   ")).toBe("(copy)")
    expect(copyLabel("").trim()).not.toBe("")
  })

  it("keeps the suffix and the separator in one place", () => {
    expect(COPY_SUFFIX).toBe(" (copy)")
  })
})

describe("removedFieldToast", () => {
  it("quotes the field in curly quotes and ends with a full stop", () => {
    expect(removedFieldToast("Date of birth")).toBe("“Date of birth” deleted.")
  })

  it("uses straight-quote-free characters, as the canvas writes them", () => {
    const said = removedFieldToast("Hostel")

    expect(said).toContain("“")
    expect(said).toContain("”")
    expect(said).not.toContain('"')
  })

  it("names an unnamed field rather than quoting nothing", () => {
    expect(removedFieldToast("  ")).toBe("“This field” deleted.")
  })

  it("says deleted, not removed — the step's word is its own", () => {
    expect(removedFieldToast("Hostel")).toContain("deleted")
    expect(removedFieldToast("Hostel")).not.toContain("removed")
  })
})

describe("showsFieldFooter", () => {
  const inStep = field(11, 1)
  const steps = [step(1, 1, [inStep]), REVIEW]

  it("is drawn for a field that sits in a step", () => {
    expect(showsFieldFooter(steps, inStep)).toBe(true)
  })

  it("is not drawn for the consent box, which sits outside the steps", () => {
    /* The snapshot carries consent on `draft.consent`, never in `steps` — the
     * same fact as its null step_id, which is why the server refuses to move
     * or copy it. */
    expect(showsFieldFooter(steps, field(99, 1, { locked: "consent" }))).toBe(
      false
    )
  })

  it("is drawn for a locked field that is on a step", () => {
    /* Duplicate has no locked gate; only Delete does. */
    const locked = field(12, 1, { locked: "matric", lockedBadge: "LOCKED" })

    expect(showsFieldFooter([step(1, 1, [locked])], locked)).toBe(true)
  })

  it("is not drawn when there are no steps at all", () => {
    expect(showsFieldFooter([], inStep)).toBe(false)
  })
})

describe("canDeleteField", () => {
  it("offers Delete on a field the registrar added", () => {
    expect(canDeleteField(field(11, 1))).toBe(true)
  })

  it("hides Delete on a locked field", () => {
    expect(canDeleteField(field(11, 1, { locked: "matric" }))).toBe(false)
  })

  it("hides it on every locked key, not just the consent one", () => {
    /* `removeField` guards on `isLocked()`, which is all eleven keys. */
    for (const key of ["matric", "jamb", "faculty", "level", "consent"]) {
      expect(canDeleteField(field(11, 1, { locked: key }))).toBe(false)
    }
  })

  it("reads the locked key and not the badge", () => {
    /* A row carrying a badge but no key is not locked on the wire. */
    expect(
      canDeleteField(field(11, 1, { locked: null, lockedBadge: "LOCKED" }))
    ).toBe(true)
  })
})

describe("stepChoices", () => {
  it("offers the stored steps in position order, not array order", () => {
    const steps = [step(2, 2, []), step(1, 1, []), REVIEW]

    expect(stepChoices(steps).map((s) => s.id)).toEqual([1, 2])
  })

  it("leaves out the review step, which holds no fields and is not a row", () => {
    expect(
      stepChoices([step(1, 1, []), REVIEW]).map((s) => s.id)
    ).not.toContain("review")
  })

  it("carries each step's own title", () => {
    const steps = [step(1, 1, []), REVIEW]

    expect(stepChoices(steps)).toEqual([{ id: 1, title: "Step 1" }])
  })
})

describe("homeStepId", () => {
  const here = field(11, 1)
  const steps = [step(2, 2, [field(20, 1)]), step(1, 1, [here]), REVIEW]

  it("answers the step the field is actually on", () => {
    /* Two steps, and the field is on the one listed SECOND in the array — a
     * lookup reading the first entry would answer 2. */
    expect(homeStepId(steps, here)).toBe(1)
  })

  it("answers null for a field outside the steps", () => {
    expect(homeStepId(steps, field(99, 1, { locked: "consent" }))).toBeNull()
  })
})

describe("duplicatedFieldId", () => {
  const source = field(11, 1)

  it("finds the copy the server put directly after the source", () => {
    /* The answer as the server renumbers it: the copy at position 2, and the
     * field that WAS at 2 pushed to 3. */
    const answer = [step(1, 1, [source, field(31, 2), field(12, 3)]), REVIEW]

    expect(duplicatedFieldId(answer, source)).toBe(31)
  })

  it("picks the row by position and not by its label", () => {
    /* Duplicating twice leaves two rows whose labels differ only by a repeated
     * suffix; the second press must still select the new one. */
    const answer = [
      step(1, 1, [
        field(11, 1, { label: "Hostel" }),
        field(31, 2, { label: "Hostel (copy)" }),
        field(32, 3, { label: "Hostel (copy)" }),
      ]),
    ]

    expect(duplicatedFieldId(answer, field(11, 1, { label: "Hostel" }))).toBe(
      31
    )
  })

  it("reads the source's position from the ANSWER, not from the argument", () => {
    /*
     * The source's own position can change: a copy made in a step whose rows
     * were out of order is renumbered along with everything else. The stale
     * position here is 1 and the answer's is 2, so a lookup trusting the
     * argument would return the row at 2 — the source itself.
     */
    const stale = field(11, 1)
    const answer = [step(1, 1, [field(20, 1), stale, field(31, 3)])]
    const moved = answer[0]?.fields[1] as RegistrationField

    expect(moved.position).toBe(1)

    const renumbered = [step(1, 1, [field(20, 1), field(11, 2), field(31, 3)])]

    expect(duplicatedFieldId(renumbered, stale)).toBe(31)
  })

  it("answers null when the source is no longer in the answer", () => {
    expect(duplicatedFieldId([step(1, 1, [field(20, 1)])], source)).toBeNull()
  })

  it("answers null when nothing sits after the source", () => {
    expect(duplicatedFieldId([step(1, 1, [source])], source)).toBeNull()
  })

  it("looks only in the source's own step", () => {
    /* The copy always lands in the same step; a row at the right position in
     * ANOTHER step is not it. */
    const answer = [
      step(1, 1, [source]),
      step(2, 2, [field(40, 1), field(41, 2)]),
    ]

    expect(duplicatedFieldId(answer, source)).toBeNull()
  })
})

describe("after a delete", () => {
  it("opens the inspector on nothing, as the canvas does", () => {
    expect(selectionAfterFieldRemoval()).toBeNull()
  })
})

describe("the duplicate toast", () => {
  it("is a fixed line with no field name in it", () => {
    /* The canvas's "Field duplicated" carries no label, unlike the delete
     * toast — matched, with B106's full stop. */
    expect(DUPLICATED_TOAST).toBe("Field duplicated.")
    expect(DUPLICATED_TOAST).not.toContain("“")
  })
})
