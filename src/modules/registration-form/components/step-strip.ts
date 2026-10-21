import type { RegistrationStep } from "../types"

/**
 * THE STEP STRIP — S9A.2a (canvas markup `:68-86`, view model `:434-447`).
 *
 * ===================================================================
 * THE REVIEW STEP IS IN THE SERVED ARRAY AND IS NOT A ROW
 * ===================================================================
 * `GET /draft` appends Review & submit to `steps` with the literal id
 * `"review"` and `editable: false` — it is not a row in
 * `registration_form_steps`, it is composed by the serializer. The canvas
 * mirrors that structurally: it draws the loop over the stored steps and then
 * draws the review row as a SIBLING after it, so no reorder or remove control
 * can ever reach it.
 *
 * THE SPLIT IS ON `typeof id === "number"`, not on `editable`. Both hold
 * today, but they answer different questions: the id is what the four step
 * verbs take, and narrowing on it is what makes a row's id usable without a
 * cast — whereas `editable` is about whether a title can be changed, which
 * could one day be false for a stored step without making it un-reorderable.
 */

export const STEPS_TITLE = "Steps"
export const STEPS_NOTE = "Students go through them in order."
export const ADD_STEP_LABEL = "+ Add step"
export const REVIEW_SUBLINE = "Always last · answers, fees, consent"

/** What the canvas draws for a step whose title is empty (`:435`). */
export const UNTITLED_STEP = "Untitled step"

/** The title a new step arrives with — the canvas's own (`:441`). */
export const NEW_STEP_TITLE = "New step"

/** The description input's placeholder (`:95`). */
export const STEP_DESCRIPTION_PLACEHOLDER =
  "One line under the step title (optional)"

/** A stored step: the ones the strip draws rows for. */
export type StoredStep = RegistrationStep & { id: number }

/**
 * The stored steps, in served order, with the review step dropped.
 *
 * ORDER IS THE SERVER'S. `position` is what the reorder writes, and the
 * serializer returns them ordered by it — re-sorting here would mean two
 * orders to keep in step, and the one that drew the rows would not be the one
 * the ↑/↓ sent.
 */
export function storedSteps(steps: RegistrationStep[]): StoredStep[] {
  return steps.filter((step): step is StoredStep => typeof step.id === "number")
}

export type StepRow = {
  id: number
  /** The 1-based position, as the mono gutter prints it. */
  n: string
  title: string
  count: string
  active: boolean
  background: string
  border: string
  upOn: boolean
  downOn: boolean
}

/** "3 fields", "1 field" (`:436`). */
export function stepFieldCount(fields: number): string {
  return `${fields} field${fields === 1 ? "" : "s"}`
}

/**
 * The strip's rows (`:434-438`).
 *
 * `upOn` IS `i > 0` AND `downOn` IS `i < length - 1`, over the STORED steps
 * only — so the last stored step has no ↓ even though the review row is drawn
 * below it. Nothing can be moved past Review & submit, and the control that
 * would try is simply absent.
 */
export function stepRows(
  steps: RegistrationStep[],
  selectedId: number | "review" | null
): StepRow[] {
  const stored = storedSteps(steps)

  return stored.map((step, index) => {
    const active = step.id === selectedId

    return {
      id: step.id,
      n: String(index + 1),
      title: step.title.trim() === "" ? UNTITLED_STEP : step.title,
      count: stepFieldCount(step.fields.length),
      active,
      background: active ? "var(--accent-soft)" : "var(--panel)",
      border: active ? "var(--accent-brd)" : "transparent",
      upOn: index > 0,
      downOn: index < stored.length - 1,
    }
  })
}

/**
 * The pinned review row (`:439`).
 *
 * ITS NUMBER IS ONE PAST THE STORED STEPS, which is also what the serializer
 * gives it as `position`. The number is recomputed here rather than read off
 * the served step, because the strip's gutter numbers the rows it drew: if a
 * reorder is in flight the served position could disagree with the row above
 * it for a frame.
 */
