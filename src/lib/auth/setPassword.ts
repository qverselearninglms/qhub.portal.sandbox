import type {
  SetPasswordAudience,
  SetPasswordCheck,
  SetPasswordTokenState,
} from "@/lib/auth/backendAuth"
import { resetOutcome } from "@/lib/auth/recovery"

/**
 * The pure pieces of the tenant-host /set-password page (bundle 58 Q5/Q6,
 * bundle 60 SET-PASSWORD): which state the page opens in, what the check
 * answer turns into, the drawn validation, where each button goes and the
 * copy the card shows.
 *
 * Every string below was extracted from the bundle 37 canvases or README by
 * script. The page never shows who the link belongs to — no name, no address,
 * no matric — only which card to paint and where "Go to sign in" leads.
 */

/** What the page is showing: a check in flight, or the answer to it. */
export type SetPasswordView = {
  state: "CHECKING" | SetPasswordTokenState
  audience: SetPasswordAudience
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

  return { state: blank ? "INVALID" : "CHECKING", audience: null }
}

/**
 * The check's answer, as the page shows it. An answer that is not one of the
 * four states is read as a check that did not come back.
 */
export function fromCheck(result: SetPasswordCheck): SetPasswordView {
  const state: unknown = result?.state
  if (typeof state !== "string" || !STATES.includes(state)) {
    return fromCheckFailure()
  }

  const audience = result.audience
  return {
    state: result.state,
    audience: audience === "STAFF" || audience === "STUDENT" ? audience : null,
  }
}

/**
 * A check that never answered (network, 5xx, the limiter) opens the staff
 * form, and the submit decides: a bad token then shows its own state.
 */
export function fromCheckFailure(): SetPasswordView {
  return { state: "VALID", audience: null }
}

/** IP37:118-139 and SA37:119-135; the same words on both cards. */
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
 * Staff sub-line, word for word from the bundle 60 SET-PASSWORD ruling
 * (README37:1180-1181, the wrap collapsed to one space). It names no
 * institution.
 */
export function staffSubLine(): string {
  return "Choose a new password for your QHub staff account."
}

/** Student sub-line: SA37:120's first sentence only; the page never mentions matric. */
export function studentSubLine(institution: string): string {
  return "For your " + institution + " student account."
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

export function badCopy(state: BadTokenState): {
  title: string
  body: string
  cta: string
} {
  return BAD_COPY[state]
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
  line: "FAILED" | "TOO_MANY" | null
  /** Set once the password is: whose sign-in "Go to sign in" opens. */
  done: { audience: SetPasswordAudience } | null
}

/**
 * The page after a submit.
 *
 * On a 200 the account's own audience wins over the load-time check's, which
 * is null when the check never answered. A bad token takes its own state, so a
 * link that lapsed after load reads EXPIRED (Q6). The limiter and anything
 * else leave the form up with a Q7 line.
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
    view: { state: outcome, audience: view.audience },
    line: null,
    done: null,
  }
}
