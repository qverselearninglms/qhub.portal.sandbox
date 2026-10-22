import { describe, expect, it } from "vitest"

import {
  confirmFieldDelete,
  confirmStepRemove,
} from "@/modules/registration-form/components/confirm-dialog"

/**
 * THE BUILDER'S CONFIRM COPY — B113.1.
 *
 * Both titles are written as questions and both verbs differ from each
 * other, which is the pair worth pinning: the control that opens the step
 * dialog says "Remove step", and a dialog offering "Delete" there would be
 * answering a question nobody asked.
 */
describe("confirmFieldDelete", () => {
  it("asks about the field by name", () => {
    expect(confirmFieldDelete("Guardian's phone")).toEqual({
      title: "Delete “Guardian's phone”?",
      body: "Answers already submitted keep it.",
      verb: "Delete",
    })
  })

  it("uses the drawn quotes rather than straight ones", () => {
    const { title } = confirmFieldDelete("Full name")

    expect(title).toContain("“Full name”")
    expect(title).not.toContain('"Full name"')
  })

  /** An unlabelled field is a real state — `label` is nullable by decision. */
  it("still asks a question when the field has no label", () => {
    expect(confirmFieldDelete("").title).toBe("Delete “”?")
  })
})

describe("confirmStepRemove", () => {
  it("counts the questions that go with the step", () => {
    expect(confirmStepRemove("About you", 4)).toEqual({
      title: "Remove “About you”?",
      body: "Its 4 questions go with it. Answers already submitted keep them.",
      verb: "Remove",
    })
  })

  it("agrees with itself about one question", () => {
    expect(confirmStepRemove("About you", 1).body).toBe(
      "Its 1 question goes with it. Answers already submitted keep them."
    )
  })

  /**
   * AN EMPTY STEP GETS ITS OWN SENTENCE, not "Its 0 questions go with it."
   * This is reachable: a new step is created empty, and `STEP_ASKS_NOTHING`
   * is a publish block precisely because a registrar can leave one that way.
   */
  it("says an empty step has no questions", () => {
    expect(confirmStepRemove("Untitled", 0).body).toBe("It has no questions.")
  })

  it("asks Remove where the field dialog asks Delete", () => {
    expect(confirmStepRemove("About you", 2).verb).toBe("Remove")
    expect(confirmFieldDelete("Full name").verb).toBe("Delete")
  })
})
