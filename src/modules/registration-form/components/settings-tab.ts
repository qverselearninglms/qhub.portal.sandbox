import { NIGERIAN_STATES } from "../fixed-answers"
import type { RegistrationSettings } from "../types"

/**
 * THE SETTINGS TAB — S9A.6, canvas `:229-260`, view model `out.se`.
 *
 * ===================================================================
 * WHAT IS HERE AND WHAT IS NOT
 * ===================================================================
 * The canvas draws four cards. Three are lifted whole, because every value
 * in them is a settings key the API already reads and writes:
 *
 *   "When it's open"   — session, opens, closes, the late window and its note
 *   "Admission check"  — the matric format and the two toggles
 *   "After submitting" — the message shown above the payments
 *
 * The fourth, "Fees on submit", ships as its heading, its fixed note, the
 * NAMES of the fees it raises, and the indigene-state control.
 *
 * ITS QUOTE IS GONE ON PURPOSE, AND THAT IS NOW A RULING RATHER THAN AN
 * ESCALATION. This file used to say the `contractLine` and the priced rows
 * were held because no route quotes a contract with no submission to quote
 * against, and because WHO the sample student is had no production source —
 * the canvas hardcoded Science / 100 Level / Degree.
 *
 * B222 §9 settles it: the priced quote lives ONLY on the applicant's own
 * Review, hidden until the answers it prices by exist, and the registrar's
 * card keeps its explainer, the fee names and the indigene setting. The
 * builder canvas was redrawn to match — `se.contractLine` and the amount
 * column are both out of `Registration Form Builder.dc.html:303-305`.
 *
 * So there is no longer a sample student to decide, because there is no
 * longer a price on this card to need one.
 *
 * TWO MORE THINGS THE CANVAS DRAWS THAT ARE NOT LIFTED, each for a reason
 * written down in DEFERRED_BACKLOG.md rather than decided here: the
 * "Semesters this session" input, which has no column, no snapshot key and no
 * validation rule; and the "Open in a new tab" affordance, which belongs to
 * the Preview tab.
 */

/** The three card headings that ship, and the one that half ships. */
export const WHEN_ITS_OPEN = "When it's open"
export const ADMISSION_CHECK = "Admission check"
export const FEES_ON_SUBMIT = "Fees on submit"
export const AFTER_SUBMITTING = "After submitting"

export const SESSION_LABEL = "Session"
export const OPENS_LABEL = "Opens"
export const CLOSES_LABEL = "Closes"
export const LATE_LABEL = "Accept late registrations until"
export const CLEAR_LABEL = "Clear"
export const MATRIC_FORMAT_LABEL = "Matric number format"
export const INDIGENE_LABEL = "Indigene state (for indigene fee rates)"
export const MESSAGE_LABEL = "Message shown above the payments"

/** What the link shows outside the window. */
export const WINDOW_NOTE =
  "Before it opens and after it closes, the link shows the dates and the help email instead of the form."

/**
 * B222 §9's line above the fee names.
 *
 * IT SAYS WHERE THE PRICE IS, which is the whole point of taking the price
 * off this card: a registrar who sees names and no amounts needs to know that
 * is deliberate and where the amounts do appear.
 */
export const FEES_PRICED_ON_REVIEW =
  "Raised on submit, each priced for the student on their Review step:"

/** Where the fees are actually set — the card's fixed note. */
export const FEES_NOTE =
  'Set in Fees & contract, not here. On submit the form raises every fee whose trigger is "After the registration form", priced for that student.'

/** The closing-date error, which the server makes a publish block, not a 422. */
export const DATE_ERROR = "Closing date must be after the opening date"

/**
 * The note under the matric-format box, with the example the SERVER derives.
 *
 * `matricExample` IS SERVED AND IS NOT RECOMPUTED HERE. The canvas builds it
 * from the pattern (`replace("YYYY", "2026").replace(/N+/, "10234")`) and the
 * snapshot sends the same thing as a field — "Derived from the pattern at read
 * time, never stored". Recomputing it would be a second copy of a rule the
 * student-facing validator also reads.
 */
export function matricNote(example: string): string {
  return `YYYY = admission year, NNNNN = serial number. Example a student would type: ${example}`
}

/**
 * Whether the closing date is on or before the opening date.
 *
 * BOTH DATES OR NOTHING. The canvas's test is `T.closes <= T.opens` on two
 * values it assumes are present; both columns are nullable, and in JavaScript
 * `null <= null` is TRUE — so the bare comparison would draw the error on a
 * form with no dates set at all, which is the state a new form starts in.
 */
export function dateError(
  settings: RegistrationSettings | undefined
): string | null {
  const opens = settings?.opensOn ?? null
  const closes = settings?.closesOn ?? null

  if (opens === null || closes === null) {
    return null
  }

  return closes <= opens ? DATE_ERROR : null
}

export type LateNote = {
  text: string
  /** True where the canvas colours the note --neg rather than --txt4. */
  refusing: boolean
}

/**
 * The late window's three-state note (canvas `:510`).
 *
 * THE MIDDLE STATE IS THE ONLY REFUSING ONE, and it is a publish block rather
 * than a rejected keystroke: `lateUntil` carries no `after:closesOn` rule, for
 * two reasons the controller writes down — the ordering is a block by design,
 * and a cross-date rule whose other date is absent from a PATCH body passes
 * silently, so it would enforce nothing on the request that carries this field
 * alone.
 */
