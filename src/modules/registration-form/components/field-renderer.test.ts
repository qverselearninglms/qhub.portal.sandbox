import { describe, expect, it } from "vitest"

import {
  type Answer,
  type RenderableField,
  acceptLine,
  answered,
  controlKind,
  inputType,
  isVisible,
  renderOptions,
  showsHelp,
  showsLabel,
  showsOptional,
  showsRequired,
  visibleFields,
} from "@/modules/registration-form/components/field-renderer"
import { NIGERIAN_STATES } from "@/modules/registration-form/fixed-answers"

const field = (
  id: number,
  over: Partial<RenderableField> = {}
): RenderableField => ({
  id,
  position: id,
  type: "text",
  label: `Field ${id}`,
  help: null,
  required: false,
  locked: null,
  condition: null,
  ...over,
})

const index = (fields: RenderableField[]) =>
  new Map(fields.map((f) => [f.id, f]))

const answers = (pairs: [number, Answer][]) => new Map<number, Answer>(pairs)

describe("controlKind", () => {
  it("draws one text control for the four text-ish types", () => {
    for (const type of ["text", "email", "phone", "number"]) {
      expect(controlKind(type)).toBe("text")
    }
  })

  it("draws a dropdown for a dropdown and for state of origin", () => {
    expect(controlKind("select")).toBe("select")
    expect(controlKind("state")).toBe("select")
  })

  it("draws a single choice for radio and for yes/no", () => {
    /* Yes/No is two radios, not a switch. */
    expect(controlKind("radio")).toBe("radio")
    expect(controlKind("yesno")).toBe("radio")
  })

  it("draws the remaining five on their own", () => {
    expect(controlKind("textarea")).toBe("textarea")
    expect(controlKind("date")).toBe("date")
    expect(controlKind("checks")).toBe("checks")
    expect(controlKind("file")).toBe("file")
    expect(controlKind("note")).toBe("note")
    expect(controlKind("consent")).toBe("consent")
  })

  /**
   * THE PROGRAMME PICKER IS THE FOURTEENTH TYPE AND IS STILL NOT DRAWN HERE —
   * as a FAIL-SAFE now, not as a deferral (B167 §4).
   *
   * The field is rewritten into a `select` or a `note` by
   * `programme-control.ts` before it reaches the renderer, because what it
   * draws depends on the faculty and programme-type answers, which the
   * renderer is never handed. A call site that forgets to rewrite it draws
   * nothing, which is loud in a preview and safe in a form.
   *
   * Falling through to a text box is the failure this still guards: it would
   * quietly offer a free-text answer where a chosen programme belongs, and
   * `RegistrationStudentCreator::programmeFor()` resolves on an exact name,
   * so the typing would make no student and land in the registry's by-hand
   * repair queue.
   */
  it("refuses to guess at the programme picker", () => {
    expect(controlKind("programme")).toBe("unsupported")
    expect(controlKind("programme")).not.toBe("text")
    expect(controlKind("programme")).not.toBe("select")
  })

  it("refuses to guess at a type it has never seen", () => {
    expect(controlKind("signature")).toBe("unsupported")
  })

  it("covers all fourteen palette types, thirteen of them drawn", () => {
    const PALETTE = [
      "text",
      "textarea",
      "email",
      "phone",
      "number",
      "date",
      "select",
      "radio",
      "checks",
      "yesno",
      "state",
      "file",
      "note",
      "consent",
    ]

    expect(PALETTE).toHaveLength(14)
    expect(PALETTE.filter((t) => controlKind(t) === "unsupported")).toEqual([])
  })
})

describe("inputType", () => {
  it("gives each text-ish type the attribute it needs", () => {
    expect(inputType("email")).toBe("email")
    expect(inputType("number")).toBe("number")
    /* `tel` and not `phone`, which is not an input type. */
    expect(inputType("phone")).toBe("tel")
    expect(inputType("text")).toBe("text")
  })

  it("falls back to text for anything else", () => {
    expect(inputType("select")).toBe("text")
  })
})

