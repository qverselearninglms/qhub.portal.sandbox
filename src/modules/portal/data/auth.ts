import { errorCode } from "@/lib/api-error"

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
 * The line a failed sign-in shows.
 *
 * The API answers an inactive account only after the password is right, so
 * naming it discloses nothing the password did not already prove. Everything
 * else — wrong password, unknown address, no response — stays generic.
 */
export function portalSignInRefusal(error: unknown): string {
  return errorCode(error) === "ACCOUNT_INACTIVE"
    ? SIGN_IN_INACTIVE
    : SIGN_IN_MISMATCH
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
