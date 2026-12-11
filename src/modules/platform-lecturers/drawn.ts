/**
 * EVERY SENTENCE THE CONSOLE'S "Add lecturer" DRAWS — B139 §6d and
 * `Programmes.dc.html:160-176` (markup) / `:339-348` (logic).
 *
 * ===================================================================
 * WHY THIS SCREEN EXISTS
 * ===================================================================
 * `a_programme_is_open` is a go-live clause, a programme cannot be opened
 * without a coordinator, and a coordinator must be a lecturer-role user INSIDE
 * the school. Until B139 §6d there was no platform-host verb that made one, so
 * `NO_COORDINATOR` could not clear until the school's own admin had accepted
 * an invitation and built an account — the step most likely to stall a real
 * onboarding, because it is the one that waits on somebody else.
 *
 * §6d's answer is this card plus the ruling that an INVITED lecturer counts:
 * "the check clears without waiting for them to accept."
 *
 * ===================================================================
 * WHICH REFUSALS ARE CLIENT-SIDE, AND WHY ONLY THOSE
 * ===================================================================
 * The house rule the Faculties tab beside this one states: a refusal the
 * SERVER has is rendered in the server's words, never kept as a second copy
 * here. §6d lists seven errors; five of them the API does not have:
 *
 *  - "Enter the first name." / "Enter the last name." — the API's `firstName`
 *    and `lastName` are NULLABLE (it splits `fullName` when they are absent),
 *    so it has no refusal for either; and even its `fullName` rule answers
 *    Laravel's own "The full name field is required."
 *  - "Enter a work email." — the API refuses a malformed address with
 *    Laravel's "The email field must be a valid email address."
 *  - "Enter the staff number." / "Choose the department." — same, for
 *    `staffNumber` and `departmentId`.
 *
 * The other two ARE the API's, with sentences Design drew for the registry's
 * own invite modal (IP39:1439 and IP39:1447). They arrive as ordinary Laravel
 * validation errors and are read back through `inviteRefusals`, which is the
 * registry modal's own reader — see `refusalFor` below for the one place §6d
 * and IP39 disagree and why IP39 wins.
 *
 * ===================================================================
 * AND ONE DESIGN GAP, RAISED RATHER THAN FILLED
 * ===================================================================
 * The Title select offers §6d's FIVE labels, because that is what the ruling
 * and the canvas draw. B124's closed vocabulary — which §6d names as the
 * authority ("Title (closed set, B124)") — has EIGHT: Engr., Arc. and Barr.
 * are the three this select cannot offer. The column and the API accept all
 * eight, so this is one line to widen once Design says which list the console
 * should carry. It is not widened here: three options the canvas does not draw
 * would be copy authored in this file.
 */

import {
  EMAIL_TAKEN,
  STAFF_NUMBER_TAKEN,
  inviteRefusals,
} from "@/modules/portal/data/inviteLecturer"

/* ------------------------------------------------------------------ *
 * The card's heading and its two standing sentences
 * ------------------------------------------------------------------ */

/** `:162` */
export const ADD_LECTURER_TITLE = "Add lecturer"

/** `:163` */
export const ADD_LECTURER_PURPOSE =
  "For a school being onboarded. They're invited by email, and can be made a programme coordinator straight away — before they accept."

/** `:175` */
export const SEND_INVITE = "Send invite"

/**
 * `:339` — the line beside the button, with `{{ short }}` resolved.
 *
 * Takes the resolved string rather than resolving one here: a sentence with a
 * blank in the middle of it is worse than the school's full name.
 *
 * This used to say the drawer hands every card `shortName ?? name`. It no
 * longer does (B207 ask 11) — that fallback could never fire, because the API
 * already resolves the name — but the reason this helper takes a string rather
 * than an institution is the same either way.
 */
export function addLecturerNote(shortName: string): string {
  return `After go-live, ${shortName} adds its own lecturers in its portal.`
}

/* ------------------------------------------------------------------ *
 * The six fields
 * ------------------------------------------------------------------ */

/** `:166`, `:167`, `:170`, `:171` — the four typed boxes' placeholders. */
export const FIRST_NAME_PLACEHOLDER = "First name"
export const LAST_NAME_PLACEHOLDER = "Last name"
export const WORK_EMAIL_PLACEHOLDER = "Work email"
export const STAFF_NUMBER_PLACEHOLDER = "Staff number"