describe("the label, help and markers", () => {
  it("draws the label on an ordinary question", () => {
    expect(showsLabel("text")).toBe(true)
  })

  it("draws no label for a text block or the consent box", () => {
    /* Both put their words inside the control instead. */
    expect(showsLabel("note")).toBe(false)
    expect(showsLabel("consent")).toBe(false)
  })

  it("draws help where there is help", () => {
    expect(showsHelp(field(1, { help: "Printed on your letter." }))).toBe(true)
    expect(showsHelp(field(1, { help: null }))).toBe(false)
    expect(showsHelp(field(1, { help: "" }))).toBe(false)
  })

  it("draws no help on a text block, which is already prose", () => {
    expect(showsHelp(field(1, { type: "note", help: "Something" }))).toBe(false)
  })

  it("marks a required question and an optional one", () => {
    expect(showsRequired(field(1, { required: true }))).toBe(true)
    expect(showsOptional(field(1, { required: true }))).toBe(false)
    expect(showsRequired(field(1, { required: false }))).toBe(false)
    expect(showsOptional(field(1, { required: false }))).toBe(true)
  })

  it("marks neither on a text block or the consent box", () => {
    /* NOT simply the opposite of required: both markers are off. */
    for (const type of ["note", "consent"]) {
      expect(showsRequired(field(1, { type, required: true }))).toBe(false)
      expect(showsOptional(field(1, { type, required: false }))).toBe(false)
    }
  })
})

describe("renderOptions", () => {
  it("answers the state list for a state field, which the wire omits", () => {
    const state = field(1, { type: "state" })

    expect(state.options).toBeUndefined()
    expect(renderOptions(state)).toEqual(NIGERIAN_STATES)
  })

  it("answers the two words for a yes/no field", () => {
    expect(renderOptions(field(1, { type: "yesno" }))).toEqual(["Yes", "No"])
  })

  it("answers the served options for a dropdown", () => {
    /* For faculty, level and programme type these ARE the fee contract's
     * catalogue, resolved by the snapshot rather than read off the row. */
    expect(
      renderOptions(field(1, { type: "select", options: ["Science", "Arts"] }))
    ).toEqual(["Science", "Arts"])
  })

  it("prefers the type's fixed list over a stray options key", () => {
    expect(
      renderOptions(field(1, { type: "yesno", options: ["Maybe"] }))
    ).toEqual(["Yes", "No"])
  })

  it("answers nothing for a type with no options", () => {
    expect(renderOptions(field(1, { type: "text" }))).toEqual([])
  })
})

describe("acceptLine", () => {
  it("names the types and the cap", () => {
    expect(
      acceptLine(field(1, { type: "file", accept: ["PDF", "JPG"], maxMB: 2 }))
    ).toBe("PDF, JPG · up to 2 MB")
  })

  it("says nothing rather than half a sentence", () => {
    /* Both keys are pruned by type, so a non-file field has neither. */
    expect(acceptLine(field(1, { type: "text" }))).toBeNull()
    expect(
      acceptLine(field(1, { type: "file", accept: [], maxMB: 2 }))
    ).toBeNull()
    expect(
      acceptLine(field(1, { type: "file", accept: ["PDF"], maxMB: null }))
    ).toBeNull()
  })
})

describe("answered", () => {
  it("counts text that is not blank once trimmed", () => {
    expect(answered("Ada")).toBe(true)
    expect(answered("")).toBe(false)
    expect(answered("   ")).toBe(false)
  })

  it("counts a non-empty list", () => {
    expect(answered(["Science"])).toBe(true)
    expect(answered([])).toBe(false)
  })

  it("counts only a ticked consent box", () => {
    expect(answered(true)).toBe(true)
    expect(answered(false)).toBe(false)
  })

  it("counts nothing for an absent answer", () => {
    expect(answered(null)).toBe(false)
    expect(answered(undefined)).toBe(false)
  })

  it("counts a zero, which is a number a student typed", () => {
    /* `trim("0") !== ""`, which is what the server's predicate answers. */
    expect(answered("0")).toBe(true)
  })
})

