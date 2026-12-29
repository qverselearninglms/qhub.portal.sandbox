import type { Answer, RenderableField } from "../components/field-renderer"

/**
 * WHETHER AN ANSWER WILL BE ACCEPTED, AND WHAT TO SAY WHEN IT WILL NOT —
 * S9B.3. Canvas `regform.js:112-132`, copy from B94 §4.
 *
 * ===================================================================
 * CODES, AND THE CLIENT COMPOSES THE PROSE
 * ===================================================================
 * `RegistrationFormAnswerValidator` answers
 * `['code' => 'LENGTH_ABOVE_MAXIMUM']` and nothing more for all but two of its
 * refusals, because the operands are already in the field spec the client is
 * holding. So one vocabulary serves both directions: this module's local check
 * produces the same codes the submit returns, and one sentence table renders
 * either.
 *
 * THE TWO THAT CARRY OPERANDS are `FILE_TOO_LARGE` (`sizeBytes`, which the
 * client cannot know for a file the server rejected after upload) and
 * `ADMISSION_RECORD_DISAGREES` (`lockedKey` and `recordValue`, which live in
 * the registry's admission list and never reach the browser).
 *
 * ===================================================================
 * THE SERVER IS THE AUTHORITY, NOT THE CANVAS
 * ===================================================================
 * Where the two differ this follows the server, because the server is what
 * accepts the submission. Two places they differ, both load-bearing:
 *
 *   - A BLANK MATRIC PATTERN CHECKS NOTHING. The canvas's `patRe("")` builds
 *     `/^$/i`, which matches only the empty string — so a school that has not
 *     set a format would have every matric number refused. The server returns
 *     true and says why: "an institution that has not set a matric format has
 *     not told anybody what one looks like, and refusing every number against
 *     a format nobody published would refuse every student."
 *
 *   - THE PATTERN'S SLASHES ARE ESCAPED. `AdmissionNumberFormat` notes that
 *     the drawn character class does not escape "/", and matric formats are
 *     full of them ("KASU/YYYY/NNNNN").
 *
 * ===================================================================
 * THREE ARMS OF THE DRAWN CHECK ARE NOT PORTED, BY RULING
 * ===================================================================
 * The canvas matches the matric number against the registry's admission list
 * as the student types, prefilling their name and programme from the matched
 * row. B94 §17 closed that — "No prefill from the admission list" — and there
 * is no public read of the list to do it with: "the design prefills a matched
 * student's name and programme from it, which at a public address is a lookup
 * of the registry's admission list by anybody with the link."
 *
 * So `MATRIC_NOT_ON_ADMISSION_LIST`, `JAMB_DOES_NOT_MATCH_RECORD` and
 * `ADMISSION_RECORD_DISAGREES` are never produced HERE. They are still
 * rendered, because the submit checks all three server-side and a student
 * whose details disagree with their admission letter meets them there.
 *
 * AND THE UNDER-14 ARM IS NOT PORTED EITHER, matching the server, which
 * reports the same gap: the canvas keys it on its own seeded field id
 * (`f.id === "f_dob"`) and there is no `dob` among the eleven locked keys, so
 * there is nothing in production to key it on.
 */

