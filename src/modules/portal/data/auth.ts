import { errorCode, errorStatus } from "@/lib/api-error"
import { isLoginThrottled } from "@/lib/auth/backendAuth"
import { RECOVERY_LINES } from "@/lib/auth/recovery"
import { SCHOOL_NOT_FOUND } from "@/lib/tenant/chrome"

/**
 * Pure pieces of the portal's signed-out screens: the sign-in refusal and the
 * forgot-password card's address check.
 */

/**
 * Deliberately the same line for a wrong password and an address with no
 * account behind it — the existing portal refusal, unchanged.
 */
export const SIGN_IN_MISMATCH =
  "Those details do not match. Check and try again."

/** The inactive-account refusal, extracted from IP37:2222 by script. */
export const SIGN_IN_INACTIVE =
  "This account has been deactivated. If that's unexpected, contact your institution admin."

/**
 * An invited account that has not set a password yet, extracted from IP39:2226
 * by script — the sentence the canvas's lgDemoNotSetup chip pushes into lgErr
 * (IP39:81-82), which is the slot every other refusal on this card uses.
 */
export const SIGN_IN_NOT_SET_UP =
  "This account hasn't been set up yet — set your password using the link in your invitation. Nothing is wrong with the password you typed."

/**
 * An invitation past its seven days, extracted from IP39:2227 by script
 * (lgDemoExpired → the same lgErr slot). A REVOKED invitation answers this
 * same code and therefore this same line, by bundle 60's REVOKED ruling: the
 * person is told to ask for a new invitation, not that an administrator took
 * theirs away.
 */
export const SIGN_IN_INVITATION_EXPIRED =
  "Your invitation has expired — ask your admin to resend it. Invitations work for 7 days."

/**
 * The throttled sign-in (bundle 62 ruling 9): the recovery cards' too-many
 * line, the same sentence (README38:1346-1347 = IP38:175).
 */
export const SIGN_IN_TOO_MANY = RECOVERY_LINES.TOO_MANY

/**
 * The line a failed sign-in shows.
 *
 * The limiter's 429 says so, and that the account is not locked (ruling 9). A
 * 404 is the API finding no school on this host (ruling 6c) — the login route
 * itself always exists. The API answers an inactive account only after the
 * password is right, so naming it discloses nothing the password did not
 * already prove. Everything else — wrong password, unknown address, no
 * response — stays generic.
 *
 * The two invitation refusals (bundle 58 Q8) are named rather than generic,
 * and the API answers them for ANY password: somebody who has been invited
 * and has not set a password has none to type, so the generic mismatch line
 * would tell them to check a password that does not exist. Q8 accepts the
 * existence disclosure that follows, deliberately and only on a school's own
 * host. The API narrows it to a null password hash WITH an invitation row, so
 * an account that never had an invitation keeps the generic 401.
 *
 * Mapped by CODE. The API sends the same sentence on the wire, but this card
 * shows its own copy of it, lifted from the canvas — the wire message is
 * never rendered.
 */
export function portalSignInRefusal(error: unknown): string {
  if (isLoginThrottled(error)) return SIGN_IN_TOO_MANY

  const code = errorCode(error)
  if (code === "ACCOUNT_NOT_SET_UP") return SIGN_IN_NOT_SET_UP
  if (code === "INVITATION_EXPIRED") return SIGN_IN_INVITATION_EXPIRED
  if (code === "ACCOUNT_INACTIVE") return SIGN_IN_INACTIVE
  if (errorStatus(error) === 404) return SCHOOL_NOT_FOUND

  return SIGN_IN_MISMATCH
}

/** The forgot card's error line, extracted from IP37:164 by script. */
export const FORGOT_INVALID_EMAIL = "That doesn't look like an email address."

/**
 * The drawn card's check (IP37:2212): an "@" with something before it. The
 * API validates the address properly; this only catches the obvious slip
 * without a round trip.
 */
export function looksLikeEmail(email: string): boolean {
  return email.indexOf("@") > 0
}

/**
 * Signed out: which card is up and what each card opens with. In-page state,
 * as the canvas's authView is — not a route.
 */
export type SignedOutCards = {
  view: "login" | "fpw"
  /** What the forgot card opens with. */
  fpwEmail: string
  /** What the sign-in card gets back on returning from the forgot card. */
  signInEmail: string
}

export type SignedOutAction =
  /** The sign-in card's forgot link, with what was typed (IP37:2219). */
  | { type: "forgot"; email: string }
  /** `/portal?view=forgot`: the forgot card with an empty address. */
  | { type: "openForgot" }
  /** The forgot card's back link: its address goes with it (IP37:2218). */
  | { type: "back" }
  /** Sign-out lands on an empty sign-in card. */
  | { type: "signOut" }

export const SIGNED_OUT: SignedOutCards = {
  view: "login",
  fpwEmail: "",
  signInEmail: "",
}

export function signedOutCards(
  state: SignedOutCards,
  action: SignedOutAction
): SignedOutCards {
  switch (action.type) {
    case "forgot":
      return { view: "fpw", fpwEmail: action.email, signInEmail: action.email }
    case "openForgot":
      return { ...state, view: "fpw", fpwEmail: "" }
    case "back":
      return { ...state, view: "login", fpwEmail: "" }
    case "signOut":
      // Nothing typed before a forgot trip survives into the next person's
      // sign-in card on a shared machine.
      return SIGNED_OUT
  }
}
