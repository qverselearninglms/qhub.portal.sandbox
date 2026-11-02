import type { ConsoleDepartment, Programme } from "../types"

import { noDepartmentsSentence } from "./programme-department"

/**
 * "+ NEW PROGRAMME" — B108 ruling 1, the dialog B107 held.
 *
 * ===================================================================
 * WHY THIS WAS HELD, AND WHAT B108 CHANGED
 * ===================================================================
 * `ProgrammeRules::forCreate` requires five fields — name, code, degreeType,
 * durationYears, minCreditUnits — and B107's dialog drew only three of them.
 * Three required fields had no control and no default, so the dialog as drawn
 * could not complete a create. B108 draws them rather than relaxing the API,
 * because `forCreate` is shared with the portal's own setup wizard and
 * defaulting there would change the contract for every institution.
 *
 * ===================================================================
 * THE CATEGORY KEYS ARE NOT THE CATEGORY WORDS
 * ===================================================================
 * This is the one place the canvas is wrong as DATA rather than as copy, and
 * a faithful lift would 422 on every create.
 *
 * `programmes.js:6` holds `TYPES = ["Degree", "Postgraduate", "Certificate",
 * "Secondary school"]`, the canvas's option VALUE is that same word
 * (`Programmes.dc.html:210`), its degree map is keyed by those words, and its
 * default draft carries `type: "Degree"`. But `Program::CATEGORIES` stores
 * `DEGREE` / `POSTGRADUATE` / `CERTIFICATE` / `SECONDARY_SCHOOL`, and
 * `programCategory` is validated `Rule::in(Program::CATEGORIES)`. The four
 * words are `Program::CATEGORY_LABELS` — display only.
 *
 * So the map below is keyed on the STORED values, and the Category select is
 * built from `programmeCategoryOptions()`, which already pairs each key with
 * its label. A canvas is the spec for the WORDS, never for the DATA.
 */

/** A category's stored value, as `Program::CATEGORIES` holds them. */
type CategoryKey =
  | "DEGREE"
  | "POSTGRADUATE"
  | "CERTIFICATE"
  | "DIPLOMA"
  | "SECONDARY_SCHOOL"

/**
 * B108 ruling 1's "Degree awarded options by category", keyed on the stored
 * category rather than its label.
 *
 * FREE TEXT ON THE WIRE, NOT AN ENUM. `degree_type` is `varchar(30)` with no
 * enum, no `Rule::in` and no model constant — the rule is just
 * `required|string|max:30`. So this list is a CLIENT vocabulary: nothing
 * server-side holds a programme to it, and existing rows carry inconsistent
 * free text ('BSC', 'B.Sc', 'BSc') that is not in it. That is why the list is
 * offered on the CREATE path only, and why no `degreeType` control is added
 * to the record card: a select built from this list would find an existing
 * programme's own value absent from its options and render blank, inviting a
 * save that silently rewrites it.
 */
export const DEGREE_AWARDS: Record<CategoryKey, string[]> = {
  DEGREE: ["B.Sc.", "B.A.", "B.Eng.", "B.Ed.", "LL.B.", "MBBS", "B.N.Sc."],
  POSTGRADUATE: ["M.Sc.", "M.A.", "MBA", "M.Ed.", "PGD", "Ph.D."],
  CERTIFICATE: ["Certificate", "Diploma certificate"],
  // B160 §6's `DIPLOMA_AWARDS`, verbatim, and the canvas's own AW map agrees.
  // Note CERTIFICATE above already offers a "Diploma certificate" — a
  // different thing, and the reason these two read so closely: a certificate
  // course may award a diploma without the programme being an ND or an HND.
  DIPLOMA: ["National Diploma (ND)", "Higher National Diploma (HND)"],
  SECONDARY_SCHOOL: ["SSCE"],
}

/**
 * The degrees a category offers, or none for a category we do not know.
 *
 * AN UNKNOWN CATEGORY ANSWERS EMPTY rather than falling back to the degree
 * list. `programCategory` is `sometimes` server-side, so a programme can
 * carry a value this surface has never heard of; offering "B.Sc." for it
 * would be inventing a vocabulary for a category nobody mapped.
 */
export function degreeAwardOptions(category: string): string[] {
  return DEGREE_AWARDS[category as CategoryKey] ?? []
}

/**
 * B108 ruling 1's code control: uppercased, A–Z 0–9 and hyphen only, max 20.
 *
 * THE SERVER UPPERCASES TOO — `ProgrammeWriter` wraps both write paths in
 * `strtoupper` — so this agrees with the column rather than fighting it. The
 * character class and the length are client-only: nothing server-side
 * restricts the shape, and `max:20` is the rule.
 */
export function normaliseProgrammeCode(entered: string): string {
  return entered
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "")
    .slice(0, 20)
}

