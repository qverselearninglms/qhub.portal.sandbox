import { errorCode, errorStatus } from "@/lib/api-error"
import { isLoginThrottled } from "@/lib/auth/backendAuth"
import { RECOVERY_LINES } from "@/lib/auth/recovery"
import { SCHOOL_NOT_FOUND } from "@/lib/tenant/chrome"

/**
 * Pure pieces of the student app's signed-out screens: the sign-in card's
 * footer and refusals, the forgot-password card's copy, and that card's
 * address check.
 *
 * Every drawn string here is extracted from the Student App canvas (SA37,
 * SA38) by script — never retyped — and pinned code point for code point in
 * auth.test.ts; the generic mismatch refusal is the page's existing line. The
 * Q7 request-failed and too-many-tries lines are not here: the recovery cards
 * and the sign-in share them from src/lib/auth/recovery.ts.
 */

/**
 * The sign-in card's footer, SA37:72 (D1): the forgot link, then the sentence
 * that says where a student's account came from.
 */
export const STUDENT_SIGN_IN_FOOTER = {
  link: "Forgot your password?",
  after:
    " A reset link goes to the email you registered with. Your account was created when you registered and your admission was accepted.",
} as const

/** The forgot-password card, SA37:91-106. */
export const STUDENT_FORGOT_COPY = {
  title: "Reset your password",
  sub: "Enter the email you registered with and we'll send a single-use reset link. It expires in 60 minutes.",
  label: "Your email",
  placeholder: "a.okafor@gmail.com",
  invalidEmail: "That doesn't look like an email address.",
  send: "Send reset link",
  registry:
    "Can't get into that email either? Your registry can update the address on your record — ask at the student affairs office.",
  sentTitle: "Check your email",
  sentBody:
    "If that address belongs to a student account here, a reset link is on its way. It works once and expires in 60 minutes. Asking again within a minute sends nothing new.",
  back: "Back to sign in",
  sameness:
    "The same message shows whether or not the address exists — that is deliberate.",
} as const

/**
 * Deliberately the same line for a wrong password and a matric number with no
 * account behind it — the existing student refusal, unchanged (not drawn).
 */
export const STUDENT_SIGN_IN_MISMATCH =
  "Those details do not match. Check and try again."

/**
 * The deactivated student (bundle 62 ruling 8), extracted from SA38:1474 by
 * script; README38:1343-1345 rules the same sentence.
 */
export const STUDENT_SIGN_IN_INACTIVE =
  "Your account is not active. Your registry can restore it — nothing is wrong with your password."

/**
 * The throttled sign-in (bundle 62 ruling 9, SA38:1475): the recovery cards'
 * too-many line, the same sentence.
 */
export const STUDENT_SIGN_IN_TOO_MANY = RECOVERY_LINES.TOO_MANY

/**
 * The line a failed student sign-in shows.
 *
 * The limiter's 429 says so, and that the account is not locked. A 404 is the
 * API finding no school on this host (ruling 6c). The API answers an inactive
 * account only after the password is right, so naming it discloses nothing
 * the password did not already prove. Everything else — wrong password,
 * unknown matric number, no response — stays generic.
 *
 * ACCOUNT_NOT_SET_UP and INVITATION_EXPIRED are deliberately NOT named here,
 * unlike on the portal card. /auth/login is one endpoint for both cards, so
 * the codes can physically arrive; nothing invitable reaches a student today
 * (an invitation is issued for a lecturer, and the sign-in refusal needs an
 * invitation row), and the Student App canvas draws neither sentence — SA39
 * contains no invitation copy at all, while it does draw the student's own
 * wording for every refusal it means this card to show (the deactivated line
 * at SA38:1474 says "Your registry can restore it", not the portal's
 * sentence). The two drawn sentences are staff-shaped — "the link in your
 * invitation", "ask your admin to resend it" — so showing them here would be
 * shipping portal copy on the student card, and writing student copy for them
 * would be inventing it. They stay generic until the canvas draws them.
 */
export function studentSignInRefusal(error: unknown): string {
  if (isLoginThrottled(error)) return STUDENT_SIGN_IN_TOO_MANY
  if (errorCode(error) === "ACCOUNT_INACTIVE") return STUDENT_SIGN_IN_INACTIVE
  if (errorStatus(error) === 404) return SCHOOL_NOT_FOUND

  return STUDENT_SIGN_IN_MISMATCH
}

/**
 * The drawn card's check (SA37:1426): an "@" with something before it. The
 * API validates the address properly; this only catches the obvious slip
 * without a round trip.
 */
export function studentEmailLooksValid(email: string): boolean {
  return email.indexOf("@") > 0
}
