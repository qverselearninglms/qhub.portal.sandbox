/**
 * THE FEE EDITOR'S CHIP VOCABULARIES — §1 to §6.
 *
 * Every option the per-fee editor offers, with the canvas's label and the
 * COLUMN'S value. Those are not the same alphabet, and that is the whole
 * reason this file exists rather than the chips being written inline.
 *
 * ===================================================================
 * THE CANVAS IS THE SPEC FOR THE WORDS, THE COLUMN FOR THE VALUE
 * ===================================================================
 * `FeeContractSnapshot`'s own docblock says it: "every enum is the column's
 * own UPPERCASE value … the mapping to the canvas's spellings belongs at the
 * lift." This is that lift.
 *
 *  - OWNER and LANDS are lowercase in the canvas (`qverse`, `school`,
 *    `split`) and UPPERCASE in the column (`QVERSE`, `SCHOOL`, `SPLIT`). A
 *    chip wired to the canvas's spelling writes a value the API refuses.
 *  - TRIGGER, CADENCE, GATE and MODE are lowercase in BOTH, so they pass
 *    through — which is exactly what makes the first pair easy to miss.
 *  - CATEGORY is uppercase in both.
 *
 * The lowercase-in-both cases are listed explicitly rather than passed
 * through implicitly, so the file states what each vocabulary IS rather than
 * leaving a reader to infer that the ones not mentioned must agree.
 */

export type Chip = {
  /** What the column stores. */
  value: string
  /** What the canvas draws. */
  label: string
  /** The canvas's hover tip, where it draws one. */
  tip?: string
  /** The line the canvas prints under the row when this one is picked. */
  note?: string
}

/** §1 · WHOSE MONEY. Lowercase in the canvas, UPPERCASE in `revenue_owner`. */
export function ownerChips(short: string): Chip[] {
  return [
    { value: "QVERSE", label: "Qverse revenue" },
    { value: "SCHOOL", label: `${short}'s — collected on its behalf` },
    { value: "SPLIT", label: `Split between Qverse and ${short}` },
  ]
}

/** §2 · WHERE IT LANDS. Lowercase in the canvas, UPPERCASE in `lands_with`. */
export function landsChips(short: string): Chip[] {
  return [
    { value: "SCHOOL", label: `${short}'s own merchant account` },
    { value: "QVERSE", label: "Qverse's account, then remitted" },
  ]
}

/**
 * §2 · "Settles as" — the `category` column, uppercase in both.
 *
 * NOT the remittance cadence, which reads like the likelier subject of a
 * control headed "Settles as". `FeeRemittance` has exactly one member
 * (`monthly`), so the cadence is not a choice and the canvas prints it as the
 * fixed sentence beside these chips.
 */
export const CATEGORY_CHIPS: Chip[] = [
  { value: "APPLICATION", label: "Application" },
  { value: "ACCEPTANCE", label: "Acceptance" },
  { value: "TUITION", label: "Tuition" },
  { value: "HOSTEL", label: "Hostel" },
  { value: "CLEARANCE", label: "Clearance" },
  { value: "OTHER", label: "Other" },
]

/** §3 · WHEN IT'S RAISED. Lowercase in both; the tips are the canvas's. */
export const TRIGGER_CHIPS: Chip[] = [
  {
    value: "form",
    label: "After the registration form",
    tip: "Raised the moment the student submits the registration form",
  },
  {
    value: "account",
    label: "At LMS account creation",
    tip: "Raised when the student creates their LMS account",
  },
  {
    value: "session",
    label: "At the start of each session",
    tip: "Raised for every registered student when a session starts",
  },
  {
    value: "bursary",
    label: "Raised by the bursary",
    tip: "Only raised when the bursary issues it to a student or group",
  },
]

/** §3 · How often. Lowercase in both. */
export const CADENCE_CHIPS: Chip[] = [
  { value: "once", label: "Once" },
  { value: "session", label: "Every session" },
  { value: "semester", label: "Every semester" },
]

/**
 * §4 · WHAT IT UNLOCKS. Lowercase in both.
 *
 * THREE, NOT FIVE. `FeeGates` also holds `form` and `exams`, both WITHDRAWN
 * by B94 ruling 19 because nothing in the application enforces either — they
 * are kept as constants so a reader meeting one in an old audit row can look
 * it up, and `FeeGates::ALL` (what the API validates against) is these three.
 * A chip for either would write a value the API refuses.
 */
export const GATE_CHIPS: Chip[] = [
  { value: "none", label: "Nothing" },
  {
    value: "lms",
    label: "LMS access",
    note: "The LMS stays locked until it's paid.",
  },
  {
    value: "results",
    label: "Results release",
    note: "Results are held until it's paid.",
  },
]

/**
 * §5 · HOW MUCH. Lowercase in both.
 *
 * `rules` is what makes a fee's rule ladder apply at all. Nothing wrote
 * `pricing_mode` before this surface existed, so every fee was flat and a
 * rule ladder was decoration.
 */
export const PRICING_MODE_CHIPS: Chip[] = [
  { value: "flat", label: "Same for everyone" },
  { value: "rules", label: "Varies by student" },
]

/**
 * The chip matching a stored value, or null.
 *
 * NULL RATHER THAN A DEFAULT, so a caller can tell "nothing selected" from
 * "the first one". A row holding a withdrawn gate, or any value outside the
 * offered set, must not silently draw as the first chip — that would show the
 * operator a term the fee does not have, and a Save would then write it.
 */
export function chipFor(chips: Chip[], value: string | null): Chip | null {
  if (value === null) return null

  return chips.find((chip) => chip.value === value) ?? null
}
