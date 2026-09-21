import { errorStatus } from "@/lib/api-error"
import apiClient from "@/lib/clients/apiClient"

/**
 * Billing → Held payments (bundle 66, README:1441-1446).
 *
 * A student payment whose amount is not its fee's is not a failure and not a
 * pending: it is a decision for a person. The money is in, the payer has been
 * told their registry is looking at it, and somebody has to say what happens
 * — accept it and write off the shortfall, or refund it and re-invoice.
 *
 * Amounts are minor units on the wire, as everywhere else in this module, and
 * are formatted in `@/modules/portal/data/billing`.
 */

export type WireHeldPayment = {
  paymentId: number
  /** Ours, PAY-{tenant id}-YYYY-NNNNNN — the string the payer is given too. */
  reference: string
  /** Credo's transRef. Not drawn on the card; carried for support queries. */
  gatewayReference: string | null
  payer: {
    /** First and last joined; empty for a payer recorded with neither. */
    name: string
    /** Matric number, else the number they applied under, else nothing. */
    identifier: string | null
  }
  fee: { name: string | null }
  /** Null when neither the invoice, the fee type nor the admission names one. */
  session: { name: string } | null
  /** What this payment was billed — not what the invoice bills. */
  expectedMinor: number
  /** Null when Credo's answer cannot be read as an amount (D-36(8)). */
  receivedMinor: number | null
  currency: string
  /** What Credo said it was in, when it said anything. */
  reportedCurrency: string | null
  /** "amount" · "currency" · "businessRef" · "overpayment" · "gateway_refund". */
  mismatch: string[]
  heldSince: string | null
}

/**
 * What an accept answers with.
 *
 * `writtenOffMinor` is what the confirm promised to write off, computed and
 * recorded server-side under the invoice's row lock — the figure the toast
 * that follows the confirm quotes, rather than the one the card worked out
 * before it clicked.
 */
export type HeldPaymentAccepted = {
  paymentId: number
  status: string
  writtenOffMinor: number
  invoice: { id: number; amountPaid: unknown; status: string }
}

const AUTH = { access_token: true } as const

export const heldPaymentsApi = {
  list: () =>
    apiClient
      .get<{ data: WireHeldPayment[] }>("/fees/payments/held", AUTH)
      .then((r) => r.data ?? []),

  /**
   * "Accept as paid".
   *
   * `expectedReceivedMinor` is the amount the confirm named, echoed back so
   * the decision is taken against the figure the person saw: the server
   * re-reads the payment under a row lock and refuses (409) when anything
   * about it has moved since, that amount included.
   */
  accept: (paymentId: number, expectedReceivedMinor: number) =>
    apiClient.post<HeldPaymentAccepted>(
      `/fees/payments/${paymentId}/accept`,
      { expectedReceivedMinor },
      AUTH
    ),

  /**
   * "Refund & re-invoice".
   *
   * The answer is deliberately not read: the drawn toast quotes the row's own
   * reference and fee name, which the card already holds, so this stays
   * truthful whatever shape the record endpoint settles on.
   */
  refund: (paymentId: number) =>
    apiClient.post<unknown>(`/fees/payments/${paymentId}/refund`, {}, AUTH),
}

export const heldPaymentsKeys = {
  all: ["fees", "payments", "held"] as const,
}

/**
 * A refusal is an answer, not a fault worth asking four times for.
 *
 * The list is gated on payments.manage, and most accounts that reach Billing
 * — STAFF, HOD, DEAN, DIRECTOR — do not hold it. Under the app-wide default
 * (retry: 3, Providers.tsx) each of them would spend four round-trips on a
 * 403 the first answer already gave, and the card's state would not settle
 * until the last of them. A read that FAILED is worth one more try and no
 * more: the card stays drawn and silent about the queue meanwhile.
 */
export function retryHeldRead(attempts: number, error: unknown): boolean {
  return errorStatus(error) !== 403 && attempts < 1
}

export const heldPaymentsQueryOptions = {
  list: () => ({
    queryKey: heldPaymentsKeys.all,
    queryFn: () => heldPaymentsApi.list(),
    retry: retryHeldRead,
  }),
}
