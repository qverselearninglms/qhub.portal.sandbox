/**
 * THE BUILDER'S CONFIRM DIALOG — B113.1, canvas `:396-408`.
 *
 * ONE SHAPE, DRAWN ONCE, for both destructive actions. It exists because
 * B113 §4 ruled that the field delete confirms first and has no Undo — a
 * hard row delete with no restore route, which also clears the conditionals
 * of every field that depended on the one going, and no replay can put those
 * back. The confirm is the only thing standing between a registrar and that.
 *
 * THE COPY IS HERE AND THE CHROME IS IN `ConfirmDialog.tsx`, the way every
 * other surface in this module splits. Each `confirm*` function answers the
 * three strings the dialog draws, so a caller cannot assemble a dialog with
 * a title from one action and a verb from another.
 */

/** What one confirm asks, and what its destructive button says. */
export type Confirm = {
  /** Written as a question (B113.1). */
  title: string
  body: string
  /** The verb, which is also the button's label. */
  verb: string
}

/**
 * Deleting one field.
 *
 * THE BODY IS THE REASSURANCE, not the warning: what a registrar hesitates
 * over is whether this destroys what students already sent, and it does not.
 * The thing it DOES destroy — the conditionals pointing at this field — is
 * not drawn, and that asymmetry is Design's: the sentence is theirs.
 */
export function confirmFieldDelete(label: string): Confirm {
  return {
    title: `Delete “${label}”?`,
    body: "Answers already submitted keep it.",
    verb: "Delete",
  }
}

/**
 * Removing one step, which takes its questions with it.
 *
 * THE COUNT IS THE STEP'S OWN FIELDS, and the empty step gets a different
 * sentence rather than "Its 0 questions go with it." Singular and plural are
 * both drawn, and the verb differs from the field's — Remove, not Delete,
 * because the control says "Remove step".
 */
export function confirmStepRemove(title: string, questions: number): Confirm {
  return {
    title: `Remove “${title}”?`,
    body:
      questions === 0
        ? "It has no questions."
        : `Its ${questions} ${questions === 1 ? "question goes" : "questions go"} with it. Answers already submitted keep them.`,
    verb: "Remove",
  }
}
