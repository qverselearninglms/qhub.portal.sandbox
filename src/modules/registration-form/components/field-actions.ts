import type { RegistrationField, RegistrationStep } from "../types"

/**
 * THE INSPECTOR'S FOOTER ROW — S9A.3, parts two and three (canvas `:175-182`,
 * view model `ins.moveOn` / `ins.dup` / `ins.delOn` / `ins.del`).
 *
 * One bordered-top row holding three controls: the step this field sits in,
 * Duplicate, and Delete.
 *
 * ===================================================================
 * THE DELETE OFFERS NO UNDO, FOR THE REASON THE STEP REMOVAL DOESN'T
 * ===================================================================
 * The build order names this slice "duplicate + delete-with-Undo". The Undo
 * is not shipped, and not because it was hard: there is nothing honest for it
 * to call.
 *
 *  - `DELETE /draft/fields/{field}` is a hard row delete. The table has no
 *    `deleted_at`, the model does not use SoftDeletes, and no restore route
 *    exists for an ordinary field. The one restore verb the project has
 *    written down is `locked-fields/{key}/restore`, which re-seeds a LOCKED
 *    field from its definition and is itself unbuilt.
 *  - Replaying the delete through `addField` mints a NEW id, lands the field
 *    LAST in its step, and needs a second call to put it back in place.
 *  - WORSE THAN THE STEP CASE, and this is the part that decides it:
 *    `removeField` clears `condition_op` and `condition_value` on every field
 *    whose condition pointed at this one, and the foreign key nulls their
 *    `condition_field_id`. No route rewrites those as a batch, and the
 *    replayed field has a different id, so a conditional that read this
 *    field cannot be restored at all. Part one of this same slice is the
 *    editor that makes registrars author those conditionals.
 *
 * So an Undo here would be a control that silently fails to restore the thing
 * the registrar most wants back. `removedStepToast` records the identical
 * reasoning for the step, and the mount test "the removal toast carries no
 * action" is the arity guard that keeps it honest. This follows both.
 *
 * The deferred-delete alternative — hold the DELETE until the toast expires —
 * is a UI behaviour no canvas draws, and inventing it here is exactly what
 * this project does not do. Escalated to Design instead.
 */

/** The suffix a copy's label carries — the canvas's own word. */
export const COPY_SUFFIX = " (copy)"

/** What the toast says after a copy: a fixed line, with no label in it. */
export const DUPLICATED_TOAST = "Field duplicated."

/** The Duplicate control. */
export const DUPLICATE_LABEL = "Duplicate"

/**
 * The accessible names for the two footer actions (B111 §4).
 *
 * THE VISIBLE WORD IS THE SAME ON EVERY FIELD, so a screen reader moving
 * through the form hears "Duplicate" eleven times with nothing to tell it
 * which field it would act on. §4 names them for the field.
 *
 * WHAT §4 ALSO ASKS FOR IS ALREADY TRUE: role="button", a tab stop, and
 * Enter/Space all come free because these are real `<button>` elements, not
 * the canvas's `<span onClick>`. The canvas added role and tabindex to its
 * spans in this bundle; production never needed them.
 */
export const DUPLICATE_ACCESSIBLE_NAME = "Duplicate this field"
export const DELETE_ACCESSIBLE_NAME = "Delete this field"

/** The Delete control. */
export const DELETE_LABEL = "Delete"

/** The label over the step picker. */
export const STEP_PICKER_LABEL = "Step"

/**
 * The label a copy is created with.
 *
 * NO COLLISION HANDLING, which is the canvas's behaviour: duplicating twice
 * gives "X (copy) (copy)". A numbering scheme would be copy nobody drew.
 *
 * THE SERVER REQUIRES A NON-EMPTY LABEL on this route alone, so a field with
 * no question yet — a legal state everywhere else, and a publish block
 * rather than a refusal — would 422 on the bare suffix. It gets the suffix
 * trimmed to a word instead of an empty string.
 */
export function copyLabel(label: string): string {
  return label.trim() === "" ? COPY_SUFFIX.trim() : `${label}${COPY_SUFFIX}`
}

/**
 * The toast a removal reports, shaped like `removedStepToast`: curly quotes
 * as the canvas writes them, and B106's full stop.
 */
export function removedFieldToast(label: string): string {
  const named = label.trim() === "" ? "This field" : label.trim()

  return `“${named}” deleted.`
}

