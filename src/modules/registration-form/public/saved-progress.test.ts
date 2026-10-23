import { describe, expect, it, vi } from "vitest"

import type { Answer } from "@/modules/registration-form/components/field-renderer"
import {
  type ProgressStore,
  clearProgress,
  progressKey,
  readProgress,
  wasResumed,
  writeProgress,
} from "@/modules/registration-form/public/saved-progress"

/**
 * WHAT THE DEVICE REMEMBERS — S9B.3.
 *
 * EVERY READ IS A READ OF SOMETHING UNTRUSTED. The key is one anybody can
 * write, the value may be an older version of this form's, and the access
 * itself throws in a private window — so most of this file is about what
 * happens when what comes back is not what was written.
 */

/** A store in memory, which is the happy path. */
const store = (seed: Record<string, string> = {}): ProgressStore => {
  const held = new Map(Object.entries(seed))

  return {
    getItem: (key) => held.get(key) ?? null,
    setItem: (key, value) => void held.set(key, value),
    removeItem: (key) => void held.delete(key),
  }
}

/** A store that throws on every access, as a blocked one does. */
const blocked = (): ProgressStore => ({
  getItem: () => {
    throw new DOMException("The operation is insecure.")
  },
  setItem: () => {
    throw new DOMException("QuotaExceededError")
  },
  removeItem: () => {
    throw new DOMException("The operation is insecure.")
  },
})

const held = (value: unknown) =>
  store({ [progressKey("kasu")]: JSON.stringify(value) })

describe("the key it writes under", () => {
  it("carries the slug, so two schools do not share one draft", () => {
    expect(progressKey("kasu")).toBe("qv-form-progress:kasu")
    expect(progressKey("abu")).not.toBe(progressKey("kasu"))
  })
})

describe("keeping answers and reading them back", () => {
  it("returns what was kept", () => {
    const shelf = store()

    writeProgress(
      "kasu",
      {
        answers: new Map<number, Answer>([
          [10, "Okafor"],
          [11, ["A", "B"]],
        ]),
        step: 1,
      },
      shelf,
      1_793_000_000_000
    )

    expect(readProgress("kasu", shelf)).toEqual({
      answers: new Map<number, unknown>([
        [10, "Okafor"],
        [11, ["A", "B"]],
      ]),
      step: 1,
    })
  })

  it("keeps a ticked consent box and a cleared answer", () => {
    const shelf = store()

    writeProgress(
      "kasu",
      {
        answers: new Map<number, Answer>([
          [99, true],
          [10, null],
        ]),
        step: 2,
      },
      shelf,
      0
    )

    expect(readProgress("kasu", shelf)?.answers).toEqual(
      new Map<number, unknown>([
        [99, true],
        [10, null],
      ])
    )
  })

  it("has nothing to say about a form never started", () => {
    expect(readProgress("kasu", store())).toBeNull()
  })

  it("writes under the slug's own key and reads only that one", () => {
    const shelf = store()

    writeProgress(
      "abu",
      { answers: new Map<number, Answer>([[10, "x"]]), step: 0 },
      shelf,
      0
    )

    expect(readProgress("kasu", shelf)).toBeNull()
    expect(readProgress("abu", shelf)?.answers.get(10)).toBe("x")
  })
})

describe("a store that will not cooperate", () => {
  /**
   * READING THROWS IN A PRIVATE WINDOW — it does not return null, it throws.
   * A form that fell over on load because a student browses privately would be
   * the most expensive possible way to lose a registration.
   */
  it("reads a throwing store as nothing saved", () => {
    expect(readProgress("kasu", blocked())).toBeNull()
  })

  it("lets a failed save pass without taking the form down", () => {
    expect(() =>
      writeProgress(
        "kasu",
        { answers: new Map<number, Answer>([[10, "x"]]), step: 0 },
        blocked(),
        0
      )
    ).not.toThrow()
  })

  it("lets a failed clear pass too", () => {
    expect(() => clearProgress("kasu", blocked())).not.toThrow()
  })

  /** And no store at all is the same as an empty one. */
  it("treats an absent store as nothing saved", () => {
    expect(readProgress("kasu", null)).toBeNull()
    expect(() =>
      writeProgress("kasu", { answers: new Map(), step: 0 }, null, 0)
    ).not.toThrow()
    expect(() => clearProgress("kasu", null)).not.toThrow()
  })
})

