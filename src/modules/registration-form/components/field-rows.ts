import type { RegistrationField, RegistrationPaletteRow } from "../types"

import { FIELD_TYPE_LABELS } from "./field-palette"

/**
 * THE FIELD LIST under a step's editor card (canvas field rows, view model
 * `out.fieldRows`) — S9A.2c.
 *
 * ===================================================================
 * THE BADGE AND THE CONDITION LABEL ARE THE SERVER'S
 * ===================================================================
 * The canvas composes both locally. Its locked badge is
 * `Q.FEEKEYS.indexOf(x.locked) >= 0 ? "LOCKED · USED FOR FEES" : "LOCKED"`,
 * and the API already answers exactly those two strings as `lockedBadge`
 * (`LockedField::badgeFor()` → `BADGE_LOCKED` / `BADGE_LOCKED_USED_FOR_FEES`).
 * Recomputing it would mean holding a copy of `LockedField::FEE_KEYS`, and a
 * copy is exactly what goes stale: this sentence used to read "the canvas's
 * own copy is ALREADY WRONG: its `FEEKEYS` carries five entries including
 * 'programme' where the server's carries four." The server's carries FIVE
 * now — B157 §6 made the programme a fee key, and `LockedField::FEE_KEYS`'s
 * own docblock says "The FIVE the fee contract prices against". So the
 * canvas was right and the note was wrong, which is the argument for reading
 * the served badge rather than either list.
 *
 * Likewise the conditional tag names its source field, and the snapshot
 * serves `condition.fieldLabel` for it. Looking the source up among the
 * fields would work only while every step is loaded, and would answer "?" for
 * a source on a step the client has not drawn.
 */

export const FIELDS_EMPTY = "No fields yet — add one below."

/** The type chip on a row — the drawn name, falling back to the raw value. */
export function fieldTypeChip(field: RegistrationField): string {
  return FIELD_TYPE_LABELS[field.type] ?? field.type
}

export type FieldTag = {
  text: string
  color: string
  background: string
}

/**
 * How long a source field's name may be inside a conditional tag — the
 * canvas's own `.slice(0, 22)`, applied AFTER uppercasing.
 */
export const CONDITION_LABEL_MAX = 22

/**
 * The conditional tag's text, or null where the field has no condition.
 *
 * "IF JAMB SCORE ANSWERED", "IF STATE = KADUNA", "IF STATE ≠ KADUNA" — the
 * canvas's three forms, with the operator drawn as a symbol rather than a
 * word for the two comparisons.
 *
 * `filled` IS THE SERVER'S NAME for the answered case (`OP_ANSWERED`), and
 * the three ops are `is`, `not` and `filled`. An op this does not know draws
 * the `=` form, because a tag is better slightly wrong than absent — the row
 * must still say it is conditional.
 */
export function conditionTag(field: RegistrationField): string | null {
  const condition = field.condition

  if (condition === null) {
    return null
  }

  /*
   * AN EMPTY LABEL FALLS BACK TOO, not just a null one. The API defaults a new
   * field's label to the empty string and the checklist carries a block for
   * it ("A field has no question text"), so a condition can genuinely point at
   * a field nobody has named yet — and "IF  ANSWERED" reads as a rendering
   * fault rather than as an unnamed source.
   */
  const named = (condition.fieldLabel ?? "").trim()

  const source = (named === "" ? "?" : named)
    .toUpperCase()
    .slice(0, CONDITION_LABEL_MAX)

  if (condition.op === "filled") {
    return `IF ${source} ANSWERED`
  }

  const operator = condition.op === "not" ? " ≠ " : " = "

  return `IF ${source}${operator}${(condition.value ?? "").toUpperCase()}`
}

/**
 * A row's tags, in the canvas's order: the required flag, then the locked
 * badge, then the condition.
 *
 * THE REQUIRED TAG IS GATED ON THE SERVED FLAG, where the canvas uses
 * `x.type !== "note"`. A text block has no answer to require and
 * `takesRequired` is false for it, so the two agree — but the flag is what
 * the write consults, and a type list here would be a second copy of it.
 */
export function fieldTags(
  field: RegistrationField,
  row: RegistrationPaletteRow | undefined
): FieldTag[] {
  const tags: FieldTag[] = []

  if (row?.takesRequired ?? false) {
    tags.push(
      field.required
        ? { text: "REQUIRED", color: "var(--txt3)", background: "var(--card)" }
        : { text: "OPTIONAL", color: "var(--txt4)", background: "var(--card)" }
    )
  }

  if (field.lockedBadge !== null) {
    tags.push({
      text: field.lockedBadge,
      color: "var(--warn)",
      background: "var(--warn-bg)",
    })
  }

  const condition = conditionTag(field)

  if (condition !== null) {
    tags.push({
      text: condition,
      color: "var(--accent)",
      background: "var(--accent-soft)",
    })
  }

  return tags
}

export type FieldRow = {
  id: number
  type: string
  label: string
  tags: FieldTag[]
  active: boolean
  background: string
  border: string
  upOn: boolean
  downOn: boolean
}

/**
 * The rows of one step's field list.
 *
 * ORDER IS THE SERVER'S, as served — `position` is what the reorder writes
 * and the snapshot returns them ordered by it.
 */
export function fieldRows(
  fields: RegistrationField[],
  palette: RegistrationPaletteRow[],
  selectedId: number | null
): FieldRow[] {
  return fields.map((field, index) => {
    const active = field.id === selectedId
    const row = palette.find((p) => p.type === field.type)

    return {
      id: field.id,
      type: fieldTypeChip(field),
      label: field.label.trim() === "" ? "Untitled field" : field.label,
      tags: fieldTags(field, row),
      active,
      background: active ? "var(--accent-soft)" : "var(--panel)",
      border: active ? "var(--accent-brd)" : "var(--line-strong)",
      upOn: index > 0,
      downOn: index < fields.length - 1,
    }
  })
}

/**
 * The whole field order after a move — what
 * `PUT /draft/steps/{step}/fields/order` takes.
 *
 * THE COMPLETE SET OF THAT STEP'S FIELD IDS AND NOTHING ELSE: a partial order
 * is a 422, and an id from another step is refused. Answers null where the
 * move is not possible, so no write sends an unchanged order.
 */
export function movedFieldIds(
  fields: RegistrationField[],
  fieldId: number,
  direction: "up" | "down"
): number[] | null {
  const ids = fields.map((field) => field.id)
  const from = ids.indexOf(fieldId)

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