export function lateNote(settings: RegistrationSettings | undefined): LateNote {
  const late = settings?.lateUntil ?? null
  const closes = settings?.closesOn ?? null

  if (late === null || late === "") {
    return {
      text: "Empty — the form closes on the closing date.",
      refusing: false,
    }
  }

  if (closes !== null && late <= closes) {
    return { text: "Must be after the closing date.", refusing: true }
  }

  return {
    text: "Open until then. Each fee's own late fee applies after the closing date.",
    refusing: false,
  }
}

export type SettingsToggle = {
  /** The settings key, which is also the PATCH key. */
  key: "admissionCheck" | "oneSubmissionPerMatric"
  label: string
  sub: string
  on: boolean
}

/**
 * The two switches, with the consequence each one states.
 *
 * THE SECOND KEY IS `oneSubmissionPerMatric` AND NOT THE CANVAS'S
 * `oneSubmission`. The canvas's own settings object uses the short name; the
 * column, the snapshot and the PATCH rule all use the long one, and sending
 * the short name would be a `sometimes` rule that never fires — a 200 with
 * nothing written.
 */
export function settingsToggles(
  settings: RegistrationSettings | undefined
): SettingsToggle[] {
  return [
    {
      key: "admissionCheck",
      label: "Check against the admission list",
      sub: "Matric numbers not on the registry's admission list are refused with a contact message.",
      on: settings?.admissionCheck ?? false,
    },
    {
      key: "oneSubmissionPerMatric",
      label: "One registration per matric number",
      sub: "A second attempt is refused and pointed to the registry.",
      on: settings?.oneSubmissionPerMatric ?? false,
    },
  ]
}

/**
 * The states offered as the indigene state.
 *
 * "OUTSIDE NIGERIA" IS EXCLUDED, which is the canvas's own filter — a school
 * cannot be indigenous to it, and the value is compared against a student's
 * state of origin to decide the indigene rate. The server does NOT enforce
 * this (`indigeneState` is `string|max:60` with no `Rule::in`), so the
 * dropdown is the whole of the restriction.
 */
export function indigeneOptions(): string[] {
  return NIGERIAN_STATES.filter((state) => state !== "Outside Nigeria")
}

/**
 * The matric pattern as it is sent.
 *
 * UPPER-CASED ON BOTH SIDES BY DESIGN. The canvas's own input upper-cases on
 * change, and the controller repeats it — "so the live example and the stored
 * format cannot differ in case from what the registrar sees". Doing it here
 * keeps the box and the served example in step before the write lands.
 */
export function matricPatternToSend(value: string): string {
  return value.toUpperCase()
}

/**
 * The three boxes that cannot be emptied.
 *
 * `session`, `matricPattern` and `afterSubmitMessage` are each `['sometimes',
 * 'string', …]` with NO `nullable`, and `ConvertEmptyStringsToNull` turns a
 * cleared box into null — so clearing any of the three is a validation 422
 * with no drawn sentence, and it falls to the catch-all. Recorded rather than
 * worked around: suppressing the write would silently discard the edit, and
 * inventing a refusal line is not this surface's call.
 */
export const NOT_CLEARABLE = [
  "session",
  "matricPattern",
  "afterSubmitMessage",
] as const

/**
 * B224 ask 4.2's own sentence, for a form with no session chosen yet.
 *
 * ⚠ IT IS A PROMPT, NOT A BLANK. The publish card refuses a form in this state
 * with "Choose the session this form is for." — so the control must say what
 * the gate will say, or a registrar reads the refusal and cannot see what it
 * is about.
 */
export const SESSION_UNCHOSEN = "Choose a session"

/**
 * The options the Session select draws — B224 ask 4.2.
 *
 * ===================================================================
 * ⚠ THE CHOSEN SESSION IS ALWAYS AMONG THEM
 * ===================================================================
 * Three states make a `<select>` lose its value silently, and each one shows
 * the registrar a form with no session over a form that has one:
 *
 *  - THE LIST IS NOT THERE. A version published before b224 carries no
 *    `sessions` key at all, and absent must render as "the one it has", not as
 *    "none".
 *  - THE LIST IS SHORT. A school with a long history could outrun whatever cap
 *    the read applies — dropping its oldest, including the one an old form
 *    names.
 *  - THE ROW IS GONE. `registration_forms.session_id` is `nullOnDelete`, so a
 *    deleted session nulls the column rather than deleting the form; while
 *    that read is still cached, the id is a session the list does not have.
 *
 * So the form's own session is prepended when the list does not already carry
 * it, under the name the settings carry — which is the readable copy the
 * server writes beside the id for exactly this.
 */
export function sessionOptions(
  settings:
    | {
        session?: string
        sessionId?: number | null
        sessions?: Array<{ id: number; name: string }>
      }
    | undefined
): Array<{ id: number; name: string }> {
  const list = settings?.sessions ?? []
  const chosen = settings?.sessionId

  if (chosen == null || list.some((session) => session.id === chosen)) {
    return list
  }

  return [{ id: chosen, name: settings?.session || String(chosen) }, ...list]
}