describe("a value this form did not write", () => {
  it("reads unparseable text as nothing saved", () => {
    expect(
      readProgress("kasu", store({ [progressKey("kasu")]: "not json" }))
    ).toBeNull()
  })

  it("reads a value of the wrong kind as nothing saved", () => {
    for (const value of [null, 7, "text", true, []]) {
      expect(readProgress("kasu", held(value))).toBeNull()
    }
  })

  it("reads an object with no answers map as nothing saved", () => {
    for (const value of [{}, { step: 2 }, { ans: "x" }, { ans: null }]) {
      expect(readProgress("kasu", held(value))).toBeNull()
    }
  })

  /**
   * A FIELD ID IS A POSITIVE INTEGER, and JSON object keys are strings — so a
   * key that is not one is dropped rather than becoming `NaN`, which would be
   * a map key no field could ever match and an answer that could never be
   * seen or cleared.
   */
  it("drops answers whose key is not a field id", () => {
    const read = readProgress(
      "kasu",
      held({
        ans: {
          "10": "kept",
          abc: "dropped",
          "-1": "dropped",
          "1.5": "dropped",
          "0": "dropped",
        },
        step: 0,
      })
    )

    expect([...(read?.answers.keys() ?? [])]).toEqual([10])
    expect([...(read?.answers.keys() ?? [])].some(Number.isNaN)).toBe(false)
  })

  /** And answers whose VALUE is not a shape this form produces. */
  it("drops answers of an impossible shape", () => {
    const read = readProgress(
      "kasu",
      held({
        ans: {
          "10": "kept",
          "11": 7,
          "12": { a: 1 },
          "13": [1, 2],
          "14": ["ok"],
        },
        step: 0,
      })
    )

    expect([...(read?.answers.keys() ?? [])]).toEqual([10, 14])
  })

  it("reads a step that is not a number as the first step", () => {
    expect(
      readProgress("kasu", held({ ans: { "10": "x" }, step: "two" }))?.step
    ).toBe(0)
  })

  /**
   * AN OUT-OF-RANGE STEP IS KEPT HERE AND CLAMPED BY THE CALLER
   * (`student-form.ts`'s `clampStep`), because this module does not know how
   * many steps the form has — it is told the slug, not the payload.
   */
  it("passes a step it cannot judge straight through", () => {
    expect(
      readProgress("kasu", held({ ans: { "10": "x" }, step: 99 }))?.step
    ).toBe(99)
  })
})

describe("starting over", () => {
  it("forgets this form and leaves the other one alone", () => {
    const shelf = store()

    writeProgress(
      "kasu",
      { answers: new Map<number, Answer>([[10, "x"]]), step: 1 },
      shelf,
      0
    )
    writeProgress(
      "abu",
      { answers: new Map<number, Answer>([[10, "y"]]), step: 1 },
      shelf,
      0
    )

    clearProgress("kasu", shelf)

    expect(readProgress("kasu", shelf)).toBeNull()
    expect(readProgress("abu", shelf)?.answers.get(10)).toBe("y")
  })

  it("removes the slug's own key", () => {
    const removeItem = vi.fn()

    clearProgress("kasu", { ...store(), removeItem })

    expect(removeItem).toHaveBeenCalledWith("qv-form-progress:kasu")
  })
})

describe("whether to welcome a student back", () => {
  /**
   * AN EMPTY DRAFT IS NOT A RESUME. The canvas requires at least one answer,
   * and the distinction is the student's own: a saved step with nothing typed
   * is a form they opened, not one they started.
   */
  it("welcomes back only a student who had entered something", () => {
    expect(
      wasResumed({ answers: new Map<number, Answer>([[10, "x"]]), step: 0 })
    ).toBe(true)
    expect(wasResumed({ answers: new Map(), step: 2 })).toBe(false)
    expect(wasResumed(null)).toBe(false)
  })
})