/** Every field-level refusal the submit can answer with. */
export type RefusalCode =
  | "REQUIRED"
  | "MATRIC_FORMAT"
  | "MATRIC_NOT_ON_ADMISSION_LIST"
  | "JAMB_DOES_NOT_MATCH_RECORD"
  | "ADMISSION_RECORD_DISAGREES"
  | "JAMB_FORMAT"
  | "EMAIL_FORMAT"
  | "PHONE_FORMAT"
  | "NUMBER_EXPECTED"
  | "NUMBER_BELOW_MINIMUM"
  | "NUMBER_ABOVE_MAXIMUM"
  | "LENGTH_BELOW_MINIMUM"
  | "LENGTH_ABOVE_MAXIMUM"
  | "FILE_TYPE_NOT_ACCEPTED"
  | "FILE_TOO_LARGE"
  | "OPTION_NOT_OFFERED"
  | "DATE_EXPECTED"
  | "ANSWER_SHAPE_UNEXPECTED"
  // B209's repeating group and exam results grid. One code per drawn
  // sentence, because the sentences are the spec and the server sends only
  // the code and its operands.
  | "RESULTS_SITTING_INCOMPLETE"
  | "RESULTS_YEAR_IN_FUTURE"
  | "RESULTS_SITTING_HAS_NO_SUBJECTS"
  | "RESULTS_ROW_INCOMPLETE"
  | "RESULTS_SUBJECT_LISTED_TWICE"
  | "RESULTS_TOO_MANY_SITTINGS"
  | "RESULTS_CREDIT_MISSING"
  | "RESULTS_TOO_FEW_CREDITS"
  | "GROUP_TOO_FEW_ENTRIES"
  /*
   * B224 ask 5 — the second choice programme. THE ONLY CROSS-FIELD CODE in
   * this union: every other one is a verdict on one answer against its own
   * field's rules, and this one is a verdict on two answers against each
   * other. That is why it is raised in `stepRefusals`, which holds every
   * answer, and not in `checkAnswer`, which is handed one.
   */
  | "SECOND_CHOICE_SAME_AS_FIRST"
  /*
   * B224 asks 3 and 4 — the two the SERVER raises and this form cannot. Both
   * are refusals on a LOCKED question whose options the applicant picked from,
   * so the drawn form cannot produce either: they arrive when something posted
   * an answer the form never offered, or when a registrar changed the form's
   * session between the applicant loading it and submitting.
   *
   * They are here for the same reason every server-only code is — a refusal
   * with no sentence falls to the catch-all, which says "This answer didn't go
   * through" about an answer the applicant cannot see anything wrong with.
   */
  | "MODE_OF_STUDY_NOT_OFFERED"
  | "START_TERM_NOT_IN_SESSION"

/** A refusal, with the operands the two that carry them carry. */
export type AnswerRefusal = {
  code: RefusalCode | string
  /** `FILE_TOO_LARGE` only. */
  sizeBytes?: number
  /** `ADMISSION_RECORD_DISAGREES` only. */
  lockedKey?: string
  recordValue?: string
  /**
   * B209'S PREFIXES. The five per-sitting refusals and the sub-question ones
   * are PREFIXED only when there is more than one sitting or entry — the
   * canvas writes `S0.length > 1 ? "Sitting " + (i + 1) + ": " : ""` — so both
   * the index and the count travel, and this file decides whether to draw it.
   */
  sitting?: number
  sittingCount?: number
  entry?: number
  entryCount?: number
  /** The group's item noun, which its sentences lowercase. */
  item?: string
  /** `GROUP_TOO_FEW_ENTRIES` only. */
  min?: number
  /** The sub-question a group's inner refusal belongs to. */
  subFieldId?: number
  subFieldLabel?: string
  /** `RESULTS_SUBJECT_LISTED_TWICE` only. */
  subject?: string
  /**
   * `RESULTS_TOO_MANY_SITTINGS` carries BOTH: the source compares against the
   * coerced limit and PRINTS the raw value, so a field set to 0 enforces a
   * limit of one and still reads "0 sittings".
   */
  sittings?: number | string | null
  allowed?: number
  /** The two credit refusals. */
  credit?: string
  subjects?: string[]
  need?: number
  have?: number
}

/** What the sentences need that is not on the field itself. */
export type CheckContext = {
  matricPattern: string | null
  /** The registrar's own example, which the mis-format sentence prefers. */
  matricExample: string | null
  /** The institution's short name, for the admission-list sentence. */
  short: string | null
}

