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
export type PaymentOutcome =
  | "confirmed"
  | "failed"
  | "held"
  | "pending"
  | "inconclusive"

/** The parts of useVerifyPayment()'s state the outcome depends on. */
export interface VerifyState {
  status: "idle" | "pending" | "error" | "success"
  data?: { status?: unknown; held?: unknown } | undefined
}

export function paymentOutcome(verify: VerifyState): PaymentOutcome {
  if (verify.status !== "success") return "inconclusive"

  // A hold is read before the status. The API answers a held payment PENDING,
  // with `held` true beside it (PaymentService::verifyShape), because a hold
  // is derived from the newest verify answer and never written to
  // payments.status — so reading the status first would show a held payment
  // the bare "pending" bundle 66 forbids. Only a PENDING payment is ever
  // held, so nothing confirmed or declined is hidden by looking here first.
  if (verify.data?.held === true) return "held"

  switch (verify.data?.status) {
    case "COMPLETED":
      return "confirmed"
    case "FAILED":
      return "failed"
    default:
      return "pending"
  }
}

/**
 * What the payer is told while a payment is being confirmed, and once it is
 * held for a person to decide. Bundle 66's two sentences, verbatim
 * (README:1429-1433 and :1438-1440).
 *
 * They live here, beside paymentOutcome(), because both surfaces a payer can
 * come back from Credo to say them: the admission verify page
 * (app/(admission)/(routes)/verify-payments) and the student fees callback
 * panel (components/student/payment-status-panel.tsx), which D-36(1) rules
 * takes the held copy too. One place, so they cannot drift apart.
 */
export const PAYMENT_PENDING_LINE =
  "Payment received — being confirmed. This usually takes a few minutes. You don't need to pay again; this page updates itself."

/**
 * `reference` is our own PAY- reference, the string the registry's Held
 * payments card shows in mono, so the payer and the person looking at the
 * hold quote the same payment — never Credo's transRef, which means nothing
 * to a registry.
 *
 * One sentence for every hold, whatever it was held for: D-34 rules that a
 * Credo refund shows the payer this same copy, and nothing else is drawn for
 * a currency or businessRef hold either.
 */
export function heldPayerLine(reference: string): string {
  return `We received a payment but the amount doesn't match this fee. Nobody loses money: your registry has it for review and you'll hear back — reference ${reference}.`
}
