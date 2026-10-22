import type { RegistrationField, RegistrationPaletteRow } from "../types"

/**
 * THE INSPECTOR'S ATTRIBUTE CONTROLS — S9A.2c: the options list, the
 * length/number bounds and the file rules.
 */

/** The pinned options' note — the canvas's own. */
export const PINNED_OPTIONS_NOTE =
  "These match the fee contract's rules so every student can be priced — change them in Fees & contract."

export const ADD_OPTION_LABEL = "+ Add option"

/**
 * The unit the bounds row names — the canvas's `lenUnit`.
 *
 * ONE ROW IN THE CANVAS, TWO HERE. The canvas draws a single bounds row whose
 * unit switches on the type (`f.type === "number" ? "value" : "characters"`)
 * and whose values switch with it; the lift splits it by the served flag,
 * because `takesLengthBounds` and `takesNumberBounds` are the two keys the
 * write is gated on and they are disjoint — `takesLengthBounds` is short and
 * long answer, `takesNumberBounds` is number alone. The unit has to be
 * carried across the split, and the first version of it was not: the number
 * pair drew no unit at all, dropping the word the canvas puts there.
 */
export const BOUNDS_UNIT_CHARACTERS = "characters"
export const BOUNDS_UNIT_VALUE = "value"

/**
 * Whether the length pair is drawn — the served flag AND the lock.
 *
 * THE LOCK IS THE CANVAS'S AND THE LIFT DROPPED IT. `lenOn` is
 * `["text","textarea","number"].indexOf(f.type) >= 0 && !f.locked`, and only
 * the type half was lifted. The consequence is the bad direction of the two
 * CLAUDE.md names: `applyAttributes()` writes `minLength`/`maxLength` inside
 * `if (takesLengthBounds($type))` with NO locked guard, so the control the
 * design never drew for a locked field did not 422 — it SAVED. Four of the
 * eleven are short-answer fields (matric, jamb, surname, first), so a
 * registrar could put a character bound on the matric number, and
 * `RegistrationFormAnswerValidator` would then enforce it against every
 * student.
 */
export function showsLengthBounds(
  field: RegistrationField,
  row: RegistrationPaletteRow | undefined
): boolean {
  return (row?.takesLengthBounds ?? false) && field.locked === null
}

/**
 * Whether the number pair is drawn — the same two conditions.
 *
 * NO LOCKED FIELD IS A NUMBER TODAY, so the lock here changes nothing on real
 * data: the eleven are short answers, an email, a phone, a state, three
 * dropdowns and the consent box. It is still the canvas's condition on the
 * one row it draws, and this is a function rather than a call site, so the
 * case is reachable where it is tested even though the screen cannot reach
 * it.
 */
export function showsNumberBounds(
  field: RegistrationField,
  row: RegistrationPaletteRow | undefined
): boolean {
  return (row?.takesNumberBounds ?? false) && field.locked === null
}

/** The four types a file field may accept, and the four size caps. */
export const ACCEPTED_FILE_TYPES = ["PDF", "JPG", "PNG", "DOCX"]
export const MAX_MEGABYTES = [1, 2, 5, 10]

/**
 * How the options list is drawn: not at all, as read-only chips, or as
 * editable rows.
 *
 * PINNED IS PER FIELD, NOT PER TYPE. Exactly three locked keys have pinned
 * options — faculty, level and programme type — and the server answers it as
 * `optionsPinned` on the field. The canvas decides it from a copied `FEEKEYS`
 * list which carries FIVE entries including "programme", and `state` is in it
 * although `state` is a fee key whose options are NOT pinned. So the copy is
 * wrong twice over; the served flag is not.
 */
export function optionsMode(
  field: RegistrationField,
  row: RegistrationPaletteRow | undefined
): "none" | "pinned" | "editable" {
  if (!(row?.takesOptions ?? false)) {
    return "none"
  }

  return field.optionsPinned ? "pinned" : "editable"
}

/** The label a newly added option arrives with — `"Option " + (n + 1)`. */
export function newOptionLabel(existing: string[]): string {
  return `Option ${existing.length + 1}`
}