/**
 * Whether the footer row is drawn at all — the canvas's `moveOn`.
 *
 * NOT THE CONSENT BOX, AND ONLY A FIELD THAT SITS IN A STEP. Both halves are
 * the same fact on the wire: the consent field is carried outside `steps`
 * and its row has a null `step_id`, which is also why the server refuses to
 * move it (`CONSENT_CANNOT_BE_MOVED`) and to copy it
 * (`CONSENT_CANNOT_BE_DUPLICATED`). Finding the field among the steps tests
 * exactly that, rather than comparing against the consent id separately.
 *
 * THERE IS NO SEPARATE GATE ON DUPLICATE, which looks wrong beside the Delete
 * gate and is not. The canvas puts no `locked` test on Duplicate, and the
 * server's guard is an identity check against the ONE consent key rather than
 * `isLocked()` — so matric, faculty, level and the rest all copy, and the copy
 * comes back unlocked and freely editable. The consent box never reaches it
 * because this row is already hidden for it.
 *
 * ONE SHARP EDGE, NOT FIXED HERE: duplicating faculty, level or programme type
 * yields a dropdown with NO options. Their `options` column is null by
 * invariant — the catalogue supplies the list at read time, keyed off
 * `locked_key` — and the copy has no locked key, so the snapshot reads the
 * null column. That is the server's shape, and papering over it on this side
 * would be inventing a list.
 */
export function showsFieldFooter(
  steps: RegistrationStep[],
  field: RegistrationField
): boolean {
  return steps.some((step) =>
    step.fields.some((candidate) => candidate.id === field.id)
  )
}

/**
 * Whether Delete is offered — the canvas's `delOn: !f.locked`.
 *
 * THE CONTROL IS HIDDEN RATHER THAN REFUSED, which is this module's settled
 * pattern for a destructive action the server would turn down: `canRemoveStep`
 * does the same for both of its cases, "prevent the press rather than explain
 * the refusal". `LOCKED_FIELD_CANNOT_BE_REMOVED` keeps its B110 sentence for
 * the race where a field is locked between the read and the press.
 */
export function canDeleteField(field: RegistrationField): boolean {
  return field.locked === null
}

/** The steps a field may be moved to, in the order the strip draws them. */
export function stepChoices(
  steps: RegistrationStep[]
): { id: number; title: string }[] {
  return [...steps]
    .sort((a, b) => a.position - b.position)
    .filter(
      (step): step is RegistrationStep & { id: number } =>
        typeof step.id === "number"
    )
    .map((step) => ({ id: step.id, title: step.title }))
}

/** The step a field currently sits in, or null for one outside the steps. */
export function homeStepId(
  steps: RegistrationStep[],
  field: RegistrationField
): number | null {
  const home = steps.find((step) =>
    step.fields.some((candidate) => candidate.id === field.id)
  )

  return typeof home?.id === "number" ? home.id : null
}

/**
 * The field the inspector should open on after a copy lands.
 *
 * FOUND IN THE ANSWER, NOT RETURNED BY IT. Every builder write answers with
 * the whole draft and never with the row it wrote, so the copy has to be
 * identified from its position: the server puts it in the source's step at
 * `source.position + 1`, and renumbers the step around it.
 *
 * MATCHED ON POSITION AND NOT ON THE LABEL, because a registrar who
 * duplicates the same field twice has two rows with the same label and the
 * second press must select the new one. Returns null rather than guessing if
 * the step is not in the answer.
 */
export function duplicatedFieldId(
  steps: RegistrationStep[],
  source: RegistrationField
): number | null {
  const home = steps.find((step) =>
    step.fields.some((candidate) => candidate.id === source.id)
  )

  if (home === undefined) {
    return null
  }

  const moved = home.fields.find((candidate) => candidate.id === source.id)

  if (moved === undefined) {
    return null
  }

  const copy = home.fields.find(
    (candidate) => candidate.position === moved.position + 1
  )

  return copy?.id ?? null
}

/**
 * Which field the inspector opens on after a delete — the canvas clears the
 * selection outright, falling back to "Click a field to edit it."
 *
 * A FUNCTION RATHER THAN THE LITERAL null, so the call site reads as a
 * decision and a later change ("select the field above") has one place to
 * happen.
 */
export function selectionAfterFieldRemoval(): number | null {
  return null
}
