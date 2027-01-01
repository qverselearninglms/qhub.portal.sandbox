/* ------------------------------------------------------------------ */
/*  Admission Module — Type Definitions                                */
/* ------------------------------------------------------------------ */

export type PaymentStatus = "unpaid" | "pending" | "partial" | "paid" | "failed"

/**
 * What a verify answers about the payment itself.
 *
 * "held" is not a status the API stores: a held payment is PENDING with
 * `held` true beside it (PaymentService::verifyShape), because a hold is
 * derived from the newest verify answer and never written to payments.status.
 * It is a state of its own to the payer all the same — bundle 66 rules its
 * copy distinct from pending, and the verify page stops polling on it — so
 * the adapter reads `held` before the status map and answers "held".
 */
export type VerifyPaymentStatus = PaymentStatus | "held"
export type AdmissionOfferStatus =
  | "pending"
  | "offered"
  | "rejected"
  | "accepted"
  | "declined"
  | "expired"
export type ApplicationStatus = "not_started" | "submitted" | "under_review"

/** Represents a single fee item from the API */
/**
 * A fee AS THE WIRE SENDS IT, which is not the same shape a section renders.
 *
 * ⚠ `amount` IS A DECIMAL STRING OR NULL, never a number. The API formats it
 * with `number_format($f->amount, 2, '.', '')` and leaves NULL as null for a
 * fee whose price a pricing rule decides (`fee_types.amount` is nullable —
 * tenant migration `2026_09_22_000002`, whose own note is "a NOT NULL column
 * cannot hold 'not set'").
 *
 * THIS TYPE EXISTS BECAUSE THE OLD ONE DECLARED `amount: number` AND THE WIRE
 * DID NOT SEND ONE. Nothing validates the body — `apiClient.request` ends at
 * `return response.data` — so the declaration was simply untrue, and it was
 * what stopped the compiler from noticing that `feeBySlug()` cast a null
 * through `Number()`. `Number(null)` is `0`, and `0` is finite, so an unpriced
 * fee passed the "cannot be read" guard and rendered as ₦0 with a "Pay ₦0 Now"
 * button. Keeping the wire shape honest is what makes that a type error rather
 * than a sentence in a docblock.
 */
export interface ListedFee {
  id: string
  name: string
  slug: string
  /** Decimal string, or null for a fee no amount is set on. NOT a number. */
  amount: string | number | null
  currency: string
  description?: string
  /** Whether the fee may be paid in parts. */
  allowInstallments?: boolean
}

/**
 * A fee a section can render: `feeBySlug()`'s return, and the ONLY place an
 * amount is a number.
 *
 * Reaching one means the amount was read successfully, so `FeeInfoCard` may
 * call `.toLocaleString()` on it without a guard. A fee whose amount could
 * not be read never becomes one of these — `feeBySlug()` answers null and the
 * section renders "—".
 */
export interface FeeItem extends Omit<ListedFee, "amount"> {
  amount: number
}

/** Complete fee schedule returned by the backend */
export interface FeeSchedule {
  session: string
  /** As the wire sends them — amounts are strings or null. See `ListedFee`. */
  fees: ListedFee[]
}

/**
 * The payer's own tuition invoice, as GET /admission/student answers it
 * (AdmissionController::studentAggregate).
 *
 * The admission fee list is scoped to neither the payer's session nor their
 * programme, while the API invoices the fee whose session matches the payer
 * (PaymentService::createInvoiceForFeeType), so with more than one active
 * Tuition Fee the figure a fee-list lookup gives can belong to another fee
 * than the invoice the payer is actually charged against. These come off that
 * invoice, so the amount shown, the least a first part may be, and whether
 * parts are offered at all are the invoice's own.
 *
 * Null where the payer holds no tuition invoice yet.
 */
export interface TuitionInvoiceTerms {
  /**
   * What the invoice bills, in minor units (kobo) — the units every amount
   * the API compares is compared in, and the units half the fee is rounded
   * up on (PaymentService::requireHalfOrTheBalance).
   */
  amount_minor: number
  /** What has been paid against it, in minor units (kobo). */
  amount_paid_minor: number
  /** Whether the invoice's fee may be paid in parts. */
  allowInstallments: boolean
  /**
   * The id of the fee type the invoice bills; null where it names none.
   *
   * It is how the portal tells whether the fee it listed and the fee it is
   * actually charged against are the same fee: where they are not, the
   * listed fee's description is not true of the amount printed beside it.
   * The name cannot tell them apart — both sides select on the exact name
   * "Tuition Fee" — so identity is the id.
   */
  fee_type_id: number | null
}

