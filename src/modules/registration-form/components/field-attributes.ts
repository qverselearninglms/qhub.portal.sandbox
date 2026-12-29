import type { RegistrationField, RegistrationPaletteRow } from "../types"

/**
 * THE INSPECTOR'S ATTRIBUTE CONTROLS — S9A.2c: the options list, the
 * length/number bounds and the file rules.
 */

/** The palette type the programme question carries. */
export const PROGRAMME_TYPE = "programme"

/* ───────────── the programme field's own panel — :145-149 ──────────────── */

/**
 * WHERE A PROGRAMME'S OPTIONS COME FROM — `Registration Form Builder.dc.html`
 * `:147`, verbatim, and ruled twice (B138 §81, §137).
 *
 * IT IS NOT THE FEE-CONTRACT NOTE, and that is the whole point of this
 * constant existing. Before it, a programme field drew
 * `PINNED_OPTIONS_NOTE`, which names the fee contract — so a registrar
 * wanting to change what students can choose was sent to Fees & contract,
 * where programmes are not edited.
 */
/**
 * WHERE A CALENDAR-FED SELECT'S OPTIONS COME FROM — `Registration Form
 * Builder.dc.html` `:589`'s `srcLine`, composed exactly as the canvas composes
 * it.
 *
 * COMPOSED, NOT A FIXED SENTENCE, which is why this is a function and the two
 * notes beside it are constants: the canvas interpolates the school's short
 * name and the semesters it would show right now
 * (`"Options come from " + short + "'s academic calendar: ... Right now: " +
 * Q.startTerms(base).join(", ") + ". ..."`).
 *
 * THE "RIGHT NOW" IS THE USEFUL HALF. A registrar reading only "options come
 * from the calendar" cannot tell whether the calendar HAS any — and an empty
 * academic calendar is exactly the state in which this field renders nothing.
 * Seeing the names back confirms the feed works before they publish.
 *
 * THE FALLBACK PAIR IS THE CANVAS'S OWN (`QVForm.startTerms`, regform.js:335,
 * returns "First semester", "Second semester" when no calendar is loaded) —
 * used here only when the server served no semesters, so the sentence reads
 * rather than trailing off after "Right now: ".
 */
export function calendarOptionsNote(
  school: string,
  semesters: readonly string[]
): string {
  const names =
    semesters.length > 0 ? semesters : ["First semester", "Second semester"]

  return (
    `Options come from ${school}'s academic calendar: the semesters of the ` +
    `session people are applying for. Right now: ${names.join(", ")}. ` +
    "Applications store the semester, not its name."
  )
}

export const PROGRAMME_OPTIONS_NOTE =
  "Options come from Programmes · only Open programmes are listed · change them in Programmes."

/**
 * WHAT APPLICANTS SEE — `:149`, as B167 §4 re-worded it.
 *
 * THE OLD WORDING PROMISED SOMETHING THE STUDENT FORM DOES NOT DRAW: "a
 * searchable list, grouped by faculty". `Registration Form.dc.html:231`
 * draws a plain select, filtered by the faculty AND programme-type answers.
 * B167 §4 settled it the honest way round — the footnote describes the
 * select, and no searchable or grouped control is built — so this sentence
 * is the ruling's, not the canvas's earlier one.
 */
export const PROGRAMME_APPLICANTS_NOTE =
  "Students pick from a list filtered to the faculty and programme type they chose."

/**
 * What the list says when the school has opened nothing — `:535`'s own
 * fallback for an empty `ps`.
 *
 * DIFFERENT FROM THE STUDENT'S SENTENCE, deliberately. A student is told
 * `Registration Form.dc.html:224`'s "{SHORT} hasn't opened any programmes for
 * registration yet. Check back later, or contact the registry." — which is
 * addressed to someone who can only wait. This one is addressed to the
 * registrar who can go and open one.
 */
export const NO_PROGRAMME_OPEN = "No programme is open for enrolment yet."

