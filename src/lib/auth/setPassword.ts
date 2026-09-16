import type {
  SetPasswordAudience,
  SetPasswordCheck,
  SetPasswordPurpose,
  SetPasswordTokenState,
} from "@/lib/auth/backendAuth"
import {
  PENDING_LABELS,
  resetOutcome,
  type RecoveryLine,
} from "@/lib/auth/recovery"

/**
 * The pure pieces of the tenant-host /set-password page (bundle 58 Q5/Q6,
 * bundle 60 SET-PASSWORD, bundle 62 rulings): which state the page opens in,
 * what the check answer turns into, the drawn validation, where each button
 * goes and the copy the card shows.
 *
 * Every string below was extracted from the bundle 37/38 canvases or README by
 * script. The page never shows who the link belongs to — no name, no address,
 * no matric — only which card to paint and where "Go to sign in" leads.
 */

/**
 * What the page is showing: a check in flight, a check that could not be made
 * (bundle 62 ruling 6a), or the answer to it.
 *
 * `purpose` is why the link exists, which only the check can say: the page's
 * own address carries a token and nothing else, and the reset 200 does not
 * name it either. It picks words and nothing else — never a route, never
 * whether the form submits.
 */
export type SetPasswordView = {
  state: "CHECKING" | "CHECK_FAILED" | SetPasswordTokenState
  audience: SetPasswordAudience
  purpose: SetPasswordPurpose
}

export type BadTokenState = Exclude<SetPasswordTokenState, "VALID">

const STATES: readonly string[] = ["VALID", "EXPIRED", "USED", "INVALID"]

/**
 * A link with no token, or a blank one, is INVALID straight away and asks the
 * API nothing (Q6). Anything else waits for the check.
 */
export function initialState(
  token: string | null | undefined
): SetPasswordView {
  const blank = token === null || token === undefined || token.trim() === ""

  return {
    state: blank ? "INVALID" : "CHECKING",
    audience: null,
    purpose: null,
  }
}

/**
 * The check's answer, as the page shows it. An answer that is not one of the
 * four states is read as a check that did not come back.
 *
 * A purpose that is not exactly "INVITE" or "RESET" is dropped, and the card
 * that a dropped purpose paints is the reset one — the direction that matters,
 * because the reset card is what this page shipped before the API could say
 * "INVITE". An API that stops answering, a proxy that rewrites the body, a
 * deployment older than phase 4: all of them keep today's card rather than
 * greeting somebody who asked for a reset.
 */
export function fromCheck(result: SetPasswordCheck): SetPasswordView {
  const state: unknown = result?.state
  if (typeof state !== "string" || !STATES.includes(state)) {
    return fromCheckFailure()
  }

  const audience = result.audience
  const purpose = result.purpose
  return {
    state: result.state,
    audience: audience === "STAFF" || audience === "STUDENT" ? audience : null,
    purpose: purpose === "INVITE" || purpose === "RESET" ? purpose : null,
  }
}

/**
 * A check that never answered (network, 5xx, the limiter) says so and offers
 * Retry (bundle 62 ruling 6a). It no longer opens the form: nothing is known
 * about the link yet, so there is nothing to submit against. The audience is
 * unknown, so the staff card paints it, as for INVALID (ruling 4).
 */
export function fromCheckFailure(): SetPasswordView {
  return { state: "CHECK_FAILED", audience: null, purpose: null }
}

/**
 * Bundle 62 ruling 6a, the stall pattern (README38:1332-1334, wraps collapsed,
 * by script). Ruled as a line and a Retry; no title is ruled or drawn.
 */
export const CHECK_FAILED_COPY = {
  body: "We can't check this link right now — nothing is wrong with it. Try again in a moment.",
  retry: "Retry",
} as const

/** IP37:118-139 and SA38:130-148; the same words on both cards. */
export const SET_PASSWORD_COPY = {
  title: "Choose a new password",
  newLabel: "New password — at least 8 characters",
  againLabel: "Type it again",
  placeholder: "••••••••",
  done: "Your password is set. Every other session on this account has been signed out.",
  set: "Set password",
  goToSignIn: "Go to sign in",
  footer:
    "This page came from a link emailed to you — the link works once. Nothing about your account is shown until the password is set.",
} as const

/**
 * The words either side of the tenant's name, one space between each. With no
 * name the slot collapses with its own separator (the rule of bundle 62 ruling
 * 6e), so the line never carries a double space.
 */
function aroundName(before: string, institution: string, after: string) {
  return [before, institution.trim(), after].filter((s) => s !== "").join(" ")
}

/**
 * Staff sub-line: bundle 62 ruling 1 names the institution, never "QHub
 * staff" (README38:1318-1319, the wrap collapsed to one space, with the
 * tenant's name where the ruling names University of Lagos).
 */