/** Student's admission progress from the backend */
export interface AdmissionStudent {
  id: string
  name: string
  email: string
  department: string
  faculty: string
  application_payment_status: PaymentStatus
  application_status: ApplicationStatus
  admission_status: AdmissionOfferStatus
  acceptance_payment_status: PaymentStatus
  tuition_payment_status: PaymentStatus
  tuition_amount_paid: number
  /** The payer's own tuition invoice terms; null where they hold no invoice. */
  tuition_terms: TuitionInvoiceTerms | null
  /**
   * Whether the school charges each fee AT ALL — a different fact from
   * whether it has been paid, and the two used to be one string.
   *
   * `*_payment_status` is 'unpaid' both for a fee that is owed and for a fee
   * nobody charges, because the status is derived from the payer's invoices
   * and a fee with no row raises none. An application fee and an acceptance
   * fee are not compulsory; a school that charges neither used to park its
   * applicants on step 0 behind a Pay button with no amount.
   *
   * OPTIONAL, AND `undefined` MEANS "ASSUME IT IS CHARGED". An API that has
   * not shipped these keys yet must not have its payment gates skipped — see
   * `charges()` in the store.
   */
  application_fee_charged?: boolean
  acceptance_fee_charged?: boolean
  tuition_fee_charged?: boolean
  has_applied: boolean
  is_admitted: boolean
  session: string
  offer_expiry_date: string | null
}

/** Payment initiation response from the backend */
export interface PaymentInitiationResponse {
  success: boolean
  reference: string
  gateway_url: string
  message?: string
}

/** Payment verification response from the backend */
export interface PaymentVerificationResponse {
  success: boolean
  status: VerifyPaymentStatus
  /**
   * The payment's status exactly as the API answered it — COMPLETED, FAILED,
   * PENDING, or one of the refund statuses the same enum carries. `status`
   * above buckets an answer this portal does not know as unsettled so the
   * page still renders; this one keeps the truth, so nothing promises the
   * payer a confirmation, or keeps asking for one, on a payment whose refund
   * has already been asked for.
   */
  apiStatus: string
  /**
   * The reference the gateway returned the payer with — Credo's transRef, or
   * our own where the payer came back by one. Unchanged: it is what the
   * verified state has always shown.
   */
  reference: string
  amount: number
  message?: string
  /**
   * Our own PAY- reference, the string the registry quotes. The held copy
   * names this one, never Credo's transRef, so the payer and the person
   * looking at the hold are talking about the same payment.
   */
  ourReference: string
  /** Credo's transRef as the API recorded it; null until a verify learns it. */
  gatewayReference: string | null
  /** Whether the payment is held for a person to decide (never a status). */
  held: boolean
  /**
   * Whether the verify step could not reach the gateway, or the gateway
   * refused the school's key — so the answer is "we cannot tell yet", not a
   * decline.
   *
   * LIKE `held`, NOT A STATUS. It rides beside a PENDING answer for the same
   * reason a hold does: nothing is written to payments.status, because nothing
   * about the payment itself has been decided. The payment stays PENDING and
   * the sweep keeps asking.
   *
   * Optional so that an older server, which simply errors instead, still
   * type-checks: absent means the same as false.
   */
  unconfirmed?: boolean
  /** ISO-8601, when the hold began; null while the payment is not held. */
  heldSince: string | null
  /**
   * What the hold was for, as the hold itself named it: "amount",
   * "currency", "businessRef", "overpayment" or "gateway_refund", more than
   * one where more than one differed. Empty while not held.
   */
  heldReason: string[]
  /** The fee this payment pays; its name is null where the invoice names none. */
  fee: { name: string | null }
  /** The session the fee belongs to, or null where none resolves. */
  session: { name: string } | null
  /**
   * What THIS payment was charged, in minor units — an installment of a
   * tuition invoice is less than the invoice bills, so this is not
   * `invoice.amountPaid`.
   */
  amountMinor: number
  currency: string
  /**
   * Bundle 67 ruling 11's two facts (README:1481-1483): what a refund Credo
   * reports took back, in MINOR units, and when this institution recorded it
   * (ISO-8601). Null together on every answer that is not a gateway refund's,
   * and null for a refund Credo has only queued or whose figure cannot be
   * read (PaymentService::gatewayRefundFacts) — so the sentence withholds
   * the clause rather than printing a 0 or today's date.
   *
   * Optional, not required: they are read straight off verifyShape() and the
   * adapter that builds this shape is another slice's file this wave
   * (W5-VERIFY-COPY lists services/admissionService.ts), so until its two
   * lines land the verify page renders ruling 11's figureless form. The gate
   * for the refunded state is `heldReason`, never a figure being present.
   */
  refundedMinor?: number | null
  refundedAt?: string | null
}

/** Admission workflow steps (ordered) */
export enum AdmissionStep {
  APPLICATION_PAYMENT = 0,
  APPLICATION_FORM = 1,
  ADMISSION_STATUS = 2,
  ACCEPTANCE_FEE = 3,
  TUITION_PAYMENT = 4,
  COMPLETED = 5,
}

/** Props shared by all step section components */
export interface StepSectionProps {
  student: AdmissionStudent
  fees: FeeSchedule
  onRefresh: () => void
}
