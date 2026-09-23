import { errorStatus } from "@/lib/api-error"
import { STAFF_EMAIL_PLACEHOLDER_FALLBACK } from "@/lib/tenant/chrome"

/**
 * The invite-lecturer modal's copy and its pure pieces (IP39:1420-1483,
 * bundle 61 tranche 1 · Q10 · bundle 60 D12 FALLBACK).
 *
 * Every sentence here was extracted from the canvas by script and is pinned
 * code point for code point in the test beside this file. Nothing in the modal
 * composes copy of its own.
 *
 * TWO THINGS THE CANVAS HARD-CODES ARE SEED DATA. The domain in the label, the
 * refusal and the placeholder is `unilag.edu.ng` on the canvas; bundle 60's
 * D12 FALLBACK rules that the lift reads `tenants.staff_email_domain` and that
 * with NO rule set the modal states that any address is accepted. The API
 * enforces exactly the same fallback (StaffEmailRule::isOffDomain returns
 * false with no rule), so the modal and the boundary cannot disagree.
 */

/** IP39:1424. */
export const INVITE_TITLE = "Invite a lecturer"

/** IP39:1425. */
export const INVITE_SUBTITLE =
  "They set their own password from the invitation link — you never see or send one."

/** IP39:1426, 1430, 1434, 1449 — the four field labels the modal draws. */
export const FULL_NAME_LABEL = "Full name"
export const STAFF_NUMBER_LABEL = "Staff number"
export const DESIGNATION_LABEL = "Designation"
export const DEPARTMENT_LABEL = "Department"

/** IP39:1427, 1431, 1435, 1451 — their placeholders. */
export const FULL_NAME_PLACEHOLDER = "Dr. Amina Bello"
export const STAFF_NUMBER_PLACEHOLDER = "UL/AC/1187"
export const DESIGNATION_PLACEHOLDER = "Senior Lecturer"
export const DEPARTMENT_SEARCH_PLACEHOLDER = "Search departments…"

/**
 * The two halves of the name — bundle 67 ruling 42 (README45:1561): "name
 * splits into First/Last, both editable". This closes D-27/Q10.
 *
 * COPY: the ruling names the halves but no labels, and b45 draws no field of
 * its own for them, so these two labels REUSE this surface's already-shipped
 * field-label pattern — the sentence-case noun phrase that "Full name",
 * "Staff number" and "Designation" are written in — rather than inventing a
 * new form of words. The placeholders are the two halves of the drawn one
 * (IP39:1427, "Dr. Amina Bello") under the very split below: the title stays
 * with the given name.
 */
export const FIRST_NAME_LABEL = "First name"
export const LAST_NAME_LABEL = "Last name"
export const FIRST_NAME_PLACEHOLDER = "Dr. Amina"
export const LAST_NAME_PLACEHOLDER = "Bello"

/** IP39:1459, 1460, 1468, 1469, 1480 — every control in the modal. */
export const CANCEL = "Cancel"
export const SEND_INVITATION = "Send invitation"
export const CLOSE = "Close"
export const RESEND_NOW = "Resend now"
export const DONE = "Done"

/**
 * IP39:1439 — the taken staff number.
 *
 * One sentence covers a clash on either table (bundle 60 INVITE: the API's
 * wording wins). The common clash is with another LECTURER, and this sentence
 * names a staff profile; that is the backend's deliberate choice, recorded as
 * a design gap rather than reworded here.
 */
export const STAFF_NUMBER_TAKEN =
  "The staff number is already assigned to a staff profile."

/** IP39:1447 — the address that already belongs to somebody. */
export const EMAIL_TAKEN =
  "That address already has an account — invite a different address, or manage the existing account from this list."

/** IP39:1441, before its `{{ lcInvDomain }}` is filled. */
const EMAIL_LABEL_PREFIX = "Work email"

/** IP39:1444, before its `{{ lcInvDomain }}` is filled, split at the binding. */
const OFF_DOMAIN_PREFIX = "That address is not on "
const OFF_DOMAIN_SUFFIX = " — personal addresses cannot hold a staff account."

/**
 * Bundle 60 D12 FALLBACK (README39:1186-1189), wrapped lines collapsed to one
 * space by script: what the modal states when the institution has set no
 * domain rule.
 */
export const NO_DOMAIN_RULE =
  "any address is accepted until a domain rule is set — set one in the console."

/** IP39:2968 — the done card's title. */
export const DONE_TITLE = "Invitation sent"

/** IP39:1465 — the title of the drawn "the mail did not go" variant. */
export const MAIL_FAILED_TITLE = "Account created — the email failed"