export function staffSubLine(institution: string): string {
  return aroundName(
    "Choose a new password for your",
    institution,
    "staff account."
  )
}

/**
 * Student sub-line exactly as SA38:132 draws it, with the tenant's name. Its
 * second sentence is bundle 62 ruling 2's line; the page still never names
 * matric.
 */
export function studentSubLine(institution: string): string {
  return aroundName(
    "For your",
    institution,
    "student account. Sign in with the details on your admission letter."
  )
}

/**
 * The title over an INVITATION, extracted from IP39:116 by script. A person
 * spending an invitation has no account to come back to — the reset card's
 * "Choose a new password" would name a password they never had.
 */
export const INVITE_TITLE = "Welcome to the portal"

/**
 * The invitation sub-line exactly as IP39:117 draws it, with the tenant's name
 * where the canvas writes University of Lagos. It says "your {name} account",
 * not "staff account": the drawn sentence does not narrow it, and this page
 * still never says what the account is.
 */
export function inviteSubLine(institution: string): string {
  return aroundName(
    "Choose a password for your",
    institution,
    "account. You'll sign in with it from now on."
  )
}

/** The title and sub-line over the form. */
export type ValidCardCopy = { title: string; subLine: string }

/**
 * The words over the form, by card and by why the link exists.
 *
 * The invitation card is drawn on the STAFF side only (IP39:116-117). SA39
 * draws no invitation state at all — its set-password card carries the reset
 * words and nothing else — and every invitation the API issues today is for a
 * staff account, so a student card with purpose INVITE is unreachable as well
 * as undrawn. Rather than greet a student in the portal's words ("Welcome to
 * the portal") or write student words nobody drew, the student card keeps the
 * one thing SA39 does draw. The gap is recorded, not filled.
 *
 * Title and sub-line always come from the same branch, so the card never pairs
 * a welcome with a reset sub-line.
 */
export function validCardCopy(
  card: "staff" | "student",
  institution: string,
  purpose: SetPasswordPurpose
): ValidCardCopy {
  if (card === "staff" && purpose === "INVITE") {
    return { title: INVITE_TITLE, subLine: inviteSubLine(institution) }
  }

  return {
    title: SET_PASSWORD_COPY.title,
    subLine:
      card === "student"
        ? studentSubLine(institution)
        : staffSubLine(institution),
  }
}

/**
 * The set-password button: "Go to sign in" once the password is set
 * (IP37:2195), "Setting…" while the submit is pending (bundle 62 ruling 6b,
 * SA38:1455), otherwise "Set password".
 */
export function setButtonLabel(done: boolean, pending: boolean): string {
  if (done) return SET_PASSWORD_COPY.goToSignIn

  return pending ? PENDING_LABELS.SET : SET_PASSWORD_COPY.set
}

/** IP37:2197 and IP37:2198 (SA37:1436-1437), in the canvas's order. */
export const PASSWORD_ERRORS = {
  SHORT: "At least 8 characters — a couple more words is the easiest way.",
  MISMATCH: "The two entries don't match.",
} as const

/**
 * The length counts characters (code points), as the API's min:8 does with
 * mb_strlen. UTF-16 units would pass four emoji here that the API refuses.
 */
export function validateNewPassword(p1: string, p2: string): string | null {
  if ([...p1].length < 8) return PASSWORD_ERRORS.SHORT
  if (p1 !== p2) return PASSWORD_ERRORS.MISMATCH

  return null
}

/** Q5: students sign in on /learn, everyone else on /portal. */
export function signInPath(audience: SetPasswordAudience): string {
  return audience === "STUDENT" ? "/learn" : "/portal"
}

/** The forgot card of the same app; an unknown audience gets the staff one. */
export function freshLinkPath(audience: SetPasswordAudience): string {
  return audience === "STUDENT" ? "/learn?view=forgot" : "/portal?view=forgot"
}

/** A bad-token card: its words, and where its button goes. */
export type BadCard = {
  title: string
  body: string
  cta: string
  to: "SIGN_IN" | "FRESH_LINK"
  /**
   * Which drawing lays it out: the staff bad state (IP37:133-138), or the
   * student EXPIRED card (SA38:125-129), which spaces its button differently
   * and draws no footer.
   */
  layout: "STAFF_BAD" | "STUDENT_EXPIRED"
}

/** IP37:2185-2189. */
const BAD_COPY: Record<
  BadTokenState,
  { title: string; body: string; cta: string }
> = {
  EXPIRED: {
    title: "This link has expired",
    body: "Invitation links work for 7 days and reset links for 60 minutes — this one has lapsed. Nothing is wrong with your account. Ask your admin to resend the invitation, or request a fresh reset link below.",
    cta: "Request a fresh link",
  },
  USED: {
    title: "This link was already used",
    body: "A password has already been set with this link. If that was you, just sign in. If it wasn't, request a reset link now — resetting signs the other session out.",
    cta: "Go to sign in",
  },
  INVALID: {
    title: "This link isn't right",
    body: "The link is incomplete or was mistyped — links from email sometimes break across lines. Open the original email and use its button, or request a fresh link below.",
    cta: "Request a fresh link",
  },
}

