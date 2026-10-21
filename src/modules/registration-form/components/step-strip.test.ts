import { describe, expect, it } from "vitest"

import type { RegistrationField, RegistrationStep } from "../types"

import {
  ADD_STEP_LABEL,
  NEW_STEP_TITLE,
  REVIEW_SUBLINE,
  STEPS_NOTE,
  STEPS_TITLE,
  STEP_DESCRIPTION_PLACEHOLDER,
  UNTITLED_STEP,
  canRemoveStep,
  lockedFieldCount,
  lockedFieldsNote,
  movedStepIds,
  removedStepToast,
  reviewRow,
  selectionAfterRemoval,
  stepFieldCount,
  stepRows,
  storedSteps,
} from "./step-strip"

/** S9A.2a — the step strip's derivations. */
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

const aStep = (over: Partial<RegistrationStep> = {}): RegistrationStep =>
  ({
    id: 1,
    position: 1,
    title: "About you",
    description: null,
    editable: true,
    fields: [],
    ...over,
  }) as RegistrationStep

/**
 * THE REVIEW STEP IS ALWAYS IN THE FIXTURE, because it is always in the
 * payload — the serializer appends it to every draft read. A fixture without
 * it is not a response the API produces, and every split below would pass for
 * the wrong reason.
 */
const review = (): RegistrationStep =>
  ({
    id: "review",
    position: 99,
    title: "Review & submit",
    description: null,
    editable: false,
    fields: [],
  }) as RegistrationStep

const three = (): RegistrationStep[] => [
  aStep({ id: 1, position: 1, title: "About you" }),
  aStep({ id: 2, position: 2, title: "Education" }),
  aStep({ id: 3, position: 3, title: "Documents" }),
  review(),
]

describe("splitting the served steps", () => {
  it("drops the review step, which is not a row", () => {
    expect(storedSteps(three()).map((s) => s.id)).toEqual([1, 2, 3])
  })

  it("keeps the server's order rather than re-sorting", () => {
    const shuffled = [
      aStep({ id: 3, position: 1, title: "Documents" }),
      aStep({ id: 1, position: 2, title: "About you" }),
      review(),
    ]

    expect(storedSteps(shuffled).map((s) => s.id)).toEqual([3, 1])
  })
})

describe("the rows", () => {
  it("numbers from one, over the stored steps only", () => {
    expect(stepRows(three(), null).map((r) => r.n)).toEqual(["1", "2", "3"])
  })

  it("marks the selected row and no other", () => {
    const rows = stepRows(three(), 2)

    expect(rows.filter((r) => r.active).map((r) => r.id)).toEqual([2])
    expect(rows.find((r) => r.id === 2)).toMatchObject({
      background: "var(--accent-soft)",
      border: "var(--accent-brd)",
    })
    expect(rows.find((r) => r.id === 1)).toMatchObject({
      background: "var(--panel)",
      border: "transparent",
    })
  })

  it("marks nothing when the review step is selected", () => {
    expect(stepRows(three(), "review").some((r) => r.active)).toBe(false)
  })

  it("names an untitled step rather than drawing a blank row", () => {
    expect(stepRows([aStep({ title: "  " }), review()], null)[0]?.title).toBe(
      UNTITLED_STEP
    )
  })

  it("counts a step's fields, singular and plural", () => {
    expect(stepFieldCount(0)).toBe("0 fields")
    expect(stepFieldCount(1)).toBe("1 field")
    expect(stepFieldCount(7)).toBe("7 fields")
  })

  it("puts the count on the row", () => {
    const rows = stepRows(
      [aStep({ fields: [aField(), aField({ id: 2 })] }), review()],
      null
    )

    expect(rows[0]?.count).toBe("2 fields")
  })

  /**
   * NOTHING MOVES PAST REVIEW & SUBMIT. The last stored step has no ↓ even
   * though the review row is drawn below it — the control is absent rather
   * than refused.
   */
  it("offers no up on the first and no down on the last", () => {
    const rows = stepRows(three(), null)

    expect(rows.map((r) => [r.upOn, r.downOn])).toEqual([
      [false, true],
      [true, true],
      [true, false],
    ])
  })

  it("offers neither on a lone step", () => {
    const rows = stepRows([aStep(), review()], null)

    expect(rows[0]).toMatchObject({ upOn: false, downOn: false })
  })
})

describe("the pinned review row", () => {
  it("numbers one past the stored steps", () => {
    expect(reviewRow(three(), null).n).toBe("4")
  })

  it("is numbered 1 on a form with no stored steps", () => {
    expect(reviewRow([review()], null).n).toBe("1")
  })

  it("highlights when selected", () => {
    expect(reviewRow(three(), "review")).toMatchObject({
      active: true,
      background: "var(--accent-soft)",
      border: "var(--accent-brd)",
    })
  })

  it("stays quiet when a step is selected", () => {
    expect(reviewRow(three(), 2)).toMatchObject({
      active: false,
      background: "var(--panel)",
    })
  })

  it("carries the canvas's sub-line", () => {
    expect(REVIEW_SUBLINE).toBe("Always last · answers, fees, consent")
  })
})

