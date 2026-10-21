import type {
  RegistrationField,
  RegistrationPaletteRow,
  RegistrationStep,
} from "../types"

import { fixedAnswers } from "../fixed-answers"

/**
 * THE CONDITIONAL VISIBILITY EDITOR — S9A.3, the last of the Build tab's
 * controls (canvas `:160-171`, view model `ins.cond*`).
 *
 * ===================================================================
 * THE ONE REFUSAL A REGISTRAR REACHES RATHER THAN IS PREVENTED FROM
 * ===================================================================
 * Every other inspector control is gated so its refusal cannot be provoked:
 * a locked field's Required toggle is dimmed, `placeholder` is only drawn
 * where the flag allows it. This one cannot be gated the same way, because
 * the rule it breaks is about ORDER, and order changes after the condition is
 * set. A condition that was legal when saved becomes illegal when the step
 * strip moves its source below it — which is why
 * `CONDITION_MUST_REFERENCE_EARLIER_FIELD` is raised by the two reorders and
 * the move as well as by this editor (`reassertConditions()`).
 *
 * So the editor offers only legal sources, and the refusal still exists for
 * the path the editor does not own.
 *
 * ===================================================================
 * EARLIER IS THE SERVER'S COMPARISON, NOT THE ARRAY'S ORDER
 * ===================================================================
 * `isEarlier()` compares (step position, field position) and returns false
 * for the field itself and for anything whose step is null. This module
 * compares the same two numbers rather than trusting the order the payload
 * arrived in: the snapshot sorts today, and a client that offered a source
 * the server calls later would 422 on save with a sentence about an order the
 * registrar never saw.
 *
 * The consent field has no `step_id` at all, so it can be neither a source
 * nor carry a condition — which is also `takesCondition`, the served flag
 * this module gates the whole section on (`$type !== self::CONSENT`).
 */

/** The toggle's label. */
export const CONDITION_TOGGLE_LABEL = "Only show this field when…"

/** The note under the three selects. */
export const CONDITION_NOTE =
  "Only earlier fields can be used. A hidden field is never required and its answer isn't kept."

/**
 * What the toggle says when there is nothing to depend on.
 *
 * A TOAST, NOT A DISABLED TOGGLE: the canvas calls `this.say(...)` rather
 * than dimming the switch, because "there is no earlier field" is a fact
 * about the form's shape and not about this field, and it stops being true as
 * soon as a field is added above.
 */
export const NO_EARLIER_FIELD = "No earlier field to depend on"

/** The empty row at the head of the value select. */
export const CONDITION_VALUE_PROMPT = "Choose…"

/** The free-text value box's placeholder. */
export const CONDITION_VALUE_PLACEHOLDER = "value"

/** The operator that compares against nothing. */
export const OP_ANSWERED = "filled"

/**
 * The three operators, with the words the canvas draws for them.
 *
 * THE VALUES ARE THE SERVER'S (`FieldPalette::CONDITION_OPS` is `['is',
 * 'not', 'filled']`, and `condition.op` is validated `Rule::in` that list);
 * the labels are drawn copy, and "is not" and "is answered" are neither of
 * them the enum value.
 */
export const CONDITION_OPERATORS: { value: string; label: string }[] = [
  { value: "is", label: "is" },
  { value: "not", label: "is not" },
  { value: OP_ANSWERED, label: "is answered" },
]

/** One field offered as a condition source. */
export type ConditionSource = {
  id: number
  label: string
}

/**
 * Whether the section is drawn at all — the served flag.
 *
 * The canvas's own gate is `!isC && !!w`: not the consent box, and located in
 * a step. `takesCondition` is the first half, and the second is implied —
 * a field this function is asked about came out of a step's `fields`.
 */
export function conditionSectionShown(
  row: RegistrationPaletteRow | undefined
): boolean {
  return row?.takesCondition ?? false
}

/**
 * The fields this one may depend on, nearest-last.
 *
 * NEAREST-LAST MATTERS: turning the toggle on picks the LAST entry, which is
 * the field directly above — the canvas's `before[before.length - 1]`. A
 * first-entry default would reach to the top of the form for no reason.
 */
