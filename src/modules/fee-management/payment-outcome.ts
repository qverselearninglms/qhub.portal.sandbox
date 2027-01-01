import { watDay } from "@/lib/datetime"
import { formatDate, formatExact } from "@/modules/portal/data/billing"

/**
 * What the payment callback page tells the student, from its one
 * verification call.
 *
 *   confirmed     the API answered, and the payment is COMPLETED
 *   failed        the API answered, and the payment is FAILED: the gateway
 *                 declined it
 *   held          the API answered, and the payment is held for a person to
 *                 decide
 *   refunded      the API answered, and the hold is one Credo reports
 *                 refunded: nobody is deciding anything, the money has gone
 *                 back (bundle 67 ruling 11, README:1481-1483)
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
  | "refunded"
  | "pending"
  | "inconclusive"

/** The parts of useVerifyPayment()'s state the outcome depends on. */
export interface VerifyState {
  status: "idle" | "pending" | "error" | "success"
  data?: { status?: unknown; held?: unknown; heldReason?: unknown } | undefined
}

/**
 * The one reason among heldReason()'s that changes what the PAYER is told,
 * rather than only what the registry may do about it: Credo has sent the
 * money back already.
 */
export const GATEWAY_REFUND_REASON = "gateway_refund"

/**
 * Whether a hold's reason says Credo refunded the payment.
 *
 * CONTAINMENT, not an exact shape — the same test the server refuses the
 * refund action by (PaymentService::refundHeldPayment, "a refund alongside
 * anything else is still a refund that has already happened"), and
 * deliberately unlike the accept and the match, which act only on a hold
 * that is exactly what they were taken against. A refund that arrived beside
 * a currency or a reference mismatch is still a refund the payer's card has
 * received, and telling them their registry is deciding would be false.
 */
export function isGatewayRefund(heldReason: unknown): boolean {
  return Array.isArray(heldReason) && heldReason.includes(GATEWAY_REFUND_REASON)
}