/** `:342` — the department select's own empty option, which is its label. */
export const DEPARTMENT_PLACEHOLDER = "Department"

/**
 * `:340` — the Title select's options: B144 §B2's EIGHT, in B124's order.
 *
 * THE LABEL IS DESIGN'S AND THE KEY IS THE API's. `lecturers.title` stores
 * `DR`; "Dr." is its rendering, and B124 is emphatic that the stops and the
 * British-style omissions ("Mr", "Mrs", "Ms" take none) are display and must
 * not become data. So the pairing is declared once, here, beside the order it
 * has to keep — and the key is NOT derived from the label, because
 * `label.toUpperCase().replace(".", "")` gives `DR` and `PROF` correctly and
 * gives `ENGR`/`ARC`/`BARR` wrong.
 *
 * ===================================================================
 * §B2 WITHDREW THE CANVAS'S FIVE, AND ITS ORDER WITH THEM
 * ===================================================================
 * §6d drew five (Dr., Prof., Mr, Mrs, Ms) with Dr. first; §B2 is one line:
 * "eight titles. B139 §6d's five are withdrawn." So Engr., Arc. and Barr.
 * join them, and the order is B124's own, which `LecturerTitles::LABELS`
 * states is load-bearing twice: "the order of the registry's select (academic
 * titles first, then professional, then courtesy), and the order the import's
 * refusal sentence names them in". Two orders for one vocabulary is what a
 * lecturer would read as two different lists.
 *
 * THE DEFAULT STAYS "Dr." — `:341`, and §B2 does not touch it. It is no
 * longer the first option, which is the canvas's own choice and not a drift:
 * the select opens on a value rather than on an empty row.
 */
export const TITLE_OPTIONS = [
  { key: "PROF", label: "Prof." },
  { key: "DR", label: "Dr." },
  { key: "ENGR", label: "Engr." },
  { key: "ARC", label: "Arc." },
  { key: "BARR", label: "Barr." },
  { key: "MR", label: "Mr" },
  { key: "MRS", label: "Mrs" },
  { key: "MS", label: "Ms" },
] as const

/** `:341` — the select opens on "Dr.", and the canvas draws no empty option. */
export const DEFAULT_TITLE_KEY = "DR"

/**
 * `:347` — the designation the canvas gives an invited lecturer.
 *
 * The API requires `designation` (`max:100`) and §6d draws no field for it, so
 * the value is the canvas's own `rank`. NOT authored: the registry's modal
 * collects this field and the canvas chose a value for the console instead of
 * a sixth box.
 */
export const INVITED_DESIGNATION = "Lecturer"

/** The API's own bound, so a paste cannot reach a 422 this card can prevent. */
export const STAFF_NUMBER_MAX = 30

/* ------------------------------------------------------------------ *
 * §6d's five client-side refusals, and the two the API owns
 * ------------------------------------------------------------------ */

/** §6d / `:344`, in the canvas's order. */
export const FIRST_NAME_REQUIRED = "Enter the first name."
export const LAST_NAME_REQUIRED = "Enter the last name."
export const WORK_EMAIL_REQUIRED = "Enter a work email."
export const STAFF_NUMBER_REQUIRED = "Enter the staff number."
export const DEPARTMENT_REQUIRED = "Choose the department."

/**
 * `:344`'s own address test, lifted rather than replaced.
 *
 * Deliberately not a stricter one. The canvas's rule is what decides which
 * addresses see "Enter a work email." instead of reaching the API, and a
 * tighter client rule would refuse, in Design's words, an address the API
 * would have accepted.
 */
const EMAIL_SHAPE = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/

/**
 * What the card's one error slot says before any request is made — `:344`'s
 * chain, minus the two checks only the server can run.
 *
 * THE TWO GAPS IN THE CHAIN ARE THE POINT. The canvas tests the taken address
 * between the email and the staff number, and the taken staff number between
 * the staff number and the department, because its mock holds the school's
 * whole lecturer list in memory. This console does not: the drawer's staff
 * table is paged by the API (eight rows at a time), so a check against what is
 * loaded would be a false negative for every school with more lecturers than a
 * page — it would pass the request through and then show a refusal anyway.
 * Those two are the API's, in `refusalFor`, and the relative order the operator
 * experiences is unchanged.
 */