/**
 * The options list as it should be SENT.
 *
 * BLANKS ARE DROPPED, because a blank cannot round-trip. `TrimStrings` and
 * `ConvertEmptyStringsToNull` are global and recurse into arrays, so an empty
 * box arrives as `null`, and `'options.*' => ['string', 'max:200']` has no
 * `nullable` — the whole write 422s with a framework error bag rather than a
 * typed refusal. The publish checklist already counts options AFTER
 * blank-stripping, so dropping them here agrees with how they are judged.
 *
 * THE COMMIT POINT IS A BLUR, not a keystroke, which is what makes this safe:
 * clearing a box to retype it does not delete the row mid-edit. The ✕ is the
 * way to remove one.
 */
export function optionsToSend(options: string[]): string[] {
  return options
    .map((option) => option.trim())
    .filter((option) => option !== "")
}

/**
 * A length or number bound as it should be SENT — null for a cleared box.
 *
 * ===================================================================
 * SENDING 0 FOR A CLEARED BOX BLOCKS EVERY REGISTRATION
 * ===================================================================
 * The canvas writes `+v || 0`, so clearing the box stores 0. The server
 * stores 0 as 0 — only an explicit `null` clears the bound — and
 * `RegistrationFormAnswerValidator` guards with `!== null`, so a `maxLength`
 * of 0 refuses every non-empty answer. One refused answer refuses the whole
 * submission, so a single cleared box would stop every applicant registering.
 *
 * THE 0→NULL RULE IS ALREADY WRITTEN DOWN IN THIS REPO, in the seeder, and
 * `applyAttributes()` does not follow it. This is the client side of that
 * same rule.
 */
export function boundToSend(entered: string): number | null {
  const trimmed = entered.trim()

  if (trimmed === "") {
    return null
  }

  const digits = Number(trimmed)

  if (!Number.isFinite(digits) || !Number.isInteger(digits) || digits < 0) {
    return null
  }

  return digits
}

/** A bound as it should be DRAWN — an empty box for an absent bound. */
export function boundToShow(bound: number | null | undefined): string {
  return bound === null || bound === undefined ? "" : String(bound)
}

/**
 * A number field's min/max as they should be sent — the STRINGS the registrar
 * typed, trimmed, with a cleared box as null.
 *
 * NOT PARSED. The columns are `varchar(40)` and the snapshot's docblock says
 * they hold "the strings the registrar typed, not floats" — the rule is
 * `nullable|string|max:40`, so parsing would turn "1e3" into 1000 and lose
 * what was typed.
 */
export function numberBoundToSend(entered: string): string | null {
  const trimmed = entered.trim()

  return trimmed === "" ? null : trimmed
}

export type Chip = {
  label: string
  on: boolean
}

/**
 * The accepted-file chips.
 *
 * COMPARED UPPERCASE, because the server uppercases and trims each member on
 * write; a stored list that predates that would otherwise light no chip.
 */
export function acceptChips(accept: string[] | undefined): Chip[] {
  const chosen = (accept ?? []).map((type) => type.trim().toUpperCase())

  return ACCEPTED_FILE_TYPES.map((type) => ({
    label: type,
    on: chosen.includes(type),
  }))
}

/**
 * The accept list after a chip press, or null where the press must be
 * refused.
 *
 * THE LAST TYPE CANNOT BE REMOVED: `'accept' => ['sometimes','array','min:1']`
 * is the server's rule, and the canvas's own refusal for it is "Keep at least
 * one file type" — one of only three toasts the whole builder canvas draws.
 * Answering null lets the caller say that rather than send a write that 422s.
 *
 * ORDER FOLLOWS THE CANONICAL SET, not the click order, so the stored list is
 * stable. The server neither sorts nor deduplicates, so whatever is sent is
 * what comes back.
 */
export function toggledAccept(
  accept: string[] | undefined,
  type: string
): string[] | null {
  const chips = acceptChips(accept)
  const wanted = chips
    .filter((chip) => (chip.label === type ? !chip.on : chip.on))
    .map((chip) => chip.label)

  return wanted.length === 0 ? null : wanted
}

/** The canvas's refusal for emptying the accept list. */
export const KEEP_ONE_FILE_TYPE = "Keep at least one file type"

/** The size chips, labelled as the canvas labels them. */
export function megabyteChips(maxMB: number | null | undefined): Chip[] {
  return MAX_MEGABYTES.map((mb) => ({
    label: `${mb} MB`,
    on: maxMB === mb,
  }))
}
