import type { RegistrationField, RegistrationPaletteRow } from "../types"

import { FIELD_TYPE_LABELS } from "./field-palette"

/**
 * THE FIELD INSPECTOR — S9A.2c, part one: the identity, the two text areas,
 * the placeholder and the Required toggle (canvas `:132-184`, view model
 * `out.ins`).
 *
 * ===================================================================
 * CAPABILITY COMES FROM THE SERVED FLAGS; WORDING COMES FROM THE TYPE
 * ===================================================================
 * The canvas decides both from type lists — `phOn` is
 * `["text","textarea","email","phone","number"].indexOf(f.type) >= 0` and
 * `reqOn` is `f.type !== "note" && !isC`. Those happen to match
 * `takesPlaceholder` and `takesRequired` today, and the flags are the
 * server's own: `applyAttributes()` consults them on every write, and
 * `placeholder` is one of only two attributes it REFUSES on a type that does
 * not take it. A list here would be a second copy of a rule the payload must
 * already agree with.
 *
 * The LABELS are different in kind — "Heading" versus "Question" is copy, not
 * capability, and no flag expresses it. Those stay keyed on the type.
 *
 * ===================================================================
 * WHAT IS NOT HERE
 * ===================================================================
 * Options, the length bounds, the file rules and the conditional are the rest
 * of 2c. The inspector's REFUSALS are blocked: not one of its seven typed
 * codes has a drawn sentence, which `RegistrationFormRefusal` itself states
 * is by design — "NO USER-VISIBLE SENTENCE IS COMPOSED HERE. Every refusal
 * the registrar reads is drawn in the canvas" — and the canvas draws none of
 * them. Requested of Design.
 */

/** What the panel says with nothing selected. */
export const INSPECTOR_EMPTY = "Click a field to edit it."

/**
 * The badge the PANEL draws on a locked field — the fixed word, and not the
 * served `lockedBadge`.
 *
 * THE ASYMMETRY WITH THE FIELD ROW IS THE CANVAS'S OWN, and it looks enough
 * like a bug to be worth naming: the row composes the fee-aware badge
 * ("LOCKED · USED FOR FEES" for the four fee fields, canvas `:450`) and reads
 * the server's `lockedBadge` to get it, while the panel's badge is the
 * literal string "LOCKED" with no condition on it at all (canvas `:135`). So
 * for state, faculty, level and programme type the two badges on screen
 * differ, by design: the row is a dense list where the fee role has to be
 * legible at a glance, and the panel already explains the whole of it in the
 * reason note directly underneath.
 *
 * Reading `lockedBadge` here instead would be a reasonable-looking change
 * that silently diverges from the drawing. It is not one.
 */
export const LOCKED_BADGE = "LOCKED"

/**
 * The sentence that follows a locked field's reason — the canvas's own fixed
 * tail, which it appends to every reason.
 *
 * IT IS TRUE OF EVERY LOCKED FIELD and is therefore not part of the reason:
 * `LOCKED_FIELD_CANNOT_BE_OPTIONAL` refuses `required: false` on any of the
 * eleven, and the delete refuses them all, while the label and the step are
 * freely editable.
 */
export const LOCKED_TAIL =
  " It can be renamed and moved, not removed or made optional."

/** The help textarea's placeholder. */
export const HELP_PLACEHOLDER = "Shown under the field"

/**
 * The panel's heading — the field's drawn type name.
 *
 * FALLS BACK TO THE RAW TYPE rather than an empty heading. Unlike the palette,
 * where an unlabelled type is simply not offered, a field of that type can
 * already exist on a form — so the panel has to name it somehow, and the enum
 * value is at least true.
 */
export function inspectorHeading(field: RegistrationField): string {
  return FIELD_TYPE_LABELS[field.type] ?? field.type
}

/**
 * The locked note, or null for an ordinary field.
 *
 * THE REASON IS THE SERVER'S (`lockedReason`), and the tail is the canvas's.
 * A locked field whose reason the API left null still gets the tail, because
 * the tail is what the badge means — and a badge with no explanation is the
 * state the canvas never draws.
 */
export function lockedNote(field: RegistrationField): string | null {
  if (field.locked === null) {
    return null
  }

  return `${field.lockedReason ?? ""}${LOCKED_TAIL}`.trimStart()
}

/**
 * The label above the question box (`labelLabel`).
 *
 * KEYED ON THE TYPE, because this is copy: a text block's text is a
 * "Heading", the consent box's is "What the student agrees to", and
 * everything else asks a "Question". No served flag distinguishes them.
 */
export function questionBoxLabel(field: RegistrationField): string {
  if (field.type === "note") {
    return "Heading"
  }

  if (field.type === "consent") {
    return "What the student agrees to"
  }

  return "Question"
}

/** The label above the help box, or null where there is no help box. */
export function helpBoxLabel(field: RegistrationField): string | null {
  /*
   * THE CONSENT BOX HAS NO HELP TEXT, which is the canvas's `helpOn: f.type
   * !== "consent"`. Its own label IS the explanation, so a second line under
   * it would be explaining the explanation.
   */
  if (field.type === "consent") {
    return null
  }

  return field.type === "note" ? "Text" : "Help text"
}

/**
 * Whether the placeholder box is drawn — the SERVED flag, not a type list.
 *
 * `placeholder` is one of the two attributes the server refuses on a type that
 * does not take it, so drawing the box where the flag is false would offer an
 * edit whose every save 422s.
 */
export function showsPlaceholder(
  row: RegistrationPaletteRow | undefined
): boolean {
  return row?.takesPlaceholder ?? false
}

export type RequiredToggle = {
  /** Whether the toggle is drawn at all. */
  shown: boolean
  on: boolean
  /** Whether it can be moved — false on a locked field. */
  enabled: boolean
}

/**
 * The Required toggle (`reqOn` and `req`).
 *
 * A LOCKED FIELD'S TOGGLE IS DRAWN, ON, AND DIMMED rather than hidden — the
 * canvas passes `knob(..., !!f.locked)` whose `dis` makes it a no-op at half
 * opacity. That is the right shape: the field IS required, so hiding the
 * toggle would hide a true fact, and `LOCKED_FIELD_CANNOT_BE_OPTIONAL` is
 * what the server answers if anything tries to turn it off. Dimming prevents
 * the press rather than explaining the refusal — which matters, because that
 * refusal has no drawn sentence either.
 */
export function requiredToggle(
  field: RegistrationField,
  row: RegistrationPaletteRow | undefined
): RequiredToggle {
  return {
    shown: row?.takesRequired ?? false,
    on: field.required,
    enabled: field.locked === null,
  }
}
