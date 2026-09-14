/**
 * Pure pieces of the student app's signed-out screens: the sign-in card's
 * footer, the forgot-password card's copy, and that card's address check.
 *
 * Every string here is extracted from the bundle 37 Student App canvas (SA37)
 * by script — never retyped — and pinned code point for code point in
 * auth.test.ts. The Q7 request-failed and too-many-tries lines are not here:
 * all three recovery cards share them from src/lib/auth/recovery.ts.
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
 * The drawn card's check (SA37:1426): an "@" with something before it. The
 * API validates the address properly; this only catches the obvious slip
 * without a round trip.
 */
export function studentEmailLooksValid(email: string): boolean {
  return email.indexOf("@") > 0
}
