import { errorCode, errorStatus } from "@/lib/api-error"

/**
 * What a failed password-recovery request means to the card that sent it.
 *
 * Shared by the three recovery cards — the portal's forgot card, the student
 * app's forgot card and the set-password page — so each reads a refusal the
 * same way and shows the same ruled line for it (bundle 58 Q7, bundle 60 Q7
 * STATES).
 *
 * The typed code wins over the status where the API sends one. A bare status
 * is still read, because the limiter's 429 is the one refusal that matters
 * most here and a proxy in front of the API can answer it without the body.
 *
 * Where the lines sit: UNDER the submit button on all four cards (bundle 62
 * ruling 3; IP38:170-176 draws the button, then the lines).
 */

/** A forgot-password request that did not come back 200. */
export type ForgotOutcome = "INVALID_EMAIL" | "TOO_MANY" | "FAILED"

/** A set-password submit that did not come back 200. */
export type ResetOutcome =
  | "EXPIRED"
  | "USED"
  | "INVALID"
  | "TOO_MANY"
  | "FAILED"

/**
 * The two ruled lines, extracted from the drawn portal forgot card by script:
 * FAILED is IP38:172, TOO_MANY is IP38:175 (unchanged from IP37:167/170).
 */
export const RECOVERY_LINES = {
  FAILED: "Something went wrong on our side — nothing changed. Try again.",
  TOO_MANY: "Too many tries — wait 10 minutes. Your account is not locked.",
} as const

/** A Q7 line under a recovery card's submit button. */
export type RecoveryLine = keyof typeof RECOVERY_LINES

/**
 * The in-progress labels (bundle 62 ruling 6b): the button says what it is
 * doing and is disabled while the request is pending — no spinner. Extracted
 * by script: "Sending…" from IP38:2212 and SA38:1441, "Setting…" from
 * SA38:1455; README38:1334-1335 rules the same two.
 */
export const PENDING_LABELS = {
  SEND: "Sending…",
  SET: "Setting…",
} as const

/** "Send reset link", or "Sending…" while the request is pending. */
export function sendButtonLabel(pending: boolean, idle: string): string {
  return pending ? PENDING_LABELS.SEND : idle
}

/** What a forgot card is showing. */
export type ForgotCard = {
  /** The drawn address line: the card's own check, or the API's 422. */
  invalid: boolean
  /** A Q7 line under the button, or null. */
  line: RecoveryLine | null
  /** A request in flight: "Sending…", and the button disabled (6b). */
  pending: boolean
  sent: boolean
}

export const FORGOT_CARD_OPEN: ForgotCard = {
  invalid: false,
  line: null,
  pending: false,
  sent: false,
}

export type ForgotEvent =
  /** The address was edited. */
  | { type: "EDIT" }
  /** The card's own check refused the address; nothing was sent. */
  | { type: "INVALID" }
  /** A request went out. */
  | { type: "SEND" }
  | { type: "SENT" }
  | { type: "REFUSED"; error: unknown }

/**
 * Both forgot cards, as the canvases run them (IP38:2210-2215,
 * SA38:1438-1447).
 *
 * Editing clears the address line only. Sending clears the Q7 lines and holds
 * the button until the answer. Each answer replaces the last: a 200 is the
 * sent state, and a refusal shows its own line and no other.
 */
export function forgotCard(card: ForgotCard, event: ForgotEvent): ForgotCard {
  switch (event.type) {
    case "EDIT":
      return { ...card, invalid: false }
    case "INVALID":
      return { ...card, invalid: true }
    case "SEND":
      return { ...card, pending: true, line: null }
    case "SENT":
      return { ...card, pending: false, line: null, sent: true }
    case "REFUSED": {
      const outcome = forgotOutcome(event.error)

      return {
        ...card,
        pending: false,
        invalid: outcome === "INVALID_EMAIL",
        line: outcome === "INVALID_EMAIL" ? null : outcome,
      }
    }
  }
}

const TOO_MANY_CODE = "TOO_MANY_ATTEMPTS"

function tooMany(error: unknown): boolean {
  return errorCode(error) === TOO_MANY_CODE || errorStatus(error) === 429
}

/**
 * 429 or TOO_MANY_ATTEMPTS is the limiter; 422 is the address the API would
 * not accept; anything else — no response at all, a 5xx, a status nobody
 * expected — is ours, and nothing changed.
 */
export function forgotOutcome(error: unknown): ForgotOutcome {
  if (tooMany(error)) return "TOO_MANY"
  if (errorStatus(error) === 422) return "INVALID_EMAIL"

  return "FAILED"
}

/**
 * A bad token maps by its code, so a link that lapsed between loading the page
 * and pressing the button reads EXPIRED at submit (Q6). Anything else that is
 * not the limiter is FAILED.
 */
export function resetOutcome(error: unknown): ResetOutcome {
  switch (errorCode(error)) {
    case "TOKEN_EXPIRED":
      return "EXPIRED"
    case "TOKEN_USED":
      return "USED"
    case "TOKEN_INVALID":
      return "INVALID"
  }

  if (tooMany(error)) return "TOO_MANY"

  return "FAILED"
}