describe("isVisible", () => {
  const plain = field(10, { type: "yesno" })

  it("shows a field with no condition", () => {
    expect(isVisible(index([plain]), 10, answers([]))).toBe(true)
  })

  /**
   * THE TWO UNKNOWNS GO OPPOSITE WAYS, and that asymmetry is the server's.
   */
  it("hides a field that is not in the form at all", () => {
    expect(isVisible(index([plain]), 999, answers([]))).toBe(false)
  })

  it("shows a field whose condition names a source the form does not carry", () => {
    /* The checklist blocks on a deleted source, so a published form should
     * not hold one — this is what happens if it does. */
    const orphan = field(11, {
      condition: { fieldId: 404, op: "is", value: "Yes" },
    })

    expect(isVisible(index([orphan]), 11, answers([]))).toBe(true)
  })

  it("shows a dependant when the source answers the value", () => {
    const dependant = field(11, {
      condition: { fieldId: 10, op: "is", value: "Yes" },
    })

    expect(
      isVisible(index([plain, dependant]), 11, answers([[10, "Yes"]]))
    ).toBe(true)
  })

  it("hides it when the source answers something else", () => {
    const dependant = field(11, {
      condition: { fieldId: 10, op: "is", value: "Yes" },
    })

    expect(
      isVisible(index([plain, dependant]), 11, answers([[10, "No"]]))
    ).toBe(false)
  })

  it("hides it while the source is unanswered", () => {
    const dependant = field(11, {
      condition: { fieldId: 10, op: "is", value: "Yes" },
    })

    expect(isVisible(index([plain, dependant]), 11, answers([]))).toBe(false)
  })

  /**
   * "IS NOT" WANTS AN ANSWER AS WELL AS A DIFFERENT ONE. An unanswered source
   * does not satisfy it — which a naive `!equal` gets backwards, and which is
   * the difference between a blank form showing a field and hiding it.
   */
  it("hides an is-not dependant while the source is unanswered", () => {
    const dependant = field(11, {
      condition: { fieldId: 10, op: "not", value: "Yes" },
    })

    expect(isVisible(index([plain, dependant]), 11, answers([]))).toBe(false)
  })

  it("shows an is-not dependant once the source answers differently", () => {
    const dependant = field(11, {
      condition: { fieldId: 10, op: "not", value: "Yes" },
    })

    expect(
      isVisible(index([plain, dependant]), 11, answers([[10, "No"]]))
    ).toBe(true)
  })

  it("hides an is-not dependant when the source answers the value", () => {
    const dependant = field(11, {
      condition: { fieldId: 10, op: "not", value: "Yes" },
    })

    expect(
      isVisible(index([plain, dependant]), 11, answers([[10, "Yes"]]))
    ).toBe(false)
  })

  it("reads is-answered as any answer at all", () => {
    const dependant = field(11, {
      condition: { fieldId: 10, op: "filled", value: null },
    })
    const held = index([plain, dependant])

    expect(isVisible(held, 11, answers([]))).toBe(false)
    expect(isVisible(held, 11, answers([[10, "No"]]))).toBe(true)
    /* Any answer, including one the condition names no value for. */
    expect(isVisible(held, 11, answers([[10, "Anything"]]))).toBe(true)
  })

  /**
   * A CONDITION WITH NO VALUE IS THE DEFAULT STATE OF A NEW ONE, not an edge
   * case. Switching the toggle on sends `value: ""`, and
   * ConvertEmptyStringsToNull stores that as null — so every freshly-created
   * condition reads back `{ op: "is", value: null }` until the registrar
   * picks an answer.
   *
   * The comparison therefore has to treat a null wanted-value as the EMPTY
   * STRING and not as the word "null": the dependant shows while the source
   * is unanswered and hides once it is answered with anything, which is what
   * the publish checklist warns about ("pick the answer it depends on").
   */
  it("compares a condition with no value against the empty answer", () => {
    const dependant = field(11, {
      condition: { fieldId: 10, op: "is", value: null },
    })
    const held = index([plain, dependant])

    expect(isVisible(held, 11, answers([]))).toBe(true)
    expect(isVisible(held, 11, answers([[10, ""]]))).toBe(true)
    expect(isVisible(held, 11, answers([[10, "Yes"]]))).toBe(false)
  })

  it("compares an is-not with no value the same way", () => {
    const dependant = field(11, {
      condition: { fieldId: 10, op: "not", value: null },
    })
    const held = index([plain, dependant])

    /* Unanswered fails the `answered` half, so it is hidden; an answer that
     * is not empty satisfies both halves. */
    expect(isVisible(held, 11, answers([]))).toBe(false)
    expect(isVisible(held, 11, answers([[10, "Yes"]]))).toBe(true)
  })

  it("matches membership for a checkbox source", () => {
    const source = field(10, { type: "checks", options: ["A", "B"] })
    const dependant = field(11, {
      condition: { fieldId: 10, op: "is", value: "B" },
    })
    const held = index([source, dependant])

    expect(isVisible(held, 11, answers([[10, ["A", "B"]]]))).toBe(true)
    expect(isVisible(held, 11, answers([[10, ["A"]]]))).toBe(false)
  })

  /**
   * A HIDDEN SOURCE HIDES ITS DEPENDANT. Without the recursion a chain's tail
   * shows while its head is hidden — a field whose reason for existing is not
   * on screen.
   */
  it("hides a dependant whose source is itself hidden", () => {
    const top = field(10, { type: "yesno" })
    const middle = field(11, {
      type: "yesno",
      condition: { fieldId: 10, op: "is", value: "Yes" },
    })
    const tail = field(12, {
      condition: { fieldId: 11, op: "is", value: "Yes" },
    })
    const held = index([top, middle, tail])

    /* The tail's own source answers "Yes", so only the recursion can hide
     * it — the middle field is not shown, because the top is unanswered. */
    expect(isVisible(held, 12, answers([[11, "Yes"]]))).toBe(false)
    expect(
      isVisible(
        held,
        12,
        answers([
          [10, "Yes"],
          [11, "Yes"],
        ])
      )
    ).toBe(true)
  })

  it("hides a field that depends on itself", () => {
    const loop = field(10, {
      condition: { fieldId: 10, op: "is", value: "Yes" },
    })

    expect(isVisible(index([loop]), 10, answers([[10, "Yes"]]))).toBe(false)
  })

  it("hides both halves of a two-field cycle rather than hanging", () => {
    const a = field(10, { condition: { fieldId: 11, op: "is", value: "Yes" } })
    const b = field(11, { condition: { fieldId: 10, op: "is", value: "Yes" } })
    const held = index([a, b])

    expect(
      isVisible(
        held,
        10,
        answers([
          [10, "Yes"],
          [11, "Yes"],
        ])
      )
    ).toBe(false)
    expect(
      isVisible(
        held,
        11,
        answers([
          [10, "Yes"],
          [11, "Yes"],
        ])
      )
    ).toBe(false)
  })

  it("does not let one lookup's guard leak into the next", () => {
    /* `visiting` is copied rather than mutated, so two fields sharing a
     * source are both answered on their own merits. */
    const source = field(10, { type: "yesno" })
    const first = field(11, {
      condition: { fieldId: 10, op: "is", value: "Yes" },
    })
    const second = field(12, {
      condition: { fieldId: 10, op: "is", value: "Yes" },
    })
    const held = index([source, first, second])
    const given = answers([[10, "Yes"]])

    expect(isVisible(held, 11, given)).toBe(true)
    expect(isVisible(held, 12, given)).toBe(true)
  })
})

