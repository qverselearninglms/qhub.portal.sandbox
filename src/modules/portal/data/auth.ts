import { errorCode, errorStatus } from "@/lib/api-error"
import {
  isLoginThrottled,
  requestInvitationRenewal,
} from "@/lib/auth/backendAuth"
import {
  FORGOT_CARD_OPEN,
  RECOVERY_LINES,
  type ForgotCard,
} from "@/lib/auth/recovery"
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
 * An invitation past its seven days, extracted from IP40:2231 by script
 * (lgDemoExpired → the same lgErr slot). Bundle 64: expired is no longer the
 * not-set-up refusal reworded — it has its own sentence and the inline action
 * below it, so the two states can no longer render identically.
 *
 * A REVOKED invitation answers this same code and therefore this same line,
 * by bundle 60's REVOKED ruling — and the action with it. Pressing it for a
 * revoked invitee renews nothing (the API answers the same and sends nothing),
 * which is the ruling's point: the person is not told an administrator took
 * their invitation away.
 */
export const SIGN_IN_INVITATION_EXPIRED =
  "Your invitation has expired before you set a password — the link in it no longer works."

/**
 * The expired refusal's inline action (bundle 64), extracted from IP40:85-86
 * by script: the control's label, and the sub-line drawn under it.
 */
export const FRESH_INVITATION = {
  action: "Ask for a fresh invitation",
  sub: "Your admin is notified — the new link works for 7 days.",
} as const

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

/**
 * What the sign-in card's error slot shows, and whether the fresh-invitation
 * action shows under it.
 *
 * `renewFor` is the address the action renews for, or null for no action. It
 * is the address the refusal was FOR, not whatever is in the field when the
 * action is pressed: editing the address keeps the refusal on screen (the
 * card has always kept its line while the field is edited, IP40:2243), and an
 * action that followed the field would ask for somebody else's invitation.
 */
export type SignInRefusal = { line: string; renewFor: string | null }

/**
 * A failed sign-in as the card shows it (bundle 64): the refusal line, and the
 * action when — and only when — the refusal is the expired invitation.
 *
 * Decided off the same mapping as the line, so the action can never show
 * under any other sentence: not under the limiter (which wins over any code),
 * not under not-set-up, not under the mismatch line.
 */
export function portalSignInOutcome(
  error: unknown,
  email: string
): SignInRefusal {
  const line = portalSignInRefusal(error)

  return {
    line,
    renewFor: line === SIGN_IN_INVITATION_EXPIRED ? email : null,
  }
}

/** A line the card shows with no action under it — its own checks. */
export function plainRefusal(line: string): SignInRefusal {
  return { line, renewFor: null }
}

/** Nothing in the error slot, and no action: Not you?, or a new attempt. */
export const NO_REFUSAL: SignInRefusal = { line: "", renewFor: null }

/**
 * A renewal the API did not take (bundle 64 draws neither).
 *
 * The limiter — its 429, or its code — is the sign-in card's own too-many
 * line (bundle 62 ruling 9), and the action goes with the expired sentence it
 * replaced: asking again inside the ten minutes is what the line says not to
 * do. Anything else — no response, a 5xx, a 422 on an address the sign-in
 * already took — is the recovery cards' failed line, IP40:176, and the action
 * stays so "Try again" has something to press.
 */
export function renewalRefusal(error: unknown, email: string): SignInRefusal {
  if (isLoginThrottled(error)) return plainRefusal(SIGN_IN_TOO_MANY)

  return { line: RECOVERY_LINES.FAILED, renewFor: email }
}

/**
 * Whether a renewal's answer still applies to the card: it does while the card
 * offers the action for the same address the press asked for.
 *
 * Compared by address, not by which refusal object is up. A new attempt that
 * comes back with the expired refusal again puts a new object on the card for
 * the same person, and a press on it while the first request is out is ignored
 * — so that first answer is the only one coming, and dropping it would leave a
 * press that did nothing, on a card that never moves. Not you?, a new attempt
 * still out, any other refusal or another address takes the action away, and
 * the answer with it.
 */
