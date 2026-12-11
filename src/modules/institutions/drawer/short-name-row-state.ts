/**
 * THE UNLOCKED SHORT-NAME ROW, AS A PURE FUNCTION
 * ===================================================================
 * Extracted from `ShortNameCard` so that every draft state can be asserted,
 * including the ones a static render cannot reach: `draft` lives in component
 * state, so a test that renders the card to a string only ever sees
 * `draft === null`. The case that most needed pinning — a CLEARED field must
 * not commit the derived name — is exactly one of those.
 *
 * WHY THE ARMING PREDICATE IS NOT `dirty`
 * ===================================================================
 * The canvas draws TWO actions in the unlocked row, not one: `snConfirm` under
 * `snSugg` (MI:2813), which commits the suggestion as-is, and `snSave` under
 * `snDirty` (MI:2814), which commits what was typed. The lift collapsed them
 * into a single button gated on `dirty` alone, so an operator who AGREED with
 * the suggestion could not act on it — the button stayed dead until a
 * character was deleted and retyped to the same string. The commonest case,
 * agreeing, was the one case the card refused.
 *
 * Two things made it dead rather than merely awkward. `dirty` is false with no
 * draft, AND `value` is "" whenever `short_name` is NULL — which is exactly
 * the unconfirmed case — so `valid` tested the empty string and failed too.
 * Hence `candidate`: the value the row is DISPLAYING, which is what a button
 * sitting beside it has to mean.
 *
 * `candidate` is not simply `derived`. A school can hold an unconfirmed
 * `short_name` — `platform:set-short-names` writes the column without stamping
 * `short_name_confirmed_at` (SetTenantShortNames.php:86) — and there the row
 * displays the STORED value, so confirming `derived` would silently change
 * what the operator is looking at.
 *
 * `suggesting` requires `draft === null`, so a CLEARED field is not
 * suggesting: it stays `dirty` with an empty candidate, keeps failing `valid`,
 * and still draws the shape error. Clearing the box cannot accidentally commit
 * the derived name.
 *
 * Outside the suggestion state nothing changed: `candidate` is `value.trim()`
 * and `armed` is the old `dirty && valid`.
 *
 * NOT WIDENED TO THE LOCKED ROW. `locked` stays in the card and still replaces
 * this whole row, as drawn. A locked school that never confirmed a name has no
 * drawn way out; that is filed as `DESIGN_ASKS.md` §10 and is not decided here.
 */

/** MI:8081's shape rule, and `TenantShortName::isValid()`'s. */
const SHAPE = /^[A-Z0-9]{2,20}$/

export type ShortNameRowInput = {
  shortName: string | null
  derived: string
  confirmed: boolean
  /** `null` means untouched; `""` means the operator cleared it. */
  draft: string | null
}

export type ShortNameRowState = {
  /** What the input shows. */
  showing: string
  /** MI:8083 `snSugg` — unconfirmed and untouched, so one press commits. */
  suggesting: boolean
  /** MI:8083 `snDirty`. */
  dirty: boolean
  /** The value a press would send. */
  candidate: string
  valid: boolean
  /** Whether the action may be pressed at all. */
  armed: boolean
}

export function shortNameRowState(input: ShortNameRowInput): ShortNameRowState {
  const stored = input.shortName ?? ""
  const value = input.draft ?? stored
  const showing = value || input.derived
  const dirty = input.draft !== null && input.draft.trim() !== stored
  const suggesting = !input.confirmed && input.draft === null
  const candidate = (suggesting ? showing : value).trim()
  const valid = SHAPE.test(candidate)

  return {
    showing,
    suggesting,
    dirty,
    candidate,
    valid,
    armed: (suggesting || dirty) && valid,
  }
}
