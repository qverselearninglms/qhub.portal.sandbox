import { fixedAnswers } from "../fixed-answers"

/**
 * THE ONE FIELD RENDERER — S9A.7, reused by S9B.4 (RULINGS_S9A_READINESS §4).
 *
 * ===================================================================
 * TYPED AGAINST THE PUBLIC FIELD, DELIBERATELY
 * ===================================================================
 * The build order prices this renderer twice: S9A.7's "renderer for all 14
 * types" and S9B.4's "Field palette renderer, all 14 types". It is written
 * once, and the direction of the typing is what makes that possible:
 * `PublicRegistrationForm::publicField()` emits exactly the draft field minus
 * `lockedBadge`, `lockedReason`, `optionsPinned` and the condition's
 * `fieldLabel`. So the public shape is a strict SUBSET, a draft field
 * satisfies it, and one renderer draws both. Typed the other way round it
 * would not — the student's payload has none of those three keys.
 *
 * WHY ONE AND NOT TWO: the preview exists to catch a form that renders
 * wrongly. Two implementations can drift apart, and the drift would be
 * invisible in exactly the surface meant to reveal it.
 *
 * ===================================================================
 * THE VISIBILITY RULE IS THE SERVER'S, LINE FOR LINE
 * ===================================================================
 * `RegistrationFormVisibility::isVisible()` is the authority, and it exists
 * because "a public endpoint cannot trust a line" of the browser's version.
 * This is the same rule in TypeScript, and the four details a naive
 * implementation gets wrong are each marked below:
 *
 *   a field that is not in the set is HIDDEN, while a condition naming a
 *   source that is not in the set is SHOWN;
 *   a cycle is hidden, by a visiting guard placed before the recursion;
 *   a source that is itself hidden hides its dependant;
 *   and "is not" requires an ANSWER as well as a different one.
 *
 * A divergence here is not cosmetic: a field the preview hides and the
 * validator requires is a form that cannot be submitted, and the registrar
 * would be looking at the surface built to show them that.
 */

/** A field as either payload carries it — the public shape. */
export type RenderableField = {
  id: number
  position: number
  type: string
  label: string
  help: string | null
  required: boolean
  locked: string | null
  placeholder?: string | null
  options?: string[]

  /**
   * Where the options come from, when not from the field — B223 §4.
   * `"semesters"` is the academic calendar; absent is every other field.
   */
  source?: string | null
  minLength?: number | null
  maxLength?: number | null
  min?: string | null
  max?: string | null
  accept?: string[]
  maxMB?: number | null

  /*
   * B209'S REPEATING GROUP. `itemLabel`/`minItems`/`maxItems` and not
   * `item`/`min`/`max`: the canvas's model uses the latter, but `min` and
   * `max` are ALREADY TAKEN above by the number bounds, and one key meaning
   * two things by type is how a field changed from number to group carries a
   * stale "12.5" into an entry count.
   */
  itemLabel?: string | null
  minItems?: number | null
  maxItems?: number | null

  /**
   * The group's sub-questions, served nested and shaped exactly like a
   * question — which is what lets one renderer draw both and one checker
   * check both.
   */
  subFields?: RenderableField[]

  /*
   * B209'S RESULTS GRID. `exams` is NOT a closed set: the inspector draws the
   * four known exams as chips AND a free "add" box, so a registrar-authored
   * name is a value this field can hold.
   */
  exams?: string[]
  sittings?: number | null
  credit?: string | null
  minCredits?: number | null
  mustSubjects?: string[]
  condition: null | { fieldId: number; op: string; value: string | null }
}

/** One answer, as the student's form holds it. */
/**
 * One sitting of an exam, as a results grid holds it.
 *
 * The keys are the canvas's own — `{ exam, year, no, rows: [{ s, g }] }` — and
 * they are short because they are written to `registration_form_submissions.
 * answers` on every keystroke of a draft save.
 */
export type ResultsSitting = {
  exam: string
  year: string
  no: string
  rows: { s: string; g: string }[]
}

/** One entry of a repeating group: the sub-question's id to its answer. */
export type GroupEntry = Record<string, string>

export type Answer =
  | string
  | string[]
  | boolean
  | null
  | undefined
  /*
   * B209'S TWO COMPOSITE ANSWERS. Every other answer is a scalar or a list of
   * strings; these are lists of OBJECTS, which is why both controls need their
   * own kind rather than reusing `checks`.
   */
  | ResultsSitting[]
  | GroupEntry[]

/** Which control a type draws (canvas `Registration Form.dc.html:234`). */
export type ControlKind =
  | "text"
  | "textarea"
  | "date"
  | "select"
  | "radio"
  | "checks"
  | "file"
  | "note"
  | "consent"
  /**
   * B209's repeating group: a stack of entry cards, each holding the group's
   * own sub-questions, with an add and a remove.
   */
  | "group"
  /**
   * B209's exam results grid: a sitting's exam, year and number, then its
   * subject-and-grade rows.
   */
  | "results"
  | "unsupported"