/** IP39:1479, after `{{ lcInvDoneMsg }}` (IP39:2969, "Sent to {email}."). */
const DONE_BODY_TAIL =
  " They appear as INVITED until they set a password; the invitation expires in 7 days."

/** IP39:1466, after its binding. */
const MAIL_FAILED_BODY_TAIL =
  " holds an INVITED account, but the invitation email could not be sent. Nothing is lost — resend from their row, or they can use “Set your password” on the sign-in page themselves."

/** IP39:2966 and IP39:2941 — the three bell lines, around the address. */
const NOTICE_SENT = ["Invitation sent to ", " — expires in 7 days"] as const
const NOTICE_FAILED = [
  "Account created for ",
  " — the invitation email FAILED to send; resend from their row",
] as const
const NOTICE_RESENT = ["Invitation resent to ", " — expires in 7 days"] as const

/** The institution's rule as the API stores it: trimmed and lowercased, blank as null. */
export function domainRule(domain: string | null | undefined): string | null {
  const rule = (domain ?? "").trim().toLowerCase()

  return rule === "" ? null : rule
}

/**
 * The work-email label (IP39:1441).
 *
 * With no rule there is no domain to name, so the clause the binding fills
 * cannot be drawn and the label is its own first half. What the modal says
 * instead is the ruled sentence below.
 */
export function workEmailLabel(domain: string | null | undefined): string {
  const rule = domainRule(domain)

  return rule === null
    ? EMAIL_LABEL_PREFIX
    : `${EMAIL_LABEL_PREFIX} — must be on ${rule}`
}

/**
 * The D12 fallback sentence, or null when a rule is set and the label already
 * names it. Drawn in the label's own slot: the ruling says the modal states
 * it, and the canvas draws no node for it (design gap — placement and tone).
 */
export function workEmailNote(
  domain: string | null | undefined
): string | null {
  return domainRule(domain) === null ? NO_DOMAIN_RULE : null
}

/**
 * The email placeholder (IP39:1442). The canvas's `a.bello@unilag.edu.ng` is
 * an address on the seed school; the local part is drawn, the domain is the
 * institution's rule. With no rule the ruled placeholder fallback stands in —
 * there is no domain to write, and `a.bello@` alone is not an address.
 */
export function emailPlaceholder(domain: string | null | undefined): string {
  const rule = domainRule(domain)

  return rule === null ? STAFF_EMAIL_PLACEHOLDER_FALLBACK : `a.bello@${rule}`
}

/** IP39:1444 with the rule filled in. */
export function offDomainRefusal(rule: string): string {
  return `${OFF_DOMAIN_PREFIX}${rule}${OFF_DOMAIN_SUFFIX}`
}

/**
 * The typed-as-you-go domain check the canvas runs (IP39:2947): complain only
 * once there is a domain to complain about, so "a.bello@" is not flagged while
 * somebody is still typing it.
 *
 * Returns null when the institution has set no rule — the API accepts any
 * address then (D12 FALLBACK), and a check that ran anyway would refuse every
 * address at a school that has not configured one.
 */
export function offDomainWhileTyping(
  email: string,
  domain: string | null | undefined
): string | null {
  const rule = domainRule(domain)
  if (rule === null) return null

  const at = email.lastIndexOf("@")
  if (at <= 0) return null

  const typed = email.slice(at + 1).toLowerCase()
  if (typed === "" || typed === rule) return null

  return offDomainRefusal(rule)
}

/**
 * The typed name split into its two halves, by exactly the rule the API
 * splits it by: UserModuleService::splitName — whitespace collapsed, and THE
 * LAST SPACE WINS.
 *
 * "Dr. Amina Bello" is first "Dr. Amina", last "Bello": a title belongs with
 * the given name, and a person with two given names keeps both. A name with
 * no space at all is a LAST name — a mononym is somebody's whole name, not
 * their first — so "Ada" fills the last half and leaves the first one empty.
 *
 * The modal runs the backend's own rule so that the halves it shows are the
 * ones that would have been stored. It is a prefill, not a second opinion.
 */
export function splitTypedName(fullName: string): {
  firstName: string
  lastName: string
} {
  const full = fullName.replace(/\s+/gu, " ").trim()
  const at = full.lastIndexOf(" ")

  return at === -1
    ? { firstName: "", lastName: full }
    : { firstName: full.slice(0, at), lastName: full.slice(at + 1) }
}

/** What the modal collects (IP39:1426-1455, and ruling 42's two halves). */
export type InviteForm = {
  fullName: string
  /**
   * The First/Last halves (ruling 42 — both editable): null while the half is
   * still the split of `fullName`, a string once the admin has edited it.
   */
  firstName: string | null
  lastName: string | null
  staffNumber: string
  designation: string
  email: string
  departmentId: number | null
}