describe("visibleFields", () => {
  it("orders by position and not by the order it was handed", () => {
    const one = field(10, { position: 2 })
    const two = field(11, { position: 1 })

    expect(
      visibleFields([one, two], [one, two], answers([])).map((f) => f.id)
    ).toEqual([11, 10])
  })

  it("drops the fields these answers hide", () => {
    const source = field(10, { type: "yesno", position: 1 })
    const dependant = field(11, {
      position: 2,
      condition: { fieldId: 10, op: "is", value: "Yes" },
    })

    expect(
      visibleFields([source, dependant], [source, dependant], answers([])).map(
        (f) => f.id
      )
    ).toEqual([10])

    expect(
      visibleFields(
        [source, dependant],
        [source, dependant],
        answers([[10, "Yes"]])
      ).map((f) => f.id)
    ).toEqual([10, 11])
  })

  /**
   * THE WHOLE FORM IS THE INDEX, NOT THE STEP. A condition can name a source
   * on an earlier step, so resolving it against the step alone would treat
   * every cross-step source as missing — and an unknown source shows its
   * dependant, so every one of them would appear unconditionally.
   */
  it("resolves a source that sits on an earlier step", () => {
    const earlier = field(10, { type: "yesno", position: 1 })
    const here = field(20, {
      position: 1,
      condition: { fieldId: 10, op: "is", value: "Yes" },
    })

    expect(visibleFields([earlier, here], [here], answers([]))).toEqual([])
    expect(
      visibleFields([earlier, here], [here], answers([[10, "Yes"]])).map(
        (f) => f.id
      )
    ).toEqual([20])
  })
})