/**
 * The control a type draws.
 *
 * `unsupported` IS A REAL ANSWER AND NOT AN ERROR, and `programme` is still
 * the type that gets it — but for a different reason now.
 *
 * IT USED TO BE A DEFERRAL, AND THE DEFERRAL'S REASONS WERE STALE. This
 * docblock said the picker was "net-new across the stack" and listed five
 * missing pieces. Checked against the API before B167 §4 was built, four of
 * the five already existed: the field is seeded and locked on every form, its
 * options ARE served (`programme` is on `LockedField::PINNED_OPTION_KEYS`),
 * the submit refusal exists (`RegistrationStudentCreator::NO_PROGRAMME`), and
 * the answer resolves by id or exact name. Only the control was missing — and
 * because this function answered `unsupported`, every newly seeded form
 * silently omitted the one question that creates the student record.
 *
 * IT STAYS `unsupported` AS A FAIL-SAFE. The programme field is rewritten
 * into a `select` or a `note` by `programme-control.ts` BEFORE it reaches the
 * renderer, because what it draws depends on answers the renderer is never
 * handed. A caller that forgets to rewrite it therefore draws nothing, which
 * is loud in a preview and safe in a form; falling through to a text box
 * would quietly offer a free-text answer where a chosen programme belongs,
 * and `programmeFor()` would resolve the typing to no programme at all.
 */
export function controlKind(type: string): ControlKind {
  if (["text", "email", "phone", "number"].includes(type)) {
    return "text"
  }

  if (type === "textarea") {
    return "textarea"
  }

  if (type === "date") {
    return "date"
  }

  /* A state-of-origin field is a dropdown whose options are type-fixed. */
  if (type === "select" || type === "state") {
    return "select"
  }

  /* Yes/No is a two-option single choice, not a switch. */
  if (type === "radio" || type === "yesno") {
    return "radio"
  }

  if (type === "checks") {
    return "checks"
  }

  if (type === "file") {
    return "file"
  }

  if (type === "note") {
    return "note"
  }

  if (type === "consent") {
    return "consent"
  }

  /*
   * B209'S TWO COMPOSITE TYPES. Both answer with a LIST rather than a scalar,
   * and both draw other questions inside themselves — which is why each needs
   * its own kind rather than reusing `checks`, the only other list-valued
   * control. `checks` holds a list of chosen strings; these hold a list of
   * objects.
   */
  if (type === "group") {
    return "group"
  }

  if (type === "results") {
    return "results"
  }

  return "unsupported"
}

/** The `type` attribute a text control carries. */
export function inputType(type: string): "email" | "number" | "tel" | "text" {
  if (type === "email") {
    return "email"
  }

  if (type === "number") {
    return "number"
  }

  if (type === "phone") {
    return "tel"
  }

  return "text"
}

/** Whether the field's own label is drawn above it. */
export function showsLabel(type: string): boolean {
  /* A text block IS its label, and the consent box's label is its tick's
     wording — both draw it inside the control instead. */
  return type !== "note" && type !== "consent"
}

/** Whether the help line is drawn. */
export function showsHelp(field: RenderableField): boolean {
  return (field.help ?? "") !== "" && field.type !== "note"
}

/** Whether the required marker is drawn. */
export function showsRequired(field: RenderableField): boolean {
  return field.required && showsLabel(field.type)
}

/**
 * Whether the "Optional" marker is drawn.
 *
 * NOT SIMPLY THE OPPOSITE OF REQUIRED: a text block and the consent box get
 * neither marker, because neither is a question the student answers in the
 * way the markers describe.
 */
export function showsOptional(field: RenderableField): boolean {
  return !field.required && showsLabel(field.type)
}

/**
 * The options a field offers.
 *
 * THREE ORIGINS, IN THIS ORDER: a type-fixed list (yes/no and state of
 * origin, which the wire does not carry — see fixed-answers.ts), then the
 * served `options`, which for faculty, level and programme type is already
 * the fee contract's catalogue resolved by the snapshot rather than the row.
 */
export function renderOptions(field: RenderableField): string[] {
  return fixedAnswers(field.type) ?? field.options ?? []
}

/**
 * What a file field accepts, as the drawn line.
 *
 * Returns null rather than a half-sentence when the rules are absent: those
 * two keys are pruned by type, so a non-file field has neither.
 */
export function acceptLine(field: RenderableField): string | null {
  const accept = field.accept ?? []
  const megabytes = field.maxMB ?? null

  if (accept.length === 0 || megabytes === null) {
    return null
  }

  return `${accept.join(", ")} · up to ${megabytes} MB`
}

/** One answer as the string every comparison is made on. */
function text(value: Answer): string {
  if (typeof value === "boolean") {
    return value ? "true" : "false"
  }

  if (value === null || value === undefined || Array.isArray(value)) {
    return ""
  }

  return String(value)
}

/**
 * Whether an answer counts as given: a non-empty list, a ticked box, or text
 * that is not blank once trimmed.
 */
export function answered(value: Answer): boolean {
  if (Array.isArray(value)) {
    return value.length > 0
  }

  if (value === null || value === undefined) {
    return false
  }

  if (typeof value === "boolean") {
    /* The consent tick. Only a tick counts. */
    return value
  }

  return text(value).trim() !== ""
}

