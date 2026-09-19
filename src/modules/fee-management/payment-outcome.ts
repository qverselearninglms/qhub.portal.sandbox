/**
 * What the payment callback page tells the student, from its one
 * verification call.
 *
 *   confirmed     the API answered, and the payment is COMPLETED
 *   failed        the API answered, and the payment is FAILED: the gateway
 *                 declined it
 *   pending       the API answered with anything else (PENDING, or a status
 *                 this page does not know)
 *   inconclusive  the API did not answer: the check itself failed
 *
 * Only an answer decides that a payment failed. No error does, whatever its
 * status: a 404 (no payment under this reference), a 401 or 403, a 408, a
 * 422, a 429, a 5xx, the network, a timeout — each is the check not
 * completing, which says nothing about whether the student was charged.
 *
 * The page asks once the call has settled; while it is in flight it shows its
 * progress state instead, and an unsettled call is not an answer either.
 */
export type PaymentOutcome = "confirmed" | "failed" | "pending" | "inconclusive"

/** The parts of useVerifyPayment()'s state the outcome depends on. */
export interface VerifyState {
  status: "idle" | "pending" | "error" | "success"
  data?: { status?: unknown } | undefined
}

export function paymentOutcome(verify: VerifyState): PaymentOutcome {
  if (verify.status !== "success") return "inconclusive"

  switch (verify.data?.status) {
    case "COMPLETED":
      return "confirmed"
    case "FAILED":
      return "failed"
    default:
      return "pending"
  }
}
