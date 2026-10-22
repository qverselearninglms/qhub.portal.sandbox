import { describe, expect, it } from "vitest"

import {
  PREVIEW_BANNER,
  PREVIEW_NOTE,
  clampStep,
  deviceChips,
  deviceFrame,
  previewSteps,
  showsBack,
  showsContinue,
  stepAfter,
  stepBefore,
  stepNumberLine,
} from "@/modules/registration-form/components/preview-tab"
import type { RegistrationStep } from "@/modules/registration-form/types"

const step = (id: number | "review", position: number): RegistrationStep =>
  ({
    id,
    position,
    title: `Step ${id}`,
    description: null,
    editable: id !== "review",
    fields: [],
  }) as RegistrationStep

describe("deviceChips", () => {
  it("offers Phone and Desktop, in the canvas's order", () => {
    expect(deviceChips("phone").map((c) => c.label)).toEqual([
      "Phone",
      "Desktop",
    ])
  })

  it("marks exactly the chosen one", () => {
    expect(deviceChips("phone").map((c) => c.on)).toEqual([true, false])
    expect(deviceChips("desktop").map((c) => c.on)).toEqual([false, true])
  })
})

describe("deviceFrame", () => {
  it("narrows to a phone's width with a phone's corner", () => {
    expect(deviceFrame("phone")).toEqual({ width: "390px", radius: 28 })
  })

  it("fills the column on desktop", () => {
    expect(deviceFrame("desktop")).toEqual({ width: "100%", radius: 14 })
  })
})

describe("previewSteps", () => {
  it("orders by position and not by the order it was handed", () => {
    expect(previewSteps([step(2, 2), step(1, 1)]).map((s) => s.id)).toEqual([
      1, 2,
    ])
  })

  /**
   * THE REVIEW STEP IS DROPPED HERE, ONCE. The snapshot appends it to `steps`
   * with the literal id "review", and it is the one step this tab does not
   * draw — its content is S9B.7 and S9B.8.
   */
  it("leaves out the review step the snapshot appends", () => {
    expect(
      previewSteps([step(1, 1), step(2, 2), step("review", 3)]).map((s) => s.id)
    ).toEqual([1, 2])
  })

  it("answers nothing for a form with no stored steps", () => {
    expect(previewSteps([step("review", 1)])).toEqual([])
    expect(previewSteps([])).toEqual([])
  })
})

describe("stepNumberLine", () => {
  /**
   * THE DENOMINATOR IS THE STORED COUNT. The canvas's is one higher because
   * it counts the review step — saying "OF 5" while only four can be reached
   * would promise a step this tab does not draw.
   */
  it("counts only the steps the preview walks", () => {
    expect(stepNumberLine(0, 4)).toBe("STEP 1 OF 4")
    expect(stepNumberLine(3, 4)).toBe("STEP 4 OF 4")
  })

  it("is one-based, as a student reads it", () => {
    expect(stepNumberLine(0, 1)).toBe("STEP 1 OF 1")
  })
})

describe("the two controls", () => {
  it("draws no Back on the first step", () => {
    expect(showsBack(0)).toBe(false)
    expect(showsBack(1)).toBe(true)
  })

  /**
   * NO CONTINUE ON THE LAST STORED STEP, because the step it would move to is
   * Review & submit and that is not built. The canvas always draws it, so
   * this assertion IS the accepted gap — if the review step ever lands, this
   * is the test that should fail.
   */
  it("draws no Continue on the last stored step", () => {
    expect(showsContinue(0, 3)).toBe(true)
    expect(showsContinue(1, 3)).toBe(true)
    expect(showsContinue(2, 3)).toBe(false)
  })

  it("draws neither on a form with one step", () => {
    expect(showsBack(0)).toBe(false)
    expect(showsContinue(0, 1)).toBe(false)
  })
})

describe("where the two controls land", () => {
  it("steps forward and back by one", () => {
    expect(stepAfter(0, 3)).toBe(1)
    expect(stepBefore(2)).toBe(1)
  })

  it("never walks past either end", () => {
    /* Both controls are hidden at the ends, so these are guards rather than
     * paths — and a guard that let the index escape would render nothing. */
    expect(stepAfter(2, 3)).toBe(2)
    expect(stepBefore(0)).toBe(0)
  })

  it("survives a form with no steps at all", () => {
    expect(stepAfter(0, 0)).toBe(0)
  })
})

describe("clampStep", () => {
  /**
   * A STEP CAN BE REMOVED WHILE THE PREVIEW IS OPEN — the Build tab and this
   * one read the same draft — so an index held in state can point past the
   * end.
   */
  it("pulls an index past the end back to the last step", () => {
    expect(clampStep(7, 3)).toBe(2)
  })

  it("pulls a negative index back to the first", () => {
    expect(clampStep(-1, 3)).toBe(0)
  })

  it("leaves a valid index alone", () => {
    expect(clampStep(1, 3)).toBe(1)
  })

  it("answers zero for a form with no steps", () => {
    /* Not -1, which would index nothing and is what `total - 1` gives. */
    expect(clampStep(0, 0)).toBe(0)
    expect(clampStep(5, 0)).toBe(0)
  })
})

describe("the copy the frame carries", () => {
  it("promises that nothing is submitted or billed", () => {
    expect(PREVIEW_BANNER).toBe(
      "Preview of the draft · nothing you enter is submitted or billed"
    )
  })

  it("says the draft is what students will see once published", () => {
    expect(PREVIEW_NOTE).toContain(
      "exactly as students will see it once published"
    )
    expect(PREVIEW_NOTE).toContain("Nothing typed here is saved or billed")
  })
})