/** Membership for a checkbox list, string equality otherwise. */
function equals(value: Answer, wanted: string | null): boolean {
  const target = wanted ?? ""

  if (Array.isArray(value)) {
    /*
     * ONLY A LIST OF STRINGS CAN MATCH. B209's two composite answers are also
     * lists, but of objects, and an entry card never equals an option — so
     * they are filtered out rather than stringified into "[object Object]".
     */
    return value.some(
      (entry) => typeof entry === "string" && text(entry) === target
    )
  }

  return text(value) === target
}

/**
 * Whether a field is shown, given the answers so far.
 *
 * The loop guard is private to the recursion below, so a caller cannot hand
 * one in — see that function's note.
 */
export function isVisible(
  fields: Map<number, RenderableField>,
  fieldId: number,
  answers: Map<number, Answer>
): boolean {
  return visible(fields, fieldId, answers, new Set())
}

/**
 * The recursion, with the loop guard it owns.
 *
 * THE GUARD IS MUTATED RATHER THAN COPIED, and that is safe for a reason
 * worth stating: there is exactly ONE recursive call per level — a field has
 * one condition and one source — so no two branches ever share a set, and a
 * copy could not change an answer. A copy was written here first and no
 * mutation of it could fail a test. It came out together with `visiting`
 * leaving the public signature, which is the real fix: with the set private,
 * no caller can hand one in for this to corrupt.
 */
function visible(
  fields: Map<number, RenderableField>,
  fieldId: number,
  answers: Map<number, Answer>,
  visiting: Set<number>
): boolean {
  const field = fields.get(fieldId)

  if (field === undefined) {
    /* Not a field of this form at all — nothing is shown for it. Note the
       asymmetry with an unknown SOURCE below, which shows its dependant. */
    return false
  }

  const condition = field.condition

  if (condition === null || condition.fieldId === undefined) {
    return true
  }

  if (visiting.has(fieldId)) {
    return false
  }

  visiting.add(fieldId)

  const sourceId = condition.fieldId

  /*
   * A CONDITION NAMING A FIELD THE FORM DOES NOT CARRY SHOWS THE DEPENDANT
   * rather than hiding it, which is the design's own reading. The publish
   * checklist blocks on a condition whose source was deleted, so a published
   * form should not hold one; this is what happens if it does.
   */
  if (!fields.has(sourceId)) {
    return true
  }

  if (!visible(fields, sourceId, answers, visiting)) {
    return false
  }

  const value = answers.get(sourceId) ?? null
  const given = answered(value)

  if (condition.op === "filled") {
    return given
  }

  const equal = equals(value, condition.value)

  /* "is not" wants an answer AS WELL AS a different one — an unanswered
     source does not satisfy it. */
  return condition.op === "not" ? given && !equal : equal
}

/** The fields of one step that these answers would show, in order. */
export function visibleFields(
  all: RenderableField[],
  stepFields: RenderableField[],
  answers: Map<number, Answer>
): RenderableField[] {
  const index = new Map(all.map((field) => [field.id, field]))

  return [...stepFields]
    .sort((a, b) => a.position - b.position)
    .filter((field) => isVisible(index, field.id, answers))
}

/**
 * A select whose options come from the school's academic calendar — B223 §4.
 *
 * Mirrors `programmeControl`'s shape (a redrawn field plus the labels the
 * control needs) because the two solve the same problem: a list the field does
 * not hold.
 *
 * THE OPTION VALUE IS THE SEMESTER'S ID, AS A STRING, and the name is only
 * what the applicant reads — §4: "Applications store the semester, not its
 * name." A build that used the name as the value would orphan every
 * application the moment a registrar fixed a typo in a semester.
 *
 * An empty or absent calendar leaves the field with no options, which draws
 * the "Choose…" prompt alone. That is the honest state: §4's own builder panel
 * is what tells the registrar their calendar is empty, and inventing a
 * placeholder option here would let an applicant submit a semester that does
 * not exist.
 */
export function calendarControl(
  field: RenderableField,
  semesters: ReadonlyArray<{ id: number; name: string }> | undefined
): {
  field: RenderableField
  labels: Record<string, string> | null
  /*
   * ALWAYS FALSE, and carried anyway so this sits in the same union as
   * `programmeControl` at the call site. A held answer cannot go stale here
   * the way a programme's can: a semester the applicant chose keeps its id
   * when it is renamed, which is the whole reason the id is the value.
   */
  stale: boolean
} {
  const rows = semesters ?? []

  if (rows.length === 0) {
    return { field: { ...field, options: [] }, labels: null, stale: false }
  }

  const labels: Record<string, string> = {}

  for (const row of rows) {
    labels[String(row.id)] = row.name
  }

  return {
    field: { ...field, options: rows.map((row) => String(row.id)) },
    labels,
    stale: false,
  }
}

/** Whether this field reads its options from the academic calendar. */
export function isCalendarFed(field: RenderableField): boolean {
  return (field.source ?? null) === "semesters"
}