export const EMPTY_INVITE_FORM: InviteForm = {
  fullName: "",
  firstName: null,
  lastName: null,
  staffNumber: "",
  designation: "",
  email: "",
  departmentId: null,
}

/**
 * What the two half-inputs show: the half as it was hand-edited, or — while
 * it is still null — the split of the name typed above them. Editing one half
 * stops that half tracking the typed name; the other half keeps tracking.
 */
export function nameHalves(form: InviteForm): {
  firstName: string
  lastName: string
} {
  const split = splitTypedName(form.fullName)

  return {
    firstName: form.firstName ?? split.firstName,
    lastName: form.lastName ?? split.lastName,
  }
}

/**
 * The longest value the API accepts for each typed field
 * (InviteLecturerRequest::rules: fullName max:200, email max:200, staffNumber
 * max:30, designation max:100, firstName max:100, lastName max:100).
 *
 * Held on the client too, because a refusal of any of them has no drawn
 * sentence: the modal would otherwise send something it can only answer with
 * silence. The inputs carry them as `maxLength`, and `inviteReady` refuses a
 * value past them, so none of those 422s can be reached from the modal.
 *
 * The two halves are measured as they are SENT, prefill included: a single
 * token longer than a hundred characters is a last name the API refuses, and
 * `maxLength` on the half-input cannot catch one the split put there.
 */
export const INVITE_MAX_LENGTH = {
  fullName: 200,
  email: 200,
  staffNumber: 30,
  designation: 100,
  firstName: 100,
  lastName: 100,
} as const

/**
 * Whether "Send invitation" is live (IP39:2958): every field filled, and the
 * address on the institution's rule. With no rule the address only has to look
 * like one — the canvas's own check, an "@" with something before it. No field
 * may be longer than the API accepts (INVITE_MAX_LENGTH).
 */
export function inviteReady(
  form: InviteForm,
  domain: string | null | undefined
): boolean {
  if (form.fullName.trim() === "") return false
  if (form.staffNumber.trim() === "") return false
  if (form.designation.trim() === "") return false
  if (form.departmentId === null) return false

  const typed: Record<keyof typeof INVITE_MAX_LENGTH, string> = {
    fullName: form.fullName,
    email: form.email,
    staffNumber: form.staffNumber,
    designation: form.designation,
    ...nameHalves(form),
  }

  for (const field of Object.keys(INVITE_MAX_LENGTH) as Array<
    keyof typeof INVITE_MAX_LENGTH
  >) {
    if (typed[field].trim().length > INVITE_MAX_LENGTH[field]) return false
  }

  const email = form.email.trim()
  if (email.indexOf("@") <= 0) return false

  const rule = domainRule(domain)

  return rule === null || email.toLowerCase().endsWith(`@${rule}`)
}

/**
 * The body of POST /users/lecturers/invitations.
 *
 * Both halves go up with the typed name (ruling 42). The API takes each one as
 * an override of its own half of its own split — UserModuleService::splitName,
 * "an explicit firstName/lastName overrides its half" — so an edited half is
 * what gets stored, and an untouched one hands back the split unchanged. A
 * half left blank is not an override: the API falls back to its own split of
 * `fullName` for it.
 */
export function invitePayload(form: InviteForm): {
  fullName: string
  firstName: string
  lastName: string
  email: string
  staffNumber: string
  designation: string
  departmentId: number
} {
  const halves = nameHalves(form)

  return {
    fullName: form.fullName.trim(),
    firstName: halves.firstName.trim(),
    lastName: halves.lastName.trim(),
    email: form.email.trim(),
    staffNumber: form.staffNumber.trim(),
    designation: form.designation.trim(),
    // Only reachable behind inviteReady, which refuses a null department.
    departmentId: form.departmentId ?? 0,
  }
}

/**
 * The department chips (IP39:2949-2955): the search box appears once the real
 * list is longer than eight, and at most eight chips are ever shown — the
 * search is how the ninth is reached, not a filter over a full wall of them.
 */
export function departmentPicker(
  all: readonly { id: number; name: string }[],
  query: string
): { searchable: boolean; shown: { id: number; name: string }[] } {
  const q = query.trim().toLowerCase()

  return {
    searchable: all.length > 8,
    shown: all
      .filter((d) => q === "" || d.name.toLowerCase().includes(q))
      .slice(0, 8),
  }
}

/** Where a refusal from the API lands in the modal. */
export type InviteRefusals = {
  staffNumber: string | null
  email: string | null
}