export function reviewRow(
  steps: RegistrationStep[],
  selectedId: number | "review" | null
): { n: string; active: boolean; background: string; border: string } {
  const active = selectedId === "review"

  return {
    n: String(storedSteps(steps).length + 1),
    active,
    background: active ? "var(--accent-soft)" : "var(--panel)",
    border: active ? "var(--accent-brd)" : "transparent",
  }
}

/**
 * The whole step order after moving one step up or down — what
 * `PUT /draft/steps/order` takes.
 *
 * THE COMPLETE ORDER, because `stepIds` is validated size-exact against the
 * stored step count: the server will not accept a single move and work out
 * the rest. It also means the review step must NOT be in the list — it has no
 * row to order.
 *
 * ANSWERS NULL WHERE THE MOVE IS NOT POSSIBLE rather than returning the
 * unchanged order: sending an identical order would be a write that changes
 * nothing, and the strip hides the control in those cases anyway.
 */
export function movedStepIds(
  steps: RegistrationStep[],
  stepId: number,
  direction: "up" | "down"
): number[] | null {
  const ids = storedSteps(steps).map((step) => step.id)
  const from = ids.indexOf(stepId)

  if (from === -1) {
    return null
  }

  const to = direction === "up" ? from - 1 : from + 1

  if (to < 0 || to >= ids.length) {
    return null
  }

  const moved = [...ids]

  moved[from] = ids[to] as number
  moved[to] = ids[from] as number

  return moved
}

/**
 * Whether the step editor offers "Remove step" (`:446`).
 *
 * THE CONTROL IS HIDDEN, NOT REFUSED, in both cases the server would refuse —
 * `STEP_HOLDS_LOCKED_FIELDS` and `LAST_STEP_CANNOT_BE_REMOVED`. Neither has a
 * drawn sentence, which is the canvas's own answer to the same question:
 * prevent the press rather than explain the refusal. The locked-field case
 * gets a note instead; the last-step case gets nothing, and that asymmetry is
 * the canvas's.
 */
export function canRemoveStep(
  step: RegistrationStep,
  steps: RegistrationStep[]
): boolean {
  return lockedFieldCount(step) === 0 && storedSteps(steps).length > 1
}

/** How many of a step's fields are locked ones. */
export function lockedFieldCount(step: RegistrationStep): number {
  return step.fields.filter((field) => field.locked !== null).length
}

/**
 * The note beside the hidden Remove control (`:446`), or null.
 *
 * It names the count because the remedy is per-field: the registrar has to
 * move each one, and "move them" is only actionable if they know how many
 * there are.
 */
export function lockedFieldsNote(step: RegistrationStep): string | null {
  const locked = lockedFieldCount(step)

  if (locked === 0) {
    return null
  }

  return `Holds ${locked} locked field${
    locked > 1 ? "s" : ""
  } — move them to another step before this step can be removed.`
}

/**
 * The toast a removal reports (`:447`), with B106's full stop.
 *
 * NO UNDO. The canvas offers one and implements it by restoring a whole-draft
 * snapshot from localStorage; no route can do that. The DELETE is a hard row
 * delete cascading to the step's fields, and replaying it would mint new field
 * ids and orphan every conditional pointing at them — so an Undo button here
 * would be a control that cannot work.
 *
 * THE QUOTES ARE CURLY, as the canvas writes them (U+201C and U+201D), and the
 * title is the one that was removed rather than the one now selected.
 */
export function removedStepToast(title: string): string {
  const named = title.trim() === "" ? UNTITLED_STEP : title.trim()

  return `“${named}” removed.`
}

/**
 * Which step the editor opens on after a removal (`:447`).
 *
 * THE PREVIOUS ONE, OR THE NEXT IF THE FIRST WAS REMOVED — the canvas's
 * `steps[si === 0 ? 1 : si - 1]`, read off the order BEFORE the removal.
 * Answers null when nothing is left to select, which the strip prevents by
 * hiding the control on the last step.
 */
export function selectionAfterRemoval(
  steps: RegistrationStep[],
  removedId: number
): number | null {
  const ids = storedSteps(steps).map((step) => step.id)
  const index = ids.indexOf(removedId)

  if (index === -1 || ids.length < 2) {
    return null
  }

  return (index === 0 ? ids[1] : ids[index - 1]) ?? null
}
