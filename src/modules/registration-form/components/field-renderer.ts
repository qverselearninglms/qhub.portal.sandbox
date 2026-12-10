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
  minLength?: number | null
  maxLength?: number | null
  min?: string | null
  max?: string | null
  accept?: string[]
  maxMB?: number | null
  condition: null | { fieldId: number; op: string; value: string | null }
}

/**
 * One answer, as the student's form holds it.
 *
 * `File` IS ONE OF THEM, and that is the whole reason a form with a file field
 * could be submitted at all. Before this the type stopped at `string`, so the
 * only thing a file field could hold was its NAME — and the server turns a
 * name into "nothing given" on purpose
 * (`RegistrationFormAnswerValidator:166`: "a name cannot be measured against
 * the largest-size rule or checked against the accepted types"). Every seeded
 * form carries four required file fields, so every public form refused its own
 * submission with "Upload this file" and no way to satisfy it.
 *
 * The name still travels in `answers` beside the file in `files` — the server
 * takes both and lets the file win — so nothing that reads the name had to
 * change. See `submitRegistration`.
 */
export type Answer = string | string[] | boolean | File | null | undefined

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

/**
 * The same accepted types as the `accept` attribute of a file input.
 *
 * BUILT FROM THE SAME `field.accept` the refusal is measured against, so the
 * picker offers exactly what `checkUpload` would allow. A label is an
 * extension ("JPG", "PDF"), which becomes ".jpg" — the attribute's own
 * extension form — rather than a MIME type, because a label like "DOC" has
 * two of those and the check only ever compares extensions.
 *
 * Undefined when the field names no types: an empty `accept` attribute would
 * offer nothing at all, where the absent one offers everything, and a field
 * with no stated types accepts anything the server will take.
 */
export function acceptAttribute(field: RenderableField): string | undefined {
  const accept = field.accept ?? []

  if (accept.length === 0) {
    return undefined
  }

  return accept.map((each) => `.${each.toLowerCase()}`).join(",")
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
    return value.some((entry) => text(entry) === target)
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