/**
 * Bundle 62 ruling 5 (README38:1329-1331, wraps collapsed, by script): its
 * first sentence is the title and its second the body, straight quotes as
 * ruled. The README wins over SA38:127, which curls the quotes and adds
 * "Nothing is wrong with your account." The button is SA38:128's.
 */
const STUDENT_EXPIRED = {
  title: "This link has expired",
  body: "Ask your registry for a new one, or use 'Forgot your password' on the sign-in page.",
  cta: "Back to sign in",
} as const

/**
 * The bad-token card for the card being painted. A student's expired link
 * takes SA38's own card, whose button goes back to sign in (SA38:1466); every
 * other state takes the staff card's words (bundle 60 SET-PASSWORD), where
 * USED goes to sign in and the rest ask for a fresh link (IP37:2190).
 */
export function badCopy(
  state: BadTokenState,
  card: "staff" | "student"
): BadCard {
  if (state === "EXPIRED" && card === "student") {
    return { ...STUDENT_EXPIRED, to: "SIGN_IN", layout: "STUDENT_EXPIRED" }
  }

  return {
    ...BAD_COPY[state],
    to: state === "USED" ? "SIGN_IN" : "FRESH_LINK",
    layout: "STAFF_BAD",
  }
}

/**
 * Where an old /auth/reset-password link lands. Emails queued before the
 * move still carry that path.
 */
export function legacyResetTarget(
  token: string | string[] | undefined
): string {
  const value = Array.isArray(token) ? token[0] : token

  return value === undefined || value === ""
    ? "/set-password"
    : `/set-password?token=${encodeURIComponent(value)}`
}

/** How a "Set password" press settled: the 200's audience, or the refusal. */
export type SubmitSettled =
  | { ok: true; audience: SetPasswordAudience }
  | { ok: false; error: unknown }

/** What the page shows after a submit. */
export type SubmitStep = {
  view: SetPasswordView
  /** A Q7 line under the button, or null. */
  line: RecoveryLine | null
  /** Set once the password is: whose sign-in "Go to sign in" opens. */
  done: { audience: SetPasswordAudience } | null
}

/**
 * The page after a submit.
 *
 * On a 200 the account's own audience wins over the check's. A bad token takes
 * its own state, so a link that lapsed after load reads EXPIRED (Q6). The
 * limiter and anything else leave the form up with a Q7 line.
 *
 * The purpose survives all of it. The reset 200 does not name it and neither
 * does a refusal, so the check's answer is the only thing that ever knew, and
 * an invitation that lapses between load and submit is still an invitation —
 * the EXPIRED card it lands on is the one that says to ask an admin to resend
 * (IP39:2187), which is what that person has to do.
 */
export function afterSubmit(
  view: SetPasswordView,
  settled: SubmitSettled
): SubmitStep {
  if (settled.ok) {
    return {
      view,
      line: null,
      done: { audience: settled.audience ?? view.audience },
    }
  }

  const outcome = resetOutcome(settled.error)
  if (outcome === "FAILED" || outcome === "TOO_MANY") {
    return { view, line: outcome, done: null }
  }

  return {
    view: { state: outcome, audience: view.audience, purpose: view.purpose },
    line: null,
    done: null,
  }
}

/** The whole page: the view, the last submit's outcome, and a press pending. */
export type SetPasswordPage = SubmitStep & {
  /** A submit or a Retry in flight: its button is disabled (6b). */
  pending: boolean
}

export function initialPage(token: string | null | undefined): SetPasswordPage {
  return { view: initialState(token), line: null, done: null, pending: false }
}

export type SetPasswordEvent =
  | { type: "CHECKED"; result: SetPasswordCheck }
  | { type: "CHECK_FAILED" }
  /** "Set password" or "Retry" was pressed and its request went out. */
  | { type: "PRESSED" }
  | { type: "SUBMITTED"; settled: SubmitSettled }

/**
 * The page's state, one event at a time.
 *
 * A press holds its button and clears the last Q7 line, as the forgot cards'
 * send does (IP38:2214); the answer releases it. A Retry that fails again
 * stays on the can't-check card.
 */
export function setPasswordPage(
  page: SetPasswordPage,
  event: SetPasswordEvent
): SetPasswordPage {
  switch (event.type) {
    case "CHECKED":
      return { ...page, view: fromCheck(event.result), pending: false }
    case "CHECK_FAILED":
      return { ...page, view: fromCheckFailure(), pending: false }
    case "PRESSED":
      return { ...page, pending: true, line: null }
    case "SUBMITTED":
      return { ...afterSubmit(page.view, event.settled), pending: false }
  }
}