describe("moving a step", () => {
  /**
   * THE WHOLE ORDER, because `stepIds` is size-exact against the stored step
   * count — the server will not take a single move.
   */
  it("answers the complete order with two positions swapped", () => {
    expect(movedStepIds(three(), 2, "up")).toEqual([2, 1, 3])
    expect(movedStepIds(three(), 2, "down")).toEqual([1, 3, 2])
  })

  /** And never the review step, which has no row to order. */
  it("never includes the review step", () => {
    expect(movedStepIds(three(), 1, "down")).toEqual([2, 1, 3])
    expect(movedStepIds(three(), 1, "down")).toHaveLength(3)
  })

  /**
   * NULL RATHER THAN AN UNCHANGED ORDER, so the caller cannot send a write
   * that changes nothing.
   */
  it("answers nothing at either end", () => {
    expect(movedStepIds(three(), 1, "up")).toBeNull()
    expect(movedStepIds(three(), 3, "down")).toBeNull()
  })

  it("answers nothing for a step that is not there", () => {
    expect(movedStepIds(three(), 99, "up")).toBeNull()
  })

  it("leaves the untouched ids alone", () => {
    const four = [...three().slice(0, 3), aStep({ id: 4 }), review()]

    expect(movedStepIds(four, 4, "up")).toEqual([1, 2, 4, 3])
  })
})

describe("removing a step", () => {
  const locked = aStep({
    id: 1,
    fields: [aField({ locked: "surname" }), aField({ id: 2 })],
  })

  it("counts only the locked fields", () => {
    expect(lockedFieldCount(locked)).toBe(1)
    expect(lockedFieldCount(aStep({ fields: [aField()] }))).toBe(0)
  })

  /**
   * THE CONTROL IS HIDDEN IN BOTH CASES THE SERVER WOULD REFUSE, which is the
   * canvas's answer to neither refusal having a drawn sentence.
   */
  it("is offered on an ordinary step among several", () => {
    expect(canRemoveStep(aStep({ id: 2 }), three())).toBe(true)
  })

  it("is not offered while the step holds a locked field", () => {
    expect(canRemoveStep(locked, [locked, aStep({ id: 2 }), review()])).toBe(
      false
    )
  })

  /** `LAST_STEP_CANNOT_BE_REMOVED` — and the review step does not count. */
  it("is not offered on the only stored step", () => {
    expect(canRemoveStep(aStep({ id: 1 }), [aStep({ id: 1 }), review()])).toBe(
      false
    )
  })

  it("notes the locked fields, with their count, and says what to do", () => {
    expect(lockedFieldsNote(locked)).toBe(
      "Holds 1 locked field — move them to another step before this step can be removed."
    )
  })

  it("pluralises the note", () => {
    const two = aStep({
      fields: [
        aField({ locked: "surname" }),
        aField({ id: 2, locked: "jamb" }),
      ],
    })

    expect(lockedFieldsNote(two)).toBe(
      "Holds 2 locked fields — move them to another step before this step can be removed."
    )
  })

  /** No note on the last-step case — that asymmetry is the canvas's. */
  it("notes nothing when the step holds none", () => {
    expect(lockedFieldsNote(aStep({ fields: [aField()] }))).toBeNull()
  })

  it("reports the removal in curly quotes, with a full stop", () => {
    expect(removedStepToast("Education")).toBe("“Education” removed.")
  })

  /*
   * THE UNDO GUARD MOVED TO THE MOUNT, because this could not see the thing it
   * named: an Undo on a sonner toast is the `action` option passed BESIDE the
   * text, not part of it. Adding
   * `toast.success(removedStepToast(removed), { action: { label: "Undo" … } })`
   * left this assertion passing. The real guard is in
   * RegistrationFormScreen.test.tsx, on the toast call's second argument.
   */

  it("names an untitled step rather than quoting nothing", () => {
    expect(removedStepToast("   ")).toBe("“Untitled step” removed.")
  })

  /** The canvas's own rule, read off the order BEFORE the removal. */
  it("selects the previous step", () => {
    expect(selectionAfterRemoval(three(), 2)).toBe(1)
    expect(selectionAfterRemoval(three(), 3)).toBe(2)
  })

  it("selects the next one when the first was removed", () => {
    expect(selectionAfterRemoval(three(), 1)).toBe(2)
  })

  it("selects nothing when there was only one", () => {
    expect(selectionAfterRemoval([aStep({ id: 1 }), review()], 1)).toBeNull()
  })
})

describe("the strip's own copy", () => {
  it("holds the canvas's heading, note and add control", () => {
    expect(STEPS_TITLE).toBe("Steps")
    expect(STEPS_NOTE).toBe("Students go through them in order.")
    expect(ADD_STEP_LABEL).toBe("+ Add step")
  })

  it("holds the new step's title and the description placeholder", () => {
    expect(NEW_STEP_TITLE).toBe("New step")
    expect(STEP_DESCRIPTION_PLACEHOLDER).toBe(
      "One line under the step title (optional)"
    )
  })
})
