import { errorStatus } from "@/lib/api-error"
import apiClient from "@/lib/clients/apiClient"

/**
 * Billing → Held payments (bundle 66, README:1441-1446).
 *
 * A student payment whose amount is not its fee's is not a failure and not a
 * pending: it is a decision for a person. The money is in, the payer has been
 * told their registry is looking at it, and somebody has to say what happens
 * — accept it and write off the shortfall, or, once the bursary has sent the
 * money back at the bank or the gateway, mark it refunded and let the fee open
 * again (README:1450-1454).
 *
 * Amounts are minor units on the wire, as everywhere else in this module, and
 * are formatted in `@/modules/portal/data/billing`.
 */

export type WireHeldPayment = {
  paymentId: number
  /** Ours, PAY-{tenant id}-YYYY-NNNNNN — the string the payer is given too. */
  reference: string
  /** The gateway's own reference. Not drawn on the card; carried for support queries. */
  gatewayReference: string | null
  /**
   * Which gateway took this payment, off the row's own stamp — `credo`,
   * `globalpay`, or null for a payment no gateway took.
   *
   * The slug the backend stamps, never a display name: the registry owns that
   * vocabulary (PaymentGatewayRegistry) and the words the card draws are looked
   * up from it in `@/modules/portal/data/billing`. It is what the "Open in
   * {provider}" control is named and addressed from (Design B84), and it is the
   * payment's own stamp rather than the school's current provider, so a Credo
   * payment goes on reading "Open in Credo" after the school is re-pointed.
   *
   * TYPED AS REQUIRED, AND THE CARD SURVIVES ITS ABSENCE ANYWAY, which matters
   * because this portal and the API deploy separately. An API that has not
   * shipped the field yet sends nothing, and both readers treat `undefined`
   * exactly as they treat null — `heldGatewayLabel` and `gatewayDashboardUrl`
   * both coalesce to the empty slug and withhold the control whole. So the
   * worst a deploy-order mismatch costs is the link, never a wrong one.
   */
  gatewayProvider: string | null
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

/**
 * What a match answers with
 * (PaymentService::matchHeldPayment's own `@return`).
 *
 * `invoice` is the CHOSEN fee after the recount — the one the registry
 * picked, never the one the payment came off, which this decision leaves
 * billed exactly as it was (it credits nothing and un-credits nothing; a hold
 * never credited it in the first place).
 */
export type HeldPaymentMatched = {
  paymentId: number
  status: string
  /** What moved, in minor units: what arrived, which is what the fee bills. */
  matchedMinor: number
  fromInvoiceId: number
  toInvoiceId: number
  invoice: { id: number; amountPaid: unknown; status: string }
}

/**
 * One of the payer's fees, as the fee module's own list serialises it
 * (InvoiceController::serialize) — the rows ruling 4's picker chooses from.
 *
 * `amount`, `amountPaid` and `amountWrittenOff` are MAJOR units as decimal
 * strings ("45000.00"), unlike every other figure in this file: they come off
 * the invoice routes, which have always answered that way. They are
 * converted, compared in minor units and formatted in
 * `@/modules/portal/data/billing` (matchCandidates).
 *
 * `invoiceNumber` is what tells two of these rows apart. The picker draws a
 * fee's NAME and what it still expects, and neither discriminates: the filter
 * offers only fees expecting exactly this payment, so every row shows the
 * same figure, and one payer can hold two fees of the same type in the same
 * session. The reference is the row's identity, as it is on the card behind
 * the dialog.
 *
 * `currency` and `amountWrittenOff` are the two conditions matchHeldPayment()
 * decides on that this shape used not to carry, so the picker can now mirror
 * every one of them instead of offering a fee in another currency that the
 * endpoint refuses (INVOICE_CURRENCY_DIFFERS) and HIDING one whose write-off
 * leaves it expecting exactly this payment in cash — matchHeldPayment()
 * measures a fee against amount − amount_written_off − amount_paid
 * (billedInCashMinor), and a filter without the middle term is wrong in BOTH
 * directions, not only the harmless one.
 */
export type WireInvoice = {
  id: number
  /** "INV-2026-000771" — the reference, and the only field that is unique. */
  invoiceNumber: string
  userId: number
  feeType: { name: string | null }
  amount: string
  /** "NGN" — what this fee is BILLED in, which need not be what arrived. */
  currency: string
  amountPaid: string
  /** What the fee was let off, which it does not expect in cash. */
  amountWrittenOff: string
  status: string
  session: { name: string } | null
}

/**
 * The payer's fees.
 *
 * The owner's id comes back beside them because it is what the three reads
 * below were for, and because the filter that builds the picker's rows
 * (matchCandidates) asserts it again on every row rather than trusting the
 * query string it asked with.
 */
export type PayerInvoices = {
  payerUserId: number
  invoices: WireInvoice[]
}

/**
 * What the record of a refund answers with
 * (PaymentService::refundHeldPayment's own `@return`).
 *
 * `feeReopened` is the one field that is not a formality: it is FALSE, with
 * the invoice untouched, when that invoice is PAID, CANCELLED or WAIVED,
 * because there is no debt to open — and D-36(7) sends exactly those rows to
 * this action, since an accept refuses them and points here.
 */
export type HeldPaymentRefunded = {
  paymentId: number
  status: string
  /** Null when the gateway's answer carried no amount that can be read. */
  refundedMinor: number | null
  /** False for a PAID, CANCELLED or WAIVED invoice: nothing was reopened. */
  feeReopened: boolean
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
   * "Mark refunded" — the record, not a transfer (README:1450-1453).
   *
   * The route name is unchanged because the endpoint is: it marks the payment
   * REFUNDED, tells the payer why, and — where there is a debt left to open —
   * opens the invoice that was already there
   * (PaymentService::refundHeldPayment). Only the words moved.
   *
   * That last clause is conditional, and the copy above it is not.
   * `PaymentService::reopenFee` touches nothing and answers
   * `feeReopened: false` for a PAID, CANCELLED or WAIVED invoice, while the
   * ruled confirm body and toast (billing.ts, README:1454) say "the fee is
   * open again" flatly. The answer is typed here and not yet read, so gating
   * that clause is a read rather than a wire change once a string is ruled
   * for the false case — see the design gap recorded on `refundedNotice`.
   */
  refund: (paymentId: number) =>
    apiClient.post<HeldPaymentRefunded>(
      `/fees/payments/${paymentId}/refund`,
      {},
      AUTH
    ),

  /**
   * "Match to invoice…" — bundle 67 ruling 4 (README:1458-1460).
   *
   * The third decision on the queue and the only one that MOVES a payment
   * between fees: a hold for the reference is not about how much arrived but
   * about which fee it is for, and the registry, who can see both the gateway
   * and the payer's fees, says which. The body is the chosen fee's id and
   * nothing else — everything the decision rests on is re-read server-side
   * under both invoices' row locks and the payment's, so a card that has gone
   * stale loses (409 PAYMENT_NOT_HELD) rather than moving money on a figure
   * somebody has already decided.
   *
   * It refuses a hold that is not for the reference ALONE
   * (HOLD_NOT_ABOUT_THE_REFERENCE), which is why the control is offered on
   * the exact shape and never on a superset — `HeldRow.canMatch`.
   */
  match: (paymentId: number, invoiceId: number) =>
    apiClient.post<HeldPaymentMatched>(
      `/fees/payments/${paymentId}/match`,
      { invoiceId },
      AUTH
    ),

  /**
   * The payer's own fees, for the picker to choose from.
   *
   * THREE READS, because the held wire carries no key to the payer.
   * PaymentService::heldPaymentShape answers the payer's NAME and the number
   * they are known by, which are what the card draws, and no user id, student
   * id or invoice id; GET /fees/invoices filters by userId or studentId and
   * by nothing a name could be matched against. So the payer is found the
   * only way the shipped routes allow: the payment names its invoice
   * (GET /fees/payments/{id}), the invoice names its owner
   * (GET /fees/invoices/{id}), and the owner names their fees
   * (GET /fees/invoices?userId=). Every one of the three is a plain read
   * gated on fees.read, which the bursary and every other role granted
   * payments.manage holds (PermissionSeeder), so the picker is readable by
   * exactly the people the queue itself is.
   *
   * Run when the picker opens and not before: a queue of holds costs three
   * requests per ROW otherwise, for a dialog most rows never open.
   *
   * `limit: 100` is the route's own maximum (ListInvoicesRequest). A payer
   * with more fees than that in one institution is not a case the pilot has,
   * and the page after the first would be a second read for rows the filter
   * below keeps almost none of; if one ever appears, it appears as a fee
   * missing from the picker rather than as a wrong one in it.
   *
   * The fee the payment is ALREADY on is read here and not filtered out
   * afterwards: matchHeldPayment() decides that one rather than refusing it
   * (its own note — the list a picker of the payer's open fees shows has the
   * payment's own fee in it, and refusing it would be a control the endpoint
   * answers 409 to), so it stands in the list on the same terms as the rest.
   */
  payerInvoices: async (paymentId: number): Promise<PayerInvoices> => {
    const payment = await apiClient.get<{ data: { invoiceId: number } }>(
      `/fees/payments/${paymentId}`,
      AUTH
    )
    const sourceInvoiceId = payment.data.invoiceId

    const source = await apiClient.get<{ data: { userId: number } }>(
      `/fees/invoices/${sourceInvoiceId}`,
      AUTH
    )
    const payerUserId = source.data.userId

    const fees = await apiClient.get<{ data: WireInvoice[] }>(
      "/fees/invoices",
      { ...AUTH, params: { userId: payerUserId, limit: 100 } }
    )

    return { payerUserId, invoices: fees.data ?? [] }
  },
}

export const heldPaymentsKeys = {
  all: ["fees", "payments", "held"] as const,
  /**
   * The picker's own read, deliberately NOT under `all`.
   *
   * `all` is what every decision invalidates when it settles, and the payer's
   * fees are read while a dialog is open on one row: sharing the prefix would
   * refetch three requests for a dialog nobody has open every time an
   * unrelated row is accepted or refunded.
   */
  payerInvoices: (paymentId: number) =>
    ["fees", "payments", "payer-invoices", paymentId] as const,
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