export function paymentOutcome(verify: VerifyState): PaymentOutcome {
  if (verify.status !== "success") return "inconclusive"

  // A hold is read before the status. The API answers a held payment PENDING,
  // with `held` true beside it (PaymentService::verifyShape), because a hold
  // is derived from the newest verify answer and never written to
  // payments.status — so reading the status first would show a held payment
  // the bare "pending" bundle 66 forbids. Only a PENDING payment is ever
  // held, so nothing confirmed or declined is hidden by looking here first.
  //
  // And one hold is not a decision being waited on at all: bundle 67 ruling
  // 11 (README:1481-1483) gives the payer of a refund Credo reports a state
  // of its own. It is read off the reason, never off `refundedMinor` — a
  // queued refund is a real gateway_refund hold that carries neither figure
  // (PaymentService::gatewayRefundFacts), and a truthiness test on the money
  // would put that payer back behind the held sentence.
  if (verify.data?.held === true) {
    return isGatewayRefund(verify.data?.heldReason) ? "refunded" : "held"
  }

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
 * What the payer is told while a payment is being confirmed, once it is held
 * for a person to decide, and once the gateway has refunded it. Bundle 66's
 * two sentences (README:1429-1433 and :1438-1440) and bundle 67 ruling 11's
 * (README:1481-1483), verbatim.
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
 * What the payer is told when the verify step could not REACH the gateway, or
 * the gateway refused the school's key — so we do not know whether the money
 * moved.
 *
 * WHY PAYMENT_PENDING_LINE CANNOT BE REUSED HERE, which is the whole reason
 * this constant exists. That sentence opens "Payment received", and a payment
 * we cannot confirm has not been received as far as anything we can see: the
 * provider rejected our key, or never answered. Telling a payer their money
 * arrived when the only honest statement is that we cannot tell is the same
 * class of false claim as telling them nothing was charged.
 *
 * chidiagu's ruling of 31 December, verbatim, and shipped as the same string
 * on the server (GatewayPayerRefusal) so the two cannot drift.
 */
export const PAYMENT_UNCONFIRMED_LINE =
  "We can't confirm your payment yet. If you've already paid, don't pay again. We're still checking, so please look back in a few minutes."

/**
 * `reference` is our own PAY- reference, the string the registry's Held
 * payments card shows in mono, so the payer and the person looking at the
 * hold quote the same payment — never Credo's transRef, which means nothing
 * to a registry.
 *
 * One sentence for every hold a person is deciding on, whatever it was held
 * for: nothing else is drawn for a currency, an overpayment or a businessRef
 * hold. It no longer covers a refund Credo reports — bundle 67 ruling 11
 * (README:1481-1483) overturns D-34, which ruled that a Credo refund showed
 * the payer this same copy. That payer is not waiting on their registry and
 * their registry is not holding their money, so both halves of this sentence
 * would be false of them; refundedPayerLine() says what is true instead.
 */
export function heldPayerLine(reference: string): string {
  return `We received a payment but the amount doesn't match this fee. Nobody loses money: your registry has it for review and you'll hear back — reference ${reference}.`
}

/**
 * Ruling 11's state with neither of its two facts in hand.
 *
 * The ruled sentence is "Refunded — ₦{n} went back to your card on {date}.
 * The fee is open again.", and the server sends both figures or neither: a
 * refund Credo has only QUEUED carries no amount and no date, and one whose
 * amount Credo reported unreadably carries a date but no figure
 * (PaymentService::gatewayRefundFacts). Ruling 11 draws no form for either,
 * so the clause that would carry the missing fact is withheld and the two
 * assertions the ruling makes without it are kept word for word. Nothing is
 * substituted: not 0, not today, and not the amount the payer was BILLED,
 * which is a different fact from the one the gateway sent back.
 */
export const REFUNDED_PAYER_LINE_WITHOUT_FIGURE =
  "Refunded. The fee is open again."

/**
 * The Lagos day a refund was recorded on, in the one format the product
 * shows a date in — "22 Sep", and "2 Oct 2025" once the year is not the
 * current one (README bundles 60 and 63). Empty when the moment cannot be
 * read, so the caller withholds the clause rather than composing "on —".
 *
 * `refundedAt` is an instant (Carbon::toISOString), so it is turned into a
 * Lagos calendar day first; formatDate() reads a day, not an instant, and
 * would answer "—" to an instant handed straight to it.
 */
function refundDay(refundedAt: string): string {
  const day = watDay(refundedAt)

  if (day === "") return ""

  const drawn = formatDate(day)

  // formatDate()'s "—" is the ledger's empty cell, not a date; a sentence
  // never carries it.
  return drawn === "—" ? "" : drawn
}

/**
 * Bundle 67 ruling 11 (README:1481-1483), verbatim: "Refunded — ₦{n} went
 * back to your card on {date}. The fee is open again."
 *
 * Both figures are the SERVER'S. The money arrives in minor units and is
 * formatted by the same helper the Held payments card formats a hold's own
 * figures with (formatExact) — exact to the kobo, because a refund is
 * Credo's reported amount and a hold exists precisely because that figure is
 * not the round one the fee bills; the currency's symbol comes from the
 * answer's own currency, so ₦ is printed because the payment was in naira
 * and never because the ruling's example was. Nothing here divides by 100,
 * works out an amount, or reads the clock.
 *
 * A figure with no currency to name it in is withheld like a missing figure:
 * a bare number beside "went back to your card" is a claim about an amount
 * of nothing in particular.
 */
export function refundedPayerLine(
  refundedMinor: number | null | undefined,
  refundedAt: string | null | undefined,
  currency: string | null | undefined
): string {
  const day = typeof refundedAt === "string" ? refundDay(refundedAt) : ""

  if (
    day === "" ||
    typeof refundedMinor !== "number" ||
    !Number.isFinite(refundedMinor) ||
    typeof currency !== "string" ||
    currency === ""
  ) {
    return REFUNDED_PAYER_LINE_WITHOUT_FIGURE
  }

  return `Refunded — ${formatExact(refundedMinor, currency)} went back to your card on ${day}. The fee is open again.`
}