/**
 * B108 ruling 1's prefill: 30 credit units a year.
 *
 * A SUGGESTION, NOT AN API DEFAULT — `min_credit_units` has no column default
 * and nothing server-side fills it. The field's own note says so, and the
 * prefill stops following the duration the moment an operator edits it.
 */
export function suggestedMinCreditUnits(durationYears: number): number {
  return durationYears * 30
}

export const MIN_CREDIT_UNITS_NOTE =
  "Suggested: 30 a year. Change it to match the senate-approved curriculum."

export const CREATE_FOOTNOTE =
  "Created as a draft. Courses and a coordinator come next."

/** The draft the dialog holds while it is being filled. */
export type ProgrammeDraft = {
  name: string
  code: string
  degreeType: string
  programCategory: string
  durationYears: number
  departmentId: number | null
  minCreditUnits: string
  /** Whether the operator has edited the credit units, freezing the prefill. */
  minTouched: boolean
}

/** A fresh draft — the canvas's own defaults, with the STORED category. */
export function emptyProgrammeDraft(): ProgrammeDraft {
  return {
    name: "",
    code: "",
    degreeType: "",
    programCategory: "DEGREE",
    durationYears: 4,
    departmentId: null,
    minCreditUnits: String(suggestedMinCreditUnits(4)),
    minTouched: false,
  }
}

/**
 * Why "Create draft" cannot go through yet, or null — B108 ruling 1's
 * refusal order, which the canvas's own `go` follows exactly.
 *
 * ONE SENTENCE AT A TIME, IN ORDER. The dialog shows a single line, so the
 * order is the specification and not a detail: an operator fixing the fourth
 * problem must not be told about the eighth.
 *
 * THE TWO DUPLICATE CHECKS ARE LOCAL, AND THE SERVER STILL REFUSES. They run
 * against the programmes this school has already loaded, which is a saved
 * round trip and not a guarantee — the listing is one page and another
 * operator may have created a clash since. The server's own `name.unique` and
 * `code.unique` answer the same two sentences, which is why they were put
 * there rather than remapped here.
 *
 * THE NAME COMPARISON IS CASE-INSENSITIVE AND TRIMMED, matching the column:
 * `programs.name`'s collation is case-insensitive and the migration that added
 * the unique key records that fact. A case-sensitive check here would pass a
 * name the server then refuses.
 *
 * THE CODE COMPARISON IS NOT TRIMMED, because `normaliseProgrammeCode` has
 * already stripped everything that is not A–Z, 0–9 or a hyphen — there is no
 * surrounding space left to trim.
 */
export function createRefusal(
  draft: ProgrammeDraft,
  existing: Programme[],
  departments: ConsoleDepartment[],
  shortName: string
): string | null {
  if (departments.length === 0) {
    return noDepartmentsSentence(shortName)
  }

  const name = draft.name.trim()

  if (name === "") {
    return "Enter the programme's name."
  }

  if (
    existing.some((row) => row.name.trim().toLowerCase() === name.toLowerCase())
  ) {
    return "Another programme has this name."
  }

  if (draft.code === "") {
    return "Enter a programme code."
  }

  if (existing.some((row) => (row.code ?? "") === draft.code)) {
    return "Another programme uses this code."
  }

  if (draft.degreeType === "") {
    return "Choose the degree awarded."
  }

  if (draft.departmentId === null) {
    return "Choose a department."
  }

  if (draft.minCreditUnits === "") {
    return "Enter the minimum credit units — 0 or more."
  }

  return null
}

/**
 * Whether "Create draft" is drawn in the accent colour — B108 ruling 1.
 *
 * IT GREYS BUT STAYS PRESSABLE, which B107 ruling 2 is explicit about: "No
 * disabled-button state. The button greys until name and department are both
 * set, but stays pressable so it can give the refusal." A disabled button
 * cannot say WHY it is disabled, and the refusal is the whole point of the
 * eight-step order above.
 *
 * THIS IS NOT THE REFUSAL'S CONDITION RESTATED. It tracks the five fields the
 * ruling names and deliberately ignores the duplicate checks: a name that
 * clashes still colours the button, and pressing it is how the operator finds
 * out. Deriving this from `createRefusal` would grey the button on a
 * duplicate and leave the sentence unreachable.
 */
export function createDraftIsReady(draft: ProgrammeDraft): boolean {
  return (
    draft.name.trim() !== "" &&
    draft.code !== "" &&
    draft.degreeType !== "" &&
    draft.departmentId !== null &&
    draft.minCreditUnits !== ""
  )
}

/** The toast a successful create reports — B107 ruling 2, with B106's stop. */
export function createdToast(name: string): string {
  return `${name.trim()} created as a draft.`
}
