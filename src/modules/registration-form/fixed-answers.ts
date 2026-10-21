/**
 * THE ANSWER SETS A FIELD'S TYPE FIXES, rather than its row stores.
 *
 * ===================================================================
 * WHY THE CLIENT HOLDS THESE AND THE WIRE DOES NOT CARRY THEM
 * ===================================================================
 * `RegistrationFormSnapshot` sends a field's `options` only for
 * `FieldPalette::CHOICE_TYPES` — the dropdown, the single choice and the
 * checkboxes — resolving the three pinned ones from the fee contract's
 * catalogue. A state-of-origin field and a yes/no field are in neither set,
 * so neither carries an `options` key at all, and nothing else in the API
 * serves their answers: `NigerianStates::ALL` is referenced in exactly two
 * places, its own declaration and the answer validator.
 *
 * That is a decision already taken, and written down where it was taken —
 * `NigerianStates`' own docblock: "The list is not served to the student's
 * form. The drawn client holds it already (`Q.STATES`), and a payload that
 * repeats it on every read would be a second copy to disagree with this one."
 * So this file is the client's half of a deliberate duplication, not a gap to
 * be closed by adding a payload key.
 *
 * ===================================================================
 * THE TWO COPIES MUST AGREE, AND ARE CHECKED TO
 * ===================================================================
 * The server enforces these lists on submit — `optionRefusal()` answers
 * `OPTION_NOT_OFFERED` for an answer outside them — so a divergence here is
 * not a cosmetic drift: it is a state a student can select and cannot submit.
 * Verified entry-for-entry against `NigerianStates::ALL` at the lift: 38
 * entries, same order, no entry on either side alone.
 *
 * Both lists are verbatim from the canvas (`regform.js:12` and the answer
 * validator's `YES_NO_OPTIONS`), in the canvas's own order, which is not
 * alphabetical at the tail — "Outside Nigeria" sits last, after Zamfara,
 * because it is not a state.
 */

/** The yes/no field's two answers. */
export const YES_NO_ANSWERS = ["Yes", "No"]

/** The thirty-six states, the FCT, and the one entry that is neither. */
export const NIGERIAN_STATES = [
  "Abia",
  "Adamawa",
  "Akwa Ibom",
  "Anambra",
  "Bauchi",
  "Bayelsa",
  "Benue",
  "Borno",
  "Cross River",
  "Delta",
  "Ebonyi",
  "Edo",
  "Ekiti",
  "Enugu",
  "FCT Abuja",
  "Gombe",
  "Imo",
  "Jigawa",
  "Kaduna",
  "Kano",
  "Katsina",
  "Kebbi",
  "Kogi",
  "Kwara",
  "Lagos",
  "Nasarawa",
  "Niger",
  "Ogun",
  "Ondo",
  "Osun",
  "Oyo",
  "Plateau",
  "Rivers",
  "Sokoto",
  "Taraba",
  "Yobe",
  "Zamfara",
  "Outside Nigeria",
]

/**
 * The answers a type fixes, or null for a type whose answers are not fixed.
 *
 * NULL IS NOT THE EMPTY LIST. A short-answer field has no fixed answer set
 * (null — the condition editor offers a free-text box), while a dropdown with
 * no options typed yet has an empty one. Returning `[]` for both would draw a
 * select with nothing in it where a text box belongs.
 *
 * KEYED ON THE TYPE, AND THAT IS NOT THE USUAL RULE. Everywhere else in this
 * module a control is gated on a served palette flag, because a type list
 * here would be a second copy of a rule the write consults. There is no flag
 * for this one: no palette key says "this type's answers are fixed", and the
 * values are client-held by the decision above, so the type key is the only
 * join available.
 *
 * WHAT THAT COSTS, stated so it is not discovered later: if the API gains a
 * third fixed-answer type, this returns null for it and the condition editor
 * draws a free-text box where a select belongs — and because the server WILL
 * still enforce its list on submit, a value typed into that box can be one no
 * student answer ever matches. The failure is quiet, so a new entry in
 * `FieldPalette` with a list behind it needs a line added here.
 */
export function fixedAnswers(type: string): string[] | null {
  if (type === "yesno") {
    return YES_NO_ANSWERS
  }

  if (type === "state") {
    return NIGERIAN_STATES
  }

  return null
}