/**
 * One row of the programme list — `:535`.
 *
 * THE CANVAS COMPOSES `name · type · {years} years` AND THE DURATION IS NOT
 * SERVED. `AdmissionListDimensions::facets()` selects the name, the faculty
 * and `program_category`, and its docblock states the omission of a degree
 * facet as deliberate; nothing carries `duration_years` to this surface. So
 * the row is composed to `name · type`, which is what the facets do carry,
 * and the duration segment is held with the question written down rather than
 * filled with a guess.
 *
 * THE TYPE SEGMENT IS DROPPED WHEN THERE IS NO FACET, as the canvas drops it
 * (`p.type ? " · " + p.type : ""`). An old published form carries no facets at
 * all, and a row reading "B.Sc. Microbiology · " would be worse than the name
 * alone.
 */
export function programmeRow(
  name: string,
  facets: Record<string, { faculty: string | null; type: string | null }>
): string {
  const type = facets[name]?.type ?? null

  return type === null || type === "" ? name : `${name} · ${type}`
}

/**
 * The list the panel draws — at most six, as `:535` slices it.
 *
 * SIX, NOT ALL. A school with forty open programmes would otherwise push the
 * footnote and every control below it off the inspector, and the panel is
 * there to say WHERE the options come from rather than to be the catalogue.
 */
export const PROGRAMME_LIST_SHOWN = 6

export function programmeList(
  options: ReadonlyArray<string>,
  facets: Record<string, { faculty: string | null; type: string | null }>
): string[] {
  if (options.length === 0) {
    return [NO_PROGRAMME_OPEN]
  }

  return options
    .slice(0, PROGRAMME_LIST_SHOWN)
    .map((name) => programmeRow(name, facets))
}

/** The pinned options' note — the canvas's own, for faculty / level / ptype. */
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
 * How the options list is drawn: not at all, as the programme panel, as
 * read-only chips, or as editable rows.
 *
 * PINNED IS PER FIELD, NOT PER TYPE. The server answers it as `optionsPinned`
 * on the field, and `LockedField::PINNED_OPTION_KEYS` carries FOUR — faculty,
 * level, programme type and programme. The canvas decides it from a copied
 * `FEEKEYS` list instead, which is a different list for a different purpose,
 * so the served flag is the one to read.
 *
 * (This docblock said "exactly three locked keys have pinned options" and
 * named the first three. `programme` joined them with B157 §6, and the
 * sentence was not revisited — nor was the API's own docblock at
 * `LockedField.php:118`, which says the same three about its own four-entry
 * array. Both are corrected.)
 *
 * ===================================================================
 * `programme` IS ITS OWN MODE, AND FALLING INTO `pinned` WAS A DEFECT
 * ===================================================================
 * The programme field is pinned, so it landed in `"pinned"` and drew
 * `PINNED_OPTIONS_NOTE` — "These match the fee contract's rules so every
 * student can be priced — change them in Fees & contract." That sentence is
 * about faculty, level and programme type, and it sent a registrar to the
 * wrong screen: a programme's options come from Programmes, not from the fee
 * contract.
 *
 * The canvas never draws the fee-contract note there. Its options panel is
 * gated on `optsOn: choice` where `choice` is `["select", "radio", "checks"]`
 * (`Registration Form Builder.dc.html:526, :536`) — `programme` is not in
 * that list — and the programme field gets a panel of its own at `:145-149`,
 * behind `progOn: f.type === "programme"` (`:535`). Two distinct panels by
 * design, and this function had one branch for both.
 */