/** `/^\d{10,11}[A-Z]{2}$/` — `AdmissionNumberFormat::JAMB_PATTERN`. */
const JAMB = /^\d{10,11}[A-Z]{2}$/

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/

const PHONE = /^(\+?234|0)[789][01]\d{8}$/

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/

const BYTES_PER_MEGABYTE = 1048576

/**
 * The institution's matric format as an expression —
 * `AdmissionNumberFormat::matricExpression()`, construction for construction.
 *
 * A RUN OF THREE OR MORE Ns IS A SERIAL ONE DIGIT EITHER SIDE of the run's
 * own width, "because registries number their intakes to their own width", so
 * `KASU/YYYY/NNNNN` takes four to six digits.
 */
export function matricExpression(pattern: string): RegExp {
  /*
   * `preg_quote($pattern, '/')`'S OWN SET, character for character: . \ + * ?
   * [ ^ ] $ ( ) { } = ! < > | : - # and the "/" the delimiter argument adds.
   *
   * NO WIDER, deliberately. An earlier draft escaped a handful more (& , ; '
   * " ` ~ @ %), which changes nothing in a browser but makes this
   * construction a second mapping rule — and the server's own docblock is
   * about exactly that: if the list and the form "built the expression
   * separately, a registry could import a list of rows the form would then
   * refuse every one of".
   */
  const quoted = pattern.replace(/[.\\+*?[^\]$(){}=!<>|:\-#/]/g, "\\$&")

  const dated = quoted.replace("YYYY", "\\d{4}")

  const serialised = dated.replace(/N{3,}/, (run) => {
    const length = run.length

    return `\\d{${Math.max(3, length - 1)},${length + 1}}`
  })

  return new RegExp(`^${serialised}$`, "i")
}

/**
 * Whether a matric number is in the institution's format.
 *
 * A BLANK PATTERN ACCEPTS ANYTHING, which is the server's answer and not a
 * fallthrough — see this module's docblock.
 */
export function matchesMatric(pattern: string | null, value: string): boolean {
  const format = (pattern ?? "").trim()

  if (format === "") {
    return true
  }

  return matricExpression(format).test(value)
}

/** Whether a JAMB number is ten or eleven digits then two letters. */
export function matchesJamb(value: string): boolean {
  return JAMB.test(value.toUpperCase())
}

/**
 * Whether an answer counts as given.
 *
 * A CONSENT BOX IS EMPTY UNLESS IT IS EXACTLY `true` (`v !== true` — `:115`),
 * so an untouched box and a box turned on and off again are the same answer.
 */
function isEmpty(field: RenderableField, value: Answer): boolean {
  if (field.type === "consent") {
    return value !== true
  }

  if (value === undefined || value === null) {
    return true
  }

  if (Array.isArray(value)) {
    return value.length === 0
  }

  return String(value).trim() === ""
}

/**
 * The refusal this answer would meet, or null if it would be accepted.
 *
 * ORDER FOLLOWS THE DRAWN CHECK, which matters where two could fire: a
 * required field that is empty is told it is required rather than told its
 * format is wrong, and a text block is never refused at all.
 */
export function checkAnswer(
  field: RenderableField,
  value: Answer,
  context: CheckContext
): AnswerRefusal | null {
  if (field.type === "note") {
    return null
  }

  if (isEmpty(field, value)) {
    return field.required ? { code: "REQUIRED" } : null
  }

  /*
   * A CHECKED-OFF LIST AND A TICKED BOX HAVE NO FORMAT TO CHECK past the
   * option arm below, and `String(["a","b"])` would make "a,b" out of a
   * multiple choice — so the text arms read the single string only.
   */
  const text = Array.isArray(value) ? "" : String(value).trim()

  if (
    field.locked === "matric" &&
    !matchesMatric(context.matricPattern, text)
  ) {
    return { code: "MATRIC_FORMAT" }
  }

  if (field.locked === "jamb" && !matchesJamb(text)) {
    return { code: "JAMB_FORMAT" }
  }

  if (field.type === "email" && !EMAIL.test(text)) {
    return { code: "EMAIL_FORMAT" }
  }

  if (field.type === "phone" && !PHONE.test(text.replace(/[\s-]/g, ""))) {
    return { code: "PHONE_FORMAT" }
  }

  if (field.type === "number") {
    if (text === "" || Number.isNaN(Number(text))) {
      return { code: "NUMBER_EXPECTED" }
    }

    const bound = numberBounds(field)

    if (bound.min !== null && Number(text) < bound.min) {
      return { code: "NUMBER_BELOW_MINIMUM" }
    }

    if (bound.max !== null && Number(text) > bound.max) {
      return { code: "NUMBER_ABOVE_MAXIMUM" }
    }
  }

  if (field.type === "text" || field.type === "textarea") {
    if (typeof field.minLength === "number" && text.length < field.minLength) {
      return { code: "LENGTH_BELOW_MINIMUM" }
    }

    if (typeof field.maxLength === "number" && text.length > field.maxLength) {
      return { code: "LENGTH_ABOVE_MAXIMUM" }
    }
  }

  /*
   * A DATE FIELD HOLDS A DATE, which is all the server checks: "the drawn
   * control is a date picker, and a public endpoint meets whatever is
   * posted". Checked as the calendar day it is sent as, and not by
   * constructing a Date — `new Date("2026-02-31")` is a valid instant in
   * March, so a day no month had would pass.
   */
  if (field.type === "date" && !isCalendarDay(text)) {
    return { code: "DATE_EXPECTED" }
  }

  return optionRefusal(field, value)
}

/** The numeric bounds, which arrive as strings on the wire. */
function numberBounds(field: RenderableField): {
  min: number | null
  max: number | null
} {
  const read = (bound: string | null | undefined): number | null => {
    const text = (bound ?? "").trim()

    return text === "" || Number.isNaN(Number(text)) ? null : Number(text)
  }

  return { min: read(field.min), max: read(field.max) }
}

/** Whether this is a day that existed, and not merely a parseable string. */
function isCalendarDay(text: string): boolean {
  if (!ISO_DAY.test(text)) {
    return false
  }

  const parsed = new Date(`${text}T00:00:00Z`)

  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === text
  )
}

/**
 * Whether every chosen option is still one the form offers.
 *
 * REACHABLE WITHOUT ANYBODY MISBEHAVING: the answers are kept on the device
 * and a registrar can publish a new version between a student starting and
 * finishing, so the option they picked on Monday may be gone on Tuesday —
 * which is what B94 §4's sentence says ("isn't available any more").
 */
function optionRefusal(
  field: RenderableField,
  value: Answer
): AnswerRefusal | null {
  const offered = field.options

  if (offered === undefined || offered.length === 0) {
    return null
  }

  /*
   * THE OPTION CHECK IS FOR CHOICE CONTROLS, and only those answer with a list
   * of strings. A group's or a grid's answer is a list of objects and has no
   * option list to be measured against — `offered` is empty for both, so this
   * returns above; the narrowing keeps that true by construction.
   */
  const chosen = Array.isArray(value)
    ? value.filter((each): each is string => typeof each === "string")
    : [String(value).trim()]

  return chosen.every((each) => offered.includes(each))
    ? null
    : { code: "OPTION_NOT_OFFERED" }
}

/**
 * The refusal an upload would meet — the drawn change handler's two checks
 * (`fileCh`, `:239-241`), in the drawn ORDER.
 *
 * SIZE IS CHECKED AFTER TYPE HERE, which is the canvas's order and the
 * server's: a 12 MB PDF on a JPG-only field is told the type is wrong.
 */
export function checkUpload(
  field: RenderableField,
  file: { name: string; size: number }
): AnswerRefusal | null {
  const accept = field.accept ?? []

  const extension = (file.name.split(".").pop() ?? "")
    .toUpperCase()
    .replace("JPEG", "JPG")

  if (accept.length > 0 && !accept.includes(extension)) {
    return { code: "FILE_TYPE_NOT_ACCEPTED" }
  }

  const limit = field.maxMB ?? null

  if (limit !== null && file.size > limit * BYTES_PER_MEGABYTE) {
    return { code: "FILE_TOO_LARGE", sizeBytes: file.size }
  }

  return null
}

/** The example a mis-formatted matric number is shown. */
function matricExampleFor(context: CheckContext): string {
  const given = (context.matricExample ?? "").trim()

  /*
   * THE REGISTRAR'S OWN EXAMPLE FIRST. The server serves `matricExample`
   * beside the pattern for exactly this sentence, so the drawn substitution
   * below is the fallback rather than the rule — and it is only a fallback
   * because `matricExample` is nullable on the wire.
   */
  if (given !== "") {
    return given
  }

  return (context.matricPattern ?? "")
    .replace("YYYY", "2026")
    .replace(/N+/, "10234")
}

/**
 * What a student is told about a refused answer.
 *
 * ONE TABLE FOR BOTH DIRECTIONS — a code this module produced locally and a
 * code the submit returned render the same sentence, because they are the same
 * code.
 *
 * AND AN UNKNOWN CODE IS NOT A BLANK. B94 §4 gives the catch-all and its
 * placement: "any unknown code" shows the same under-the-field sentence. Two
 * known codes reach it too — `JAMB_DOES_NOT_MATCH_RECORD`, which the canvas
 * draws as the empty string because it reports that mismatch on the matric
 * field instead, and any code a later server adds before this table does.
 */
const CATCH_ALL =
  "This answer didn't go through. Check it and try again — your other answers are saved."

/**
 * An operand's text, or null when there is nothing to interpolate.
 *
 * THE HOLE THIS CLOSES IS A REAL ONE. Every bound sentence takes its operand
 * from the FIELD rather than from the refusal, and the refusal can arrive for
 * a field the client's copy does not have the bound on — the student's device
 * holds answers across a republish, so a version that gained a maximum length
 * can refuse an answer the browser is still describing with the old spec. The
 * sentence then reads "At most  characters".
 *
 * A completeness test over every code found it: "At least " is nine
 * characters of sentence and no information.
 */
function operand(value: string | number | null | undefined): string | null {
  const text = String(value ?? "").trim()

  return text === "" ? null : text
}

/**
 * ===================================================================
 * THE TWO B224 REFUSALS THAT NAME NO FIELD — asks 3 and 4.3
 * ===================================================================
 * Exported as constants, and read from here by BOTH readers, because these
 * two arrive by a different road from every other refusal in this file.
 *
 * ⚠ THE SERVER RAISES THEM AT ENVELOPE LEVEL, WITH NO `fieldId`. They are
 * thrown by the mapper rather than raised by the validator —
 * `ApplicationFromSubmission::semester()` throws START_TERM_NOT_IN_SESSION and
 * `fromVocabulary()` throws MODE_OF_STUDY_NOT_OFFERED, both bare — because the
 * write runs after the submission is stored, when the per-field refusal pass
 * is already over. So `said()` alone can never be reached for either one, and
 * an applicant met the catch-all instead of the sentence Design wrote.
 *
 * NEITHER SENTENCE TAKES AN OPERAND, which is what makes a constant honest
 * here: the banner has no field and no check context to pass, and inventing a
 * placeholder field just to reach a switch arm would be the wrong shape.
 *
 * ONE COPY OF EACH STRING. `said()` returns these rather than its own literal,
 * so a Design revision cannot land in the field line and miss the banner.
 */
export const FIELDLESS_REFUSALS = {
  MODE_OF_STUDY_NOT_OFFERED: "That mode of study isn't one this school offers.",
  START_TERM_NOT_IN_SESSION:
    "That start term isn't one of this session's semesters.",
} as const

export function answerRefusalSaid(
  refusal: AnswerRefusal | null,
  field: RenderableField,
  context: CheckContext
): string {
  if (refusal === null) {
    return ""
  }

  return said(refusal, field, context) ?? CATCH_ALL
}

/**
 * The drawn sentence, or null when it has no sentence or no operands for one —
 * either way B94 §4's catch-all, which is what the caller substitutes.
 */
function said(
  refusal: AnswerRefusal,
  field: RenderableField,
  context: CheckContext
): string | null {
  /*
   * ⚠ THE SUB-QUESTION WRAP IS TESTED BEFORE THE SWITCH, NOT IN ITS DEFAULT.
   * A sub-question's refusal arrives under its OWN code — PHONE_FORMAT for a
   * phone inside a group — so it matches that code's own case and returns the
   * bare sentence long before any default branch could wrap it. The wrapping
   * is a property of the ENVELOPE, not of the code, so it is decided here.
   *
   * `subFieldSaid` recurses with `subFieldLabel` cleared, which is what stops
   * this from looping.
   */
  if (refusal.subFieldLabel !== undefined) {
    return subFieldSaid(refusal, field, context)
  }

  switch (refusal.code) {
    case "REQUIRED":
      /*
       * THREE SENTENCES FOR ONE CODE, on the control rather than the code:
       * "Tick the box to continue" for a consent box and "Upload this file"
       * for an upload (`:117`). A box is not something you fill in.
       */
      if (field.type === "consent") {
        return "Tick the box to continue"
      }

      return field.type === "file" ? "Upload this file" : "This is required"

    case "MATRIC_FORMAT": {
      const example = operand(matricExampleFor(context))

      return example === null
        ? null
        : `Use the format on your admission letter — ${example}`
    }

    case "MATRIC_NOT_ON_ADMISSION_LIST": {
      const short = operand(context.short)

      return short === null
        ? null
        : `We couldn't match those details to ${short}'s admission list. Check them against your admission letter.`
    }

    case "ADMISSION_RECORD_DISAGREES": {
      const onRecord = operand(refusal.recordValue)

      return onRecord === null
        ? null
        : `Your admission is for ${onRecord}. Contact the registry if that's wrong.`
    }

    case "JAMB_FORMAT":
      return "JAMB numbers are 10–11 digits then two letters, e.g. 20261234567AB"

    case "EMAIL_FORMAT":
      return "Enter a full email address"

    case "PHONE_FORMAT":
      return "Enter a Nigerian mobile number, e.g. 0803 123 4567"

    case "NUMBER_EXPECTED":
      return "Enter a number"

    case "NUMBER_BELOW_MINIMUM": {
      const min = operand(field.min)

      return min === null ? null : `At least ${min}`
    }

    case "NUMBER_ABOVE_MAXIMUM": {
      const max = operand(field.max)

      return max === null ? null : `At most ${max}`
    }

    case "LENGTH_BELOW_MINIMUM": {
      const min = operand(field.minLength)

      return min === null ? null : `At least ${min} characters`
    }

    case "LENGTH_ABOVE_MAXIMUM": {
      const max = operand(field.maxLength)

      return max === null ? null : `At most ${max} characters`
    }

    case "FILE_TYPE_NOT_ACCEPTED": {
      const accepted = operand((field.accept ?? []).join(", "))

      return accepted === null
        ? null
        : `That file type isn't accepted — use ${accepted}`
    }

    case "FILE_TOO_LARGE": {
      const limit = operand(field.maxMB)
      const size = operand(refusal.sizeBytes)

      return limit === null || size === null
        ? null
        : `That file is ${(Number(size) / BYTES_PER_MEGABYTE).toFixed(1)} MB — the limit is ${limit} MB`
    }

    case "OPTION_NOT_OFFERED":
      return "That choice isn't available any more. Pick one from the list."

    case "DATE_EXPECTED":
      return "Enter a date, like 14/03/2006."

    case "ANSWER_SHAPE_UNEXPECTED":
      return "We couldn't read this answer. Clear it and enter it again."

    /*
     * ===================================================================
     * B209 · THE RESULTS GRID
     * ===================================================================
     * Five of these are per-sitting and carry the drawn prefix; the last
     * three are about the answer as a whole and carry none. `sittingSaid`
     * applies the prefix, so the sentences below read exactly as the canvas
     * writes them after the prefix — lower case, because they continue it.
     */
    case "RESULTS_SITTING_INCOMPLETE":
      return sittingSaid(
        refusal,
        "choose the exam and year, and enter your exam number."
      )

    case "RESULTS_YEAR_IN_FUTURE":
      return sittingSaid(refusal, "the exam year can't be in the future.")

    case "RESULTS_SITTING_HAS_NO_SUBJECTS":
      return sittingSaid(refusal, "add at least one subject and grade.")

    case "RESULTS_ROW_INCOMPLETE":
      return sittingSaid(
        refusal,
        "every subject needs a grade, and every grade a subject."
      )

    case "RESULTS_SUBJECT_LISTED_TWICE": {
      const subject = operand(refusal.subject)

      return subject === null
        ? null
        : sittingSaid(refusal, `${subject} is listed twice.`)
    }

    case "RESULTS_TOO_MANY_SITTINGS": {
      /*
       * THE RAW VALUE IS PRINTED AND THE COERCED ONE PLURALISES, which is the
       * source's own split: `"Use at most " + f.sittings + " sitting" +
       * (+f.sittings === 1 ? "" : "s")`.
       */
      const printed = operand(refusal.sittings)
      const allowed = Number(refusal.allowed ?? 0)

      return printed === null
        ? null
        : `Use at most ${printed} sitting${allowed === 1 ? "" : "s"}.`
    }

    case "RESULTS_CREDIT_MISSING": {
      const subjects = refusal.subjects ?? []

      return subjects.length === 0
        ? null
        : `You need at least a ${refusal.credit ?? DEFAULT_CREDIT} in ${andList(subjects)}.`
    }

    case "RESULTS_TOO_FEW_CREDITS": {
      const need = operand(refusal.need)
      const have = operand(refusal.have)

      return need === null || have === null
        ? null
        : `You need credits (${refusal.credit ?? DEFAULT_CREDIT} or better) in at least ${need} subjects — you have ${have}.`
    }

    /*
     * ===================================================================
     * B209 · THE REPEATING GROUP
     * ===================================================================
     */
    case "GROUP_TOO_FEW_ENTRIES": {
      const min = operand(refusal.min)
      const noun = itemNoun(refusal)

      /*
       * THE SENTENCE NAMES THE NUMBER TWICE and the noun once, lowercased:
       * "Add at least 2 — next of kin details are needed for 2 people."
       */
      return min === null
        ? null
        : `Add at least ${min} — ${noun.toLowerCase()} details are needed for ${min} people.`
    }

    /*
     * B224 ask 5, VERBATIM. The ruling gives this sentence in quotation marks
     * and it takes no operand — naming the programme would read "Choose a
     * different programme from Microbiology", which says what was chosen
     * rather than what to do about it.
     */
    case "SECOND_CHOICE_SAME_AS_FIRST":
      return "Choose a different programme from your first choice."

    /* B224 asks 3 and 4.3. See FIELDLESS_REFUSALS for why they are constants. */
    case "MODE_OF_STUDY_NOT_OFFERED":
    case "START_TERM_NOT_IN_SESSION":
      return FIELDLESS_REFUSALS[refusal.code]

    default:
      return null
  }
}

/** `C6` — `ExamResults::DEFAULT_CREDIT`, and the canvas's `f.credit || "C6"`. */
const DEFAULT_CREDIT = "C6"

/** The group's item noun, which defaults the way the canvas does. */
function itemNoun(refusal: AnswerRefusal): string {
  const given = String(refusal.item ?? "").trim()

  return given === "" ? "entry" : given
}

/**
 * "X, Y and Z" — the canvas's `andList`, which uses no Oxford comma and
 * returns "" for an empty list.
 */
function andList(items: string[]): string {
  if (items.length <= 1) {
    return items.join("")
  }

  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`
}

/**
 * A per-sitting sentence, prefixed ONLY when there is more than one sitting.
 *
 * `S0.length > 1 ? "Sitting " + (i + 1) + ": " : ""` — and the count is the
 * RAW list's, so a blank first sitting still counts. One sitting reads
 * "choose the exam and year…" with no prefix at all, which is why the
 * sentences are stored lower case.
 */
function sittingSaid(refusal: AnswerRefusal, tail: string): string {
  const count = Number(refusal.sittingCount ?? 0)
  const index = Number(refusal.sitting ?? 0)

  /*
   * ⚠ UNPREFIXED, THE SENTENCE KEEPS ITS LOWER-CASE FIRST LETTER, because
   * that is what the canvas draws. `Registration Form.dc.html:137` paints
   * `{{ f.err }}` straight into a div with no text-transform, so a single
   * sitting really does read "choose the exam and year…" with a small c.
   *
   * It looks like an oversight in the drawn artefact, and capitalising it
   * here would be the obvious fix — but changing the case of drawn copy is
   * still changing drawn copy, and it would put this file out of step with
   * the canvas for a reason nobody recorded. Raised as a design ask instead.
   */
  if (count <= 1 || index < 1) {
    return tail
  }

  return `Sitting ${index}: ${tail}`
}

/**
 * A sub-question's own refusal, wrapped as the canvas wraps it:
 * `(items.length > 1 ? it + " " + (i + 1) + " · " : "") + sf.label + ": " +
 * e.charAt(0).toLowerCase() + e.slice(1)`.
 *
 * ⚠ THE INNER SENTENCE IS LOWERCASED AT ITS FIRST LETTER, because it now
 * follows a colon. "Enter a Nigerian mobile number" becomes
 * "Next of kin 2 · Phone number: enter a Nigerian mobile number".
 */
function subFieldSaid(
  refusal: AnswerRefusal,
  field: RenderableField,
  context: CheckContext
): string | null {
  /*
   * THE INNER REFUSAL IS READ AGAINST THE SUB-QUESTION, not the group — a
   * phone format sentence does not depend on the group's own type, but
   * REQUIRED does, and reading it against the group would answer
   * "Add at least one next of kin" inside its own entry.
   */
  const subField = (field.subFields ?? []).find(
    (candidate) => candidate.id === refusal.subFieldId
  )

  const inner = said(
    { ...refusal, subFieldLabel: undefined },
    subField ?? field,
    context
  )

  if (inner === null) {
    return null
  }

  const label = operand(refusal.subFieldLabel)

  if (label === null) {
    return inner
  }

  const count = Number(refusal.entryCount ?? 0)
  const index = Number(refusal.entry ?? 0)
  /*
   * THE ITEM NOUN KEEPS ITS OWN CASE HERE, unlike in GROUP_TOO_FEW_ENTRIES
   * which lowercases it mid-sentence. The canvas writes `it + " " + (i + 1) +
   * " · "` with no transform, so a group labelled "Next of kin" reads
   * "Next of kin 2 · Phone number: enter a Nigerian mobile number".
   */
  const prefix =
    count > 1 && index >= 1 ? `${itemNoun(refusal)} ${index} · ` : ""

  return `${prefix}${label}: ${lowercaseFirst(inner)}`
}

function lowercaseFirst(text: string): string {
  return text === "" ? text : text.charAt(0).toLowerCase() + text.slice(1)
}
