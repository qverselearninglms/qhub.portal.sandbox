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
 * FAILED is IP37:167, TOO_MANY is IP37:170.
 */
export const RECOVERY_LINES = {
  FAILED: "Something went wrong on our side — nothing changed. Try again.",
  TOO_MANY: "Too many tries — wait 10 minutes. Your account is not locked.",
} as const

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