export function optionsMode(
  field: RegistrationField,
  row: RegistrationPaletteRow | undefined
): "none" | "programme" | "pinned" | "calendar" | "editable" {
  if (!(row?.takesOptions ?? false)) {
    return "none"
  }

  /*
   * FED BY THE SCHOOL'S CALENDAR — B223 §4, the canvas's `srcOn`.
   *
   * BEFORE THE PROGRAMME AND PINNED BRANCHES, because a calendar-fed field
   * must not fall through to either: the pinned branch sends the registrar to
   * Fees & contract, where semesters are not edited, and the editable branch
   * would let them type options the server ignores. §4's panel is its own.
   *
   * ASKED OF `source` AND NOT OF THE LOCKED KEY, for the reason the branch
   * below gives about the type: what fills a control is a fact about the
   * control, while the locked key says whether it may be removed.
   */
  if ((field.source ?? null) === "semesters") {
    return "calendar"
  }

  /*
   * ASKED OF THE TYPE, as the canvas asks it (`f.type === "programme"`), and
   * not of the locked key. A field's type is what decides which control it
   * is; the locked key is what decides whether it may be removed. They agree
   * on every seeded form — and if they ever diverge, it is the type that says
   * what to draw.
   */
  if (field.type === PROGRAMME_TYPE) {
    return "programme"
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

/*
 * ===================================================================
 * B209 · THE TWO NEW INSPECTOR PANELS
 * ===================================================================
 * `Registration Form Builder.dc.html:597-614`. The clamps are the builder's
 * own and they are the reason the server's rules bound these columns the way
 * they do: a value outside them is a hand-made write, not a registrar's.
 */

/** The sittings strip — two chips with nothing between them. */
export const SITTINGS_CHOICES: { value: number; label: string }[] = [
  { value: 1, label: "One sitting" },
  { value: 2, label: "Up to two" },
]

/** The credit strip. A fourth credit is a design change, not a value. */
export const CREDIT_CHOICES = ["C6", "C4", "B3"]

/** The chip for a credit reads "C6 or better", never the bare grade. */
export function creditChipLabel(credit: string): string {
  return `${credit} or better`
}

export const ANOTHER_EXAM_PLACEHOLDER = "Another exam, e.g. A-Level (JUPEB)"

export const ADD_REQUIRED_SUBJECT = "Add a required subject…"

/** What the inspector says when the last exam would be removed. */
export const KEEP_ONE_EXAM = "Keep at least one exam"

/** `Math.min(9, Math.max(0, …))` — the credits-needed box. */
export function clampCreditsNeeded(typed: string): number {
  const digits = Number(typed.replace(/[^0-9]/g, "")) || 0

  return Math.min(9, Math.max(0, digits))
}

/** `Math.min(10, Math.max(0, …))` — a group's minimum. */
export function clampMinItems(typed: string): number {
  const digits = Number(typed.replace(/[^0-9]/g, "")) || 0

  return Math.min(10, Math.max(0, digits))
}

/**
 * `Math.min(10, Math.max(1, …))` — a group's maximum.
 *
 * ⚠ THE FLOOR IS ONE, NOT ZERO, which is the only asymmetry between the two
 * boxes: a group that allows no entries is a group that cannot be answered.
 */
export function clampMaxItems(typed: string): number {
  const digits = Number(typed.replace(/[^0-9]/g, "")) || 1

  return Math.min(10, Math.max(1, digits))
}

/**
 * The exam chips: the four known exams, then any the registrar typed.
 *
 * ⚠ A REGISTRAR-AUTHORED EXAM KEEPS ITS CHIP. `EXAMS.concat(ex.filter(not in
 * EXAMS))` — so a name added through the free box appears beside the known
 * four and can be unticked again, rather than vanishing from the strip the
 * moment it is saved.
 */
export function examChips(
  catalogue: string[],
  chosen: string[]
): { label: string; on: boolean }[] {
  const authored = chosen.filter((exam) => !catalogue.includes(exam))

  return [...catalogue, ...authored].map((exam) => ({
    label: exam,
    on: chosen.includes(exam),
  }))
}

/**
 * Ticking an exam off, which REFUSES to empty the list.
 *
 * Returns null when the change would leave no exam at all — the caller says
 * KEEP_ONE_EXAM instead of writing it.
 */
export function examsAfterToggling(
  chosen: string[],
  exam: string
): string[] | null {
  const next = chosen.includes(exam)
    ? chosen.filter((each) => each !== exam)
    : [...chosen, exam]

  return next.length === 0 ? null : next
}

/**
 * The sentence under the grid's panel, which reads the rule back to the
 * registrar in words.
 *
 * "Applicants need C6 or better in at least 5 subjects, including English
 * Language and Mathematics. Their best grade in each subject counts, across
 * both sittings."
 */
export function resultsRuleLine(field: {
  minCredits?: number | null
  credit?: string | null
  mustSubjects?: string[]
  sittings?: number | null
}): string {
  const need = Number(field.minCredits ?? 0) || 0
  const credit = field.credit ?? "C6"
  const must = field.mustSubjects ?? []

  const head =
    need > 0
      ? `Applicants need ${credit} or better in at least ${need} subjects`
      : "No minimum number of credits"

  const including = must.length === 0 ? "" : `, including ${andJoin(must)}`

  const across =
    (Number(field.sittings ?? 0) || 1) > 1
      ? "both sittings."
      : "the one sitting."

  return `${head}${including}. Their best grade in each subject counts, across ${across}`
}

/**
 * The sentence under the group's panel.
 *
 * ⚠ "entries" PLURALISES ON THE MAXIMUM AND THE NOUN DOES NOT, which reads
 * oddly — "up to 2 next of kin entries" — and is what the canvas writes:
 * `(+f.max || 1) === 1 ? "" : " entries"`. The noun is the registrar's own
 * word and cannot be pluralised mechanically, so the canvas adds a countable
 * one after it rather than guessing a plural.
 */
export function groupRuleLine(field: {
  minItems?: number | null
  maxItems?: number | null
  itemLabel?: string | null
}): string {
  const min = Number(field.minItems ?? 0) || 0
  const max = Number(field.maxItems ?? 0) || 1
  const noun = (field.itemLabel ?? "").trim() || "entry"

  const floor = min > 0 ? `at least ${min} and ` : ""
  const plural = max === 1 ? "" : " entries"

  return `Applicants add ${floor}up to ${max} ${noun.toLowerCase()}${plural}. Each one asks the questions below.`
}

/** "X, Y and Z" — the builder's own join, with no Oxford comma. */
function andJoin(items: string[]): string {
  if (items.length <= 1) {
    return items.join("")
  }

  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`
}

/** A new sub-question, as "+ Add a question" creates one. */
export const NEW_SUB_QUESTION_LABEL = "New question"

/**
 * The options a sub-question gets when it BECOMES a dropdown.
 *
 * `if (type === "select" && !options.length) options = ["Option 1",
 * "Option 2"]` — seeded, because an empty dropdown is a publish block the
 * registrar did not ask for by changing a type.
 */
export const SEEDED_SUB_OPTIONS = ["Option 1", "Option 2"]

/** Whether a sub-question can move up: everything but the first. */
export function canMoveSubUp(index: number): boolean {
  return index > 0
}

/**
 * Whether a sub-question can be removed.
 *
 * ⚠ THE LAST ONE CANNOT BE. `rmOn: sub.length > 1` — a group with no
 * questions is the GROUP_ASKS_NOTHING publish block, so the builder keeps it
 * out of that state rather than letting the registrar walk into it.
 */
export function canRemoveSub(count: number): boolean {
  return count > 1
}

/**
 * THE SIX TYPES A SUB-QUESTION MAY TAKE, with the labels the builder draws.
 *
 * `regform.js:23`. A shorter list than the palette's seventeen by design: a
 * question inside a group cannot itself be a group, a grid, a file upload, or
 * any of the locked types — so nesting has exactly one level and the server's
 * `SUB_FIELD_TYPES` holds the same six.
 */
export const SUB_QUESTION_TYPES: { value: string; label: string }[] = [
  { value: "text", label: "Short answer" },
  { value: "phone", label: "Phone" },
  { value: "email", label: "Email" },
  { value: "select", label: "Dropdown" },
  { value: "date", label: "Date" },
  { value: "number", label: "Number" },
]

/** "Required" or "Optional", as the sub-question's own toggle reads. */
export function subQuestionToggleLabel(required: boolean): string {
  return required ? "Required" : "Optional"
}

/**
 * The sub-questions after a type change, SEEDING a new dropdown's options.
 *
 * Returns a fresh array — the caller writes the whole list, so nothing here
 * mutates what React is holding.
 */
export function subFieldsAfterTypeChange(
  subFields: { type: string; options?: string[] | null }[],
  index: number,
  type: string
): { type: string; options?: string[] | null }[] {
  return subFields.map((each, at) => {
    if (at !== index) {
      return each
    }

    const keepsOptions = type === "select"
    const hasOptions = (each.options ?? []).length > 0

    return {
      ...each,
      type,
      options: keepsOptions
        ? hasOptions
          ? each.options
          : SEEDED_SUB_OPTIONS
        : null,
    }
  })
}

/** The sub-questions with the one at `index` swapped with the one above it. */
export function subFieldsAfterMovingUp<T>(subFields: T[], index: number): T[] {
  if (index <= 0) {
    return subFields
  }

  const next = [...subFields]
  const above = next[index - 1]
  next[index - 1] = next[index]
  next[index] = above

  return next
}