export function earlierSources(
  steps: RegistrationStep[],
  field: RegistrationField,
  palette: RegistrationPaletteRow[]
): ConditionSource[] {
  const home = steps.find((step) =>
    step.fields.some((candidate) => candidate.id === field.id)
  )

  if (home === undefined) {
    return []
  }

  const sourceTypes = new Set(
    palette.filter((row) => row.canBeConditionSource).map((row) => row.type)
  )

  const out: ConditionSource[] = []

  for (const step of [...steps].sort((a, b) => a.position - b.position)) {
    if (step.position > home.position) {
      continue
    }

    for (const candidate of [...step.fields].sort(
      (a, b) => a.position - b.position
    )) {
      /*
       * THIS ALSO EXCLUDES THE FIELD FROM ITSELF, and there is no separate id
       * check above it for that reason. `home` is by construction the step
       * holding this field, so the field meets itself only on this branch,
       * where `position >= position` is true for every value. An id guard
       * was written here first and no mutation of it could be made to fail a
       * test — not a gap in the tests but a branch nothing reaches, so it
       * came out rather than staying as a line claiming to do work.
       *
       * `isEarlier()` keeps its own `$candidate->id === $field->id` test,
       * equally subsumed by its `position <` comparison. The server can be
       * handed any two rows by a caller; this function is handed one form's
       * own `steps`.
       */
      if (
        step.position === home.position &&
        candidate.position >= field.position
      ) {
        continue
      }

      if (!sourceTypes.has(candidate.type)) {
        continue
      }

      out.push({ id: candidate.id, label: candidate.label })
    }
  }

  return out
}

/**
 * The answers a source offers, which is what decides the value control.
 *
 * THREE ORIGINS, IN THIS ORDER: a type-fixed list (yes/no, state of origin —
 * see `fixed-answers.ts` for why those are not on the wire), then the served
 * `options`, which for faculty, level and programme type is already the fee
 * contract's catalogue and not the row. Nothing else offers a closed set.
 */
export function sourceAnswers(source: RegistrationField | undefined): string[] {
  if (source === undefined) {
    return []
  }

  return fixedAnswers(source.type) ?? source.options ?? []
}

export type ConditionValueControl = {
  kind: "none" | "select" | "text"
  options: string[]
}

/**
 * Which value control the condition row draws.
 *
 * `none` for "is answered", which compares against nothing — the server
 * nulls `condition_value` on read for exactly that operator. Otherwise a
 * select when the source has a closed answer set and a text box when it does
 * not, which is the canvas's `cValSel` / `cValText` pair.
 */
export function conditionValueControl(
  source: RegistrationField | undefined,
  op: string
): ConditionValueControl {
  if (op === OP_ANSWERED) {
    return { kind: "none", options: [] }
  }

  const options = sourceAnswers(source)

  return options.length > 0
    ? { kind: "select", options }
    : { kind: "text", options: [] }
}

/** The condition a freshly-switched-on toggle saves, or null when it cannot. */
export type ConditionPatch = {
  condition: { fieldId: number; op: string; value: string } | null
}

/**
 * What switching the toggle ON sends, or null when there is nothing to
 * depend on — in which case the caller shows `NO_EARLIER_FIELD` and sends
 * nothing.
 */
export function conditionOnPatch(
  sources: ConditionSource[]
): ConditionPatch | null {
  const nearest = sources[sources.length - 1]

  if (nearest === undefined) {
    return null
  }

  return { condition: { fieldId: nearest.id, op: "is", value: "" } }
}

/** What switching the toggle OFF sends. */
export function conditionOffPatch(): ConditionPatch {
  return { condition: null }
}

/**
 * What changing the SOURCE sends — the value is dropped.
 *
 * A VALUE CHOSEN FROM ONE SOURCE'S ANSWERS IS MEANINGLESS AGAINST ANOTHER'S.
 * The canvas clears it on this change alone (`cFieldCh` passes `val: ""`
 * while `cOpCh` and `cValCh` carry the rest of the condition through), and
 * the publish checklist then warns that the condition has no value, which is
 * the true state.
 */
export function conditionSourcePatch(
  fieldId: number,
  op: string
): ConditionPatch {
  return { condition: { fieldId, op, value: "" } }
}

/**
 * What changing the OPERATOR sends — the value is kept.
 *
 * Kept even when the new operator is "is answered", which ignores it: the
 * snapshot answers `value: null` for that operator regardless of the column,
 * so the next read shows the right thing, and switching back to "is" without
 * having to re-pick is the canvas's behaviour.
 */
export function conditionOpPatch(
  fieldId: number,
  op: string,
  value: string | null
): ConditionPatch {
  return { condition: { fieldId, op, value: value ?? "" } }
}

/** What choosing a value sends. */
export function conditionValuePatch(
  fieldId: number,
  op: string,
  value: string
): ConditionPatch {
  return { condition: { fieldId, op, value } }
}