const NO_REFUSALS: InviteRefusals = { staffNumber: null, email: null }

type ValidationBody = {
  data?: { errors?: Record<string, unknown> }
}

/** The first sentence Laravel sent for one field, or null. */
function fieldError(error: unknown, field: string): string | null {
  const errors = (error as ValidationBody | null)?.data?.errors
  const messages = errors?.[field]

  if (!Array.isArray(messages)) return null

  const first = messages[0]

  return typeof first === "string" && first !== "" ? first : null
}

/**
 * The API's refusals, as the drawn sentences — and ONLY the drawn sentences.
 *
 * The three drawn refusals arrive as ordinary Laravel validation errors —
 * `{ message, errors: { <field>: [<sentence>] } }`, 422 — because each one is
 * drawn under its own field and that is the envelope a field-level line reads.
 * There is no typed code to map by, so each is recognised by the sentence the
 * API is contracted to send (InviteLecturerRequest::STAFF_NUMBER_TAKEN,
 * ::EMAIL_TAKEN, StaffEmailRule::OFF_DOMAIN) and the modal then paints its own
 * lifted copy of it.
 *
 * Anything else a field failed — an address the API's `email` rule refuses, a
 * department that has since been deleted, a name or designation refusal — has
 * no drawn sentence, and the API's own words are never painted into a drawn
 * slot. Those come back null, as do a 403 (Q10's not-permitted case, ruled
 * but drawn nowhere in IP39), a 429 and a 500 (design gaps). The length
 * refusals cannot be reached: the modal holds the API's limits itself
 * (INVITE_MAX_LENGTH).
 */
export function inviteRefusals(error: unknown): InviteRefusals {
  if (errorStatus(error) !== 422) return NO_REFUSALS

  const staff = fieldError(error, "staffNumber")
  const email = fieldError(error, "email")

  return {
    staffNumber: staff === STAFF_NUMBER_TAKEN ? STAFF_NUMBER_TAKEN : null,
    email: email === null ? null : drawnEmailRefusal(email),
  }
}

/** The drawn copy for an email refusal the API is contracted to send, or null. */
function drawnEmailRefusal(sent: string): string | null {
  if (sent === EMAIL_TAKEN) return EMAIL_TAKEN

  if (sent.startsWith(OFF_DOMAIN_PREFIX) && sent.endsWith(OFF_DOMAIN_SUFFIX)) {
    // Re-composed from the lifted halves around the rule the API named, so
    // the line the modal paints is the canvas's, not the wire's.
    return offDomainRefusal(
      sent.slice(
        OFF_DOMAIN_PREFIX.length,
        sent.length - OFF_DOMAIN_SUFFIX.length
      )
    )
  }

  return null
}

/** IP39:1479 with IP39:2969's "Sent to {email}." in front of it. */
export function doneBody(email: string): string {
  return `Sent to ${email}.${DONE_BODY_TAIL}`
}

/**
 * IP39:1466.
 *
 * The canvas binds `{{ lcInvDoneMsg }}` in front of "holds an INVITED
 * account", and on the failed branch that binding is a whole sentence of its
 * own (IP39:2969) which cannot be the subject of this one. The address is the
 * only subject the drawn sentence parses with, so the address is what goes
 * there. Both readings are recorded as a design gap.
 */
export function mailFailedBody(email: string): string {
  return `${email}${MAIL_FAILED_BODY_TAIL}`
}

/** The bell line after an invite (IP39:2966) — which one depends on the mail. */
export function inviteNotice(email: string, invitationSent: boolean): string {
  const [head, tail] = invitationSent ? NOTICE_SENT : NOTICE_FAILED

  return `${head}${email}${tail}`
}

/** The bell line after "Resend now" (IP39:2941). */
export function resentNotice(email: string): string {
  return `${NOTICE_RESENT[0]}${email}${NOTICE_RESENT[1]}`
}

/**
 * What "Resend now" on the mail-failed card does once the API has answered.
 *
 * The canvas (IP39:2940-2941) clears `lcInvFailed` and bells IP39:2941's line,
 * which leaves `lcInvPhase` at "done" — so the drawn "Invitation sent" card
 * comes up (IP39:2938). It does not close the modal.
 *
 * The canvas can assume the resend went; the API says whether it did. When
 * `invitationSent` is false the school's mail is still down, so the card that
 * says the email failed stays up and no bell line claims otherwise. Nothing is
 * drawn to mark that second failure as new (design gap).
 */
export function resendNowOutcome(
  email: string,
  invitationSent: boolean
): { invitationSent: boolean; notice: string | null } {
  return {
    invitationSent,
    notice: invitationSent ? resentNotice(email) : null,
  }
}