export function addLecturerRefusal(form: {
  firstName: string
  lastName: string
  email: string
  staffNumber: string
  departmentId: number | null
}): string | null {
  if (form.firstName.trim() === "") return FIRST_NAME_REQUIRED
  if (form.lastName.trim() === "") return LAST_NAME_REQUIRED
  if (!EMAIL_SHAPE.test(form.email.trim())) return WORK_EMAIL_REQUIRED
  if (form.staffNumber.trim() === "") return STAFF_NUMBER_REQUIRED
  if (form.departmentId === null) return DEPARTMENT_REQUIRED

  return null
}

/**
 * AUTHORED — the catch-all for a refusal with no drawn sentence.
 *
 * Lifted from the Faculties tab beside this one rather than written anew, and
 * owed a drawing for the same reason that one records: §6d draws the seven
 * field refusals and nothing for a 403, a 429, a 500 or a request that never
 * reached the server.
 */
export const DID_NOT_SAVE = "That change did not save."

/**
 * The slot's sentence for a refusal the API sent.
 *
 * WHERE §6d AND IP39 DISAGREE, AND WHY IP39 WINS. §6d draws "A lecturer with
 * this email exists." for a taken address; the shipped API answers IP39:1447's
 * "That address already has an account — invite a different address, or manage
 * the existing account from this list." Both are Design's. The API's is the
 * one rendered, for two reasons:
 *
 *  - It is TRUE of the check that actually runs. `LecturerInviteChecks` asks
 *    `users`, not `lecturers`: the address may belong to a student, a bursar
 *    or a revoked invitee. §6d's sentence describes the canvas's predicate,
 *    which is `st.lecturers.some(...)` over a mock, and painting it over the
 *    wider check would tell an operator something false about whose account it
 *    is.
 *  - §6d's narrower predicate is not available here at all — see
 *    `addLecturerRefusal` on the paged staff table.
 *
 * Raised with Design as a wording conflict. Nothing is composed here either
 * way: `inviteRefusals` is the registry modal's own reader, matching the
 * sentence the API is contracted to send and answering null for anything else.
 */
export function refusalFor(error: unknown): string {
  const refusals = inviteRefusals(error)

  return refusals.staffNumber ?? refusals.email ?? DID_NOT_SAVE
}

/** Re-exported so the test can name the two sentences the API owns. */
export { EMAIL_TAKEN, STAFF_NUMBER_TAKEN }

/* ------------------------------------------------------------------ *
 * The outcome
 * ------------------------------------------------------------------ */

/**
 * `:348` — the success toast, and the whole reason the route exists.
 *
 * "They can be a coordinator now" is §6d's ruling stated to the operator: the
 * account is dormant, and the coordinator check clears anyway.
 */
export function inviteSent(email: string): string {
  return `Invite sent to ${email}. They can be a coordinator now.`
}

/**
 * WHICH SENTENCE THE OUTCOME EARNS, AND IN WHICH TONE.
 *
 * Returned as data rather than decided in the markup, for the reason the fee
 * screen's own read-state function records: the choice is then assertable
 * without rendering anything, and a second surface that ever shows this
 * outcome cannot reach a different verdict about the same two facts.
 *
 * NEITHER BRANCH IS AN ERROR. The API sends `emailed` beside the account
 * deliberately — "a failed send is not a failed invite: the account and its
 * link exist either way, and an operator told 'failed' would invite the same
 * person twice" — so the failure is a WARNING about the email, over a success
 * about the account, and both say the coordinator is available because §6d's
 * ruling does not depend on the email arriving.
 */
export function inviteOutcome(
  email: string,
  emailed: boolean
): { tone: "success" | "warning"; text: string } {
  return emailed
    ? { tone: "success", text: inviteSent(email) }
    : { tone: "warning", text: inviteSentButEmailFailed(email) }
}

/**
 * AUTHORED — what the card says when the account exists and the email did not
 * go.
 *
 * The API answers `emailed: false` for exactly this, deliberately ("a failed
 * send is not a failed invite: the account and its link exist either way, and
 * an operator told 'failed' would invite the same person twice"). §6d draws
 * only the success toast, so this state has no drawn sentence and is OWED A
 * DRAWING.
 *
 * Composed from the registry modal's own drawn halves rather than written from
 * scratch: IP39:1465's title names the same outcome in the same order — the
 * account first, the failure second — and `mailFailedBody` already carries the
 * rest. The two surfaces then say the same thing about the same fact.
 */
export function inviteSentButEmailFailed(email: string): string {
  return `Invite created for ${email} — the invitation email could not be sent. They can be a coordinator now; resend the email from their row.`
}