export function renewalStillApplies(
  showing: SignInRefusal,
  asked: SignInRefusal
): boolean {
  return asked.renewFor !== null && showing.renewFor === asked.renewFor
}

export type RenewalAnswer =
  /** A press while a renewal was already out: nothing was sent. */
  | { type: "ignored" }
  /**
   * The card moved on while the request was out: Not you?, a new attempt
   * still out or answered with anything but this address's action.
   */
  | { type: "stale" }
  /** The API took the request: land on the sent card with this address. */
  | { type: "sent"; email: string }
  | { type: "refused"; refusal: SignInRefusal }

/**
 * "Ask for a fresh invitation", pressed.
 *
 * One request at a time: `inFlight` is a ref rather than state so a second
 * press in the same tick sees the first, and while one is out every press is
 * ignored. `busy` is told when a request starts and when it settles — the
 * control is marked busy for assistive tech meanwhile and looks the same
 * (the in-flight state is undrawn). `stillShowing` is asked once the answer
 * is back: an action that is no longer on the card does not get to move it
 * (renewalStillApplies).
 */
export async function askForFreshInvitation(
  email: string,
  {
    inFlight,
    busy,
    stillShowing,
    send = requestInvitationRenewal,
  }: {
    inFlight: { current: boolean }
    busy: (busy: boolean) => void
    stillShowing: () => boolean
    send?: (email: string) => Promise<void>
  }
): Promise<RenewalAnswer> {
  if (inFlight.current) return { type: "ignored" }

  inFlight.current = true
  busy(true)

  let answer: RenewalAnswer
  try {
    await send(email)
    answer = { type: "sent", email }
  } catch (error) {
    answer = { type: "refused", refusal: renewalRefusal(error, email) }
  } finally {
    inFlight.current = false
    busy(false)
  }

  return stillShowing() ? answer : { type: "stale" }
}

/** The forgot card's error line, extracted from IP37:164 by script. */
export const FORGOT_INVALID_EMAIL = "That doesn't look like an email address."

/**
 * What the forgot card opens on: its form, or — after a fresh invitation was
 * asked for — its sent state (IP40:2233 sets fpwSent true). Nothing else about
 * the card differs; the sent state is the drawn one, unchanged.
 */
export function forgotCardOpening(sent: boolean): ForgotCard {
  return sent ? { ...FORGOT_CARD_OPEN, sent: true } : FORGOT_CARD_OPEN
}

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
  /**
   * Whether the forgot card opens on its sent state rather than its form —
   * true only after a fresh invitation was asked for (IP40:2233).
   */
  fpwSent: boolean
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
  /**
   * A fresh invitation was asked for: the forgot card's SENT state with the
   * sign-in card's address, exactly as IP40:2233's lgExpResend lands it.
   */
  | { type: "renewed"; email: string }

export const SIGNED_OUT: SignedOutCards = {
  view: "login",
  fpwEmail: "",
  fpwSent: false,
  signInEmail: "",
}

export function signedOutCards(
  state: SignedOutCards,
  action: SignedOutAction
): SignedOutCards {
  switch (action.type) {
    case "forgot":
      return {
        view: "fpw",
        fpwEmail: action.email,
        fpwSent: false,
        signInEmail: action.email,
      }
    case "openForgot":
      return { ...state, view: "fpw", fpwEmail: "", fpwSent: false }
    case "back":
      // IP40:2228: back from either state clears the sent flag, so the next
      // forgot trip opens on the form.
      return { ...state, view: "login", fpwEmail: "", fpwSent: false }
    case "renewed":
      return {
        view: "fpw",
        fpwEmail: action.email,
        fpwSent: true,
        // Back to sign in returns the address that asked, as the forgot
        // trip does (IP37:2218-2219).
        signInEmail: action.email,
      }
    case "signOut":
      // Nothing typed before a forgot trip survives into the next person's
      // sign-in card on a shared machine.
      return SIGNED_OUT
  }
}
