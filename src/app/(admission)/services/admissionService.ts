/* ------------------------------------------------------------------ */
/*  Admission Module — API Service                                     */
/*                                                                     */
/*  fetchFees/fetchStudentAdmission/initiate*Payment/verify*Payment/    */
/*  declineAdmission all call the real backend — see sandbox/admission/ */
/*  student_admission_workflow.md for the spec these were built from.  */
/*  devSimulate*()/devResetAll() remain frontend-only dev fixtures,     */
/*  gated on NODE_ENV === "development" at the call sites — they are   */
/*  never meant to have backend support.                               */
/* ------------------------------------------------------------------ */

import { errorCode } from "@/lib/api-error"
import apiClient, {
  createApiMutationOptions,
  createApiQueryOptions,
} from "@/lib/clients/apiClient"
import {
  ADMISSION_CALLBACK_PATH,
  browserCallbackUrl,
  verifyPaymentPath,
} from "@/lib/payment-callback"
// Bundle 66's payer sentences, shared with the student fees callback panel
// (D-36(1) rules the held copy applies there too), so they cannot drift.
import {
  PAYMENT_PENDING_LINE,
  PAYMENT_UNCONFIRMED_LINE,
  heldPayerLine,
} from "@/modules/fee-management/payment-outcome"
import type {
  AdmissionStudent,
  FeeItem,
  ListedFee,
  FeeSchedule,
  PaymentInitiationResponse,
  PaymentVerificationResponse,
  PaymentStatus,
  TuitionInvoiceTerms,
  VerifyPaymentStatus,
} from "../types/admission"
const AUTH = { access_token: true } as const

/* ------------------------------------------------------------------ */
/*  Helpers                                                             */
/* ------------------------------------------------------------------ */
const delay = (ms: number) => new Promise((res) => setTimeout(res, ms))

// Every admission payment comes back from the gateway to the one callback
// page, verify-payments/page.tsx. Undefined (so left out of the body) when
// there is no browser origin to name; the gateway's default then applies.
const admissionCallbackUrl = () => browserCallbackUrl(ADMISSION_CALLBACK_PATH)

// POST /fees/payments/verify/:reference (fee_README.md "Payments" table) returns
// a payment/invoice-shaped body, not the frontend's PaymentVerificationResponse —
// adapt it here. One call for every fee type: the wrapped payment/invoice shape
// is identical regardless of fee type, and `reference` may be Credo's transRef
// (what its callback carries) or our own PAY- reference; the API takes both.
interface RealVerifyPaymentResponse {
  paymentId: number
  /**
   * The payment's own status, straight off the row (PaymentService::
   * verifyShape sends `$payment->status`). COMPLETED, FAILED and PENDING are
   * the three a verify answers today; REFUNDED and REFUND_REQUESTED are in
   * the same enum and are answered from the database the moment a refund is
   * recorded. It is read as a string, not a closed union, because the payer
   * surfaces have to be truthful about an answer they do not know rather
   * than fail to compile against one.
   */
  status: string
  /** Our own PAY- reference (PaymentService::verifyShape). */
  reference: string
  gatewayReference: string | null
  held: boolean
  /** True when the verify could not reach the gateway or it refused our key. */
  unconfirmed?: boolean
  heldSince: string | null
  heldReason: string[]
  fee: { name: string | null }
  session: { name: string } | null
  amountMinor: number
  currency: string
  invoice: {
    id: number
    amountPaid: string
    status: "PENDING" | "PARTIALLY_PAID" | "PAID" | "OVERDUE"
  }
}

/**
 * The three statuses a verify answers with today. REFUNDED and
 * REFUND_REQUESTED are in the payments enum and are answered straight from
 * the database once a refund is recorded, so a status this map does not know
 * is bucketed as unsettled — neither paid nor declined — rather than dropped.
 *
 * What it is NOT is "still being confirmed": the API's own status rides along
 * as `apiStatus`, and both the band's promise and the poll are decided from
 * that, so an answer this map does not know is never told "this page updates
 * itself" about a payment nothing is going to confirm.
 */
const VERIFY_STATUS_MAP: Partial<Record<string, PaymentStatus>> = {
  COMPLETED: "paid",
  FAILED: "failed",
  PENDING: "pending",
}

/**
 * The line each answered status carries. No fallback: a status this map does
 * not know has no sentence written for it, and an invented one would be a
 * claim about somebody's money. The payer still gets the title and the
 * reference row, which are true whatever the answer.
 */
const VERIFY_MESSAGE_MAP: Partial<Record<string, string>> = {
  COMPLETED: "Payment verified successfully",
  FAILED: "Payment failed. Please try again.",
  // Bundle 66's sentence, not this map's own: the ruling's copy is what the
  // amber band shows, and the shipped "Payment is still pending
  // confirmation." it replaces is struck.
  PENDING: PAYMENT_PENDING_LINE,
}

/** The one status the payment is still being confirmed under. */
export const VERIFY_API_PENDING = "PENDING"

/**
 * The title where the answer names no fee: while the verify is still in
 * flight, and where the invoice has no fee type to name. Bundle 66 ruling 2
 * strikes it everywhere a fee IS named, and bundle 67 ruling 10
 * (README:1476-1480) takes the missing-reference state off it too — that
 * state now has a title of its own, below.
 */
export const VERIFY_FALLBACK_TITLE = "Payment Verification"

/**
 * The title where the address carries no reference at all, so there is no
 * payment to look up and none to name a fee from — bundle 67 ruling 10
 * (README:1476-1480), which overturns D-36(2)'s "missing reference keeps
 * 'Payment Verification'".
 */
export const VERIFY_NO_REFERENCE_TITLE = "We can't find that payment"

/**
 * A fee name in sentence case — bundle 67 ruling 10 (README:1476-1480),
 * which overturns D-36(2)'s "fee name as stored": the API stores
 * "Acceptance Fee" and the ruling shows the payer "Acceptance fee".
 *
 * Sentence case here is the first character upper and every later word
 * lower, except a word carrying a capital of its own past its first
 * character — "UNILAG", "PGD", "McGregor". Those are proper nouns the
 * registry typed, and lower-casing one would rename somebody's institution
 * in its own fee's name, which is a worse error than a stray capital. So
 * "Acceptance Fee" reads "Acceptance fee" and "UNILAG Acceptance" keeps its
 * UNILAG.
 */
function sentenceCaseFee(name: string): string {
  const cased = name
    .split(" ")
    .map((word, index) =>
      /[A-Z]/.test(word.slice(1)) || index === 0 ? word : word.toLowerCase()
    )
    .join(" ")

  return cased.charAt(0).toUpperCase() + cased.slice(1)
}

/**
 * The verify page's title: "Verifying: {fee name} — {session}" (bundle 66
 * ruling 2, README:1434-1436), with the fee name sentence-cased per bundle
 * 67 ruling 10 (README:1476-1480).
 *
 * With no session — which is the ordinary case for an admission fee, whose
 * invoice, fee type and payer may none of them name one — ruling 10 keeps
 * the title "Verifying: {fee name}" alone, as D-36(2) already had it.
 */
export function verifyTitle(data?: PaymentVerificationResponse): string {
  const fee = data?.fee?.name
  if (!fee) return VERIFY_FALLBACK_TITLE

  const name = sentenceCaseFee(fee)

  return data?.session
    ? `Verifying: ${name} — ${data.session.name}`
    : `Verifying: ${name}`
}

/** While the payment is still being confirmed, the page asks again this often. */
export const VERIFY_POLL_MS = 10_000
/** After VERIFY_POLL_SLOW_AFTER_MS of waiting, this often instead. */
export const VERIFY_POLL_SLOW_MS = 60_000
/** How long the fast cadence lasts before it backs off. */
export const VERIFY_POLL_SLOW_AFTER_MS = 10 * 60 * 1000

/**
 * How long until the verify page asks again, or false to stop asking.
 *
 * It keeps asking only while the payment is still being confirmed, because
 * that is the only state whose copy promises the page updates itself. It
 * stops on a held payment (the decision belongs to a person now, and the API
 * answers a held payment from the database anyway), on any answer the API
 * gives under a status other than PENDING — paid, declined, refunded, or one
 * this portal does not know — and before the first answer has arrived.
 *
 * It is decided from the retained answer alone, never from the query's
 * status: a poll that fails after a pending answer leaves react-query in
 * `status: "error"` with that answer still in `data`, and the payer is still
 * owed the asking the band promises them. Stopping there would strand a
 * payer whose money is in flight behind a page that never asks again — the
 * tab is not refetched on focus either.
 *
 * After ten minutes it slows rather than stopping: the promise is that the
 * page updates itself, and a webhook that is late is still coming.
 */
export function verifyRefetchInterval(
  state: {
    status: "pending" | "error" | "success"
    data?: PaymentVerificationResponse
  },
  elapsedMs: number
): number | false {
  const answer = state.data
  // Nothing has answered yet: the first call is in flight, not a cadence.
  if (answer === undefined) return false
  // `held` first, then the API's own status: a held payment answers PENDING.
  if (answer.held || answer.apiStatus !== VERIFY_API_PENDING) return false

  return elapsedMs >= VERIFY_POLL_SLOW_AFTER_MS
    ? VERIFY_POLL_SLOW_MS
    : VERIFY_POLL_MS
}

async function verifyGatewayPayment(
  reference: string
): Promise<PaymentVerificationResponse> {
  // Body is only consulted for non-GATEWAY (manual) verification — a GATEWAY
  // payment (the only kind this student-facing flow ever creates) is
  // re-checked server-to-server against Credo regardless, so no body is sent.
  const result = await apiClient.post<RealVerifyPaymentResponse>(
    verifyPaymentPath(reference),
    undefined,
    AUTH
  )
  // A hold is read before the status map: the API answers a held payment
  // PENDING, with `held` true beside it, and bundle 66 rules the payer's held
  // copy distinct from pending — mapping the status first would put a held
  // payment behind the amber "this page updates itself" band, which is the
  // bare pending the ruling forbids.
  const held = result.held === true
  /* Read beside `held` and for the same reason: both ride next to a PENDING
     answer rather than being statuses, and both need a sentence of their own
     before the status map gets a say. */
  const unconfirmed = result.unconfirmed === true
  const ourReference = result.reference ?? reference
  const status: VerifyPaymentStatus = held
    ? "held"
    : (VERIFY_STATUS_MAP[result.status] ?? "pending")

  return {
    success: result.status === "COMPLETED",
    status,
    apiStatus: result.status,
    reference,
    amount: Number(result.invoice.amountPaid),
    // No fallback sentence: a status this portal does not know gets no line
    // at all rather than the pending promise, which would tell a payer whose
    // refund has been asked for that their money is being confirmed.
    message: held
      ? heldPayerLine(ourReference)
      : unconfirmed
        ? PAYMENT_UNCONFIRMED_LINE
        : VERIFY_MESSAGE_MAP[result.status],
    ourReference,
    gatewayReference: result.gatewayReference ?? null,
    held,
    /* PRESENT ONLY WHEN TRUE, and that is deliberate rather than tidy. The
       ordinary answer's shape does not change, so nothing downstream that
       compares a whole verify answer has to learn a new key for the case that
       is not happening -- and `false` and absent already mean the same thing
       to every reader, because the field is optional. */
    ...(unconfirmed ? { unconfirmed: true } : {}),
    heldSince: result.heldSince ?? null,
    heldReason: result.heldReason ?? [],
    fee: { name: result.fee?.name ?? null },
    session: result.session ?? null,
    amountMinor: result.amountMinor,
    currency: result.currency,
  }
}

/* ------------------------------------------------------------------ */
/*  Tuition checkout                                                    */
/*                                                                     */
/*  What TuitionPaymentSection.tsx shows the payer and asks the API to */
/*  charge, as plain functions so it is tested without rendering.      */
/* ------------------------------------------------------------------ */

export type TuitionPlan = "full" | "half" | "custom"

/** The tuition fee as the admission fee list gives it, and what is left. */
export interface TuitionTerms {
  /** The fee with its amount as a number, or null when none is listed. */
  fee: FeeItem | null
  /** The fee's amount in naira; null when no tuition fee is listed. */
  total: number | null
  paid: number
  /** What is left of the total; null when the total is not known. */
  remaining: number | null
  /** Half the total, rounded up to the naira: the least a first part may be. */
  minimum: number | null
  /** Something paid and something owed: only the balance can be paid now. */
  partlyPaid: boolean
  /** Whether the half and custom plans are offered. */
  allowInstallments: boolean
}

/** The plan in force, the amount on the pay button and what is sent. */
export interface TuitionCheckout {
  plan: TuitionPlan
  /** The amount the payer is shown; null when only the API knows it. */
  shown: number | null
  /** The initiate body's `amount`: undefined for the whole balance. */
  amount: number | undefined
  valid: boolean
}

/** The three fees the admission fee list carries, as the API slugs them. */
export type AdmissionFeeSlug =
  | "application-fee"
  | "acceptance-fee"
  | "tuition-fee"

// GET /fees/admission-schedule names each fee by Laravel's Str::slug of
// its name, "tuition-fee"; the admission spec wrote "tuition_fee". Both forms
// are read as the same fee.
const hyphenated = (slug: string) =>
  String(slug).replace(/_/g, "-").toLowerCase()

/** Kobo to the naira. Every amount the API compares is compared in these. */
const MINOR_UNITS = 100

/**
 * A naira amount in minor units, as the API reads one
 * (PaymentService::minorUnits). The fee list sends decimal strings, so a fee
 * carrying kobo is only ever exact once it is counted this way.
 */
const minorUnits = (naira: number) => Math.round(naira * MINOR_UNITS)

/**
 * A fee off the admission fee list, the one lookup all three admission
 * payment sections read. Its amount comes as a decimal string ("195000.00")
 * and is read as a number, so what a section renders is always a number.
 *
 * Null when the institution lists no such fee, or lists one whose amount
 * cannot be read: nothing stands in for it — the section renders "—" and the
 * API refuses the checkout (FEE_NOT_CONFIGURED) unless the payer already
 * holds an invoice.
 */
export function feeBySlug(
  schedule: FeeSchedule,
  slug: AdmissionFeeSlug
): FeeItem | null {
  // First match wins.
  const listed = schedule.fees.find((f) => hyphenated(f.slug) === slug)

  return listed === undefined ? null : priced(listed)
}

/**
 * A listed fee as a renderable one, or null when its amount cannot be read.
 *
 * ===================================================================
 * `Number()` IS NOT THE GUARD. IT WAS, AND IT LET TWO VALUES THROUGH.
 * ===================================================================
 * This was `Number(listed.amount)` behind `!Number.isFinite(amount)`, and the
 * docblock above — and the API's own, which cited it — claimed that dropped a
 * fee "whose amount is not a finite number". It dropped `"TBC"`, which is the
 * only case the suite pinned. It did NOT drop the two values that actually
 * reach this code:
 *
 *   Number(null) === 0   and   Number("") === 0,
 *
 * and `0` is perfectly finite. So an unpriced fee arrived as `{amount: 0}`,
 * `naira(0)` is "₦0" (it answers "—" only on a strict `=== null`), and the
 * acceptance section rendered "Pay ₦0 Now". The API deliberately sends null
 * rather than "0.00" for a rule-priced fee — its comment is "'0.00' reads
 * perfectly well and is a lie" — and this function then told the applicant
 * the fee was free anyway. Both halves were trying to prevent the same lie
 * and between them produced it.
 *
 * So the emptiness test comes FIRST and is about the value, not its cast: a
 * missing price is null, undefined or blank, and none of those is a number to
 * be checked for finiteness. `Number.isFinite` still runs afterwards, for
 * "TBC" and for an out-of-range literal.
 *
 * Zero itself stays legal. A fee a school really has set to 0.00 is free, is
 * sent as "0.00" rather than null, and should render ₦0 — the defect was
 * never that ₦0 is unprintable, it was that ABSENT became ₦0.
 */
function priced(listed: ListedFee): FeeItem | null {
  const raw = listed.amount

  if (raw === null || raw === undefined || String(raw).trim() === "") {
    return null
  }

  const amount = Number(raw)

  return Number.isFinite(amount) ? { ...listed, amount } : null
}

/**
 * The tuition fee off the admission fee list, and what is left of it. No
 * listed fee means no known total, and nothing stands in for it.
 */
export function tuitionTerms(
  schedule: FeeSchedule,
  paid: number,
  own?: TuitionInvoiceTerms | null
): TuitionTerms {
  // The payer's own invoice decides, where they hold one: the admission fee
  // list is scoped to neither their session nor their programme (the portal
  // passes no sessionId), while the API invoices the fee whose session
  // matches them (PaymentService::createInvoiceForFeeType), so with more than
  // one active Tuition Fee a fee-list lookup can price another fee than the
  // one they are charged against. The listed fee is still read, for the
  // currency and the card's shape, but what it says about the fee is
  // replaced by the invoice's own wherever the two can disagree.
  const listed = feeBySlug(schedule, "tuition-fee")
  // Whether the two are the same fee at all, by id: both sides select on the
  // exact name "Tuition Fee", so the name never tells them apart. Where they
  // are not the same fee, the listed description is not true of the amount
  // printed beside it (FeeInfoCard prints name, description and amount
  // together), so nothing stands in for it rather than describing fee A
  // above fee B's price. The name is kept: it is provably the same string.
  const sameFee =
    own?.fee_type_id == null ||
    listed === null ||
    String(own.fee_type_id) === String(listed.id)
  const totalMinor =
    own == null
      ? listed === null
        ? null
        : minorUnits(listed.amount)
      : own.amount_minor
  const total = totalMinor === null ? null : totalMinor / MINOR_UNITS
  const fee =
    own == null || listed === null || total === null
      ? listed
      : {
          ...listed,
          amount: total,
          description: sameFee ? listed.description : undefined,
        }
  // Counted in minor units too, so what is left is exact to the kobo rather
  // than whatever subtracting two naira floats leaves behind.
  const settledMinor = own == null ? minorUnits(paid) : own.amount_paid_minor
  const settled = settledMinor / MINOR_UNITS
  const remaining =
    totalMinor === null ? null : (totalMinor - settledMinor) / MINOR_UNITS
  // Half the fee to the kobo, exactly as the API computes the least it will
  // accept (PaymentService::requireHalfOrTheBalance rounds up on minor
  // units). Rounded up in naira instead, the figure the button states and
  // sends drifts above the server's rule for any fee carrying kobo.
  const minimumMinor = totalMinor === null ? null : Math.ceil(totalMinor / 2)

  return {
    fee,
    total,
    paid: settled,
    remaining,
    minimum: minimumMinor === null ? null : minimumMinor / MINOR_UNITS,
    partlyPaid: settledMinor > 0 && (remaining === null || remaining > 0),
    allowInstallments:
      own == null
        ? listed !== null && listed.allowInstallments === true
        : own.allowInstallments,
  }
}

/**
 * What the chosen plan charges. The half and custom plans are in force only
 * where the fee allows installments and nothing is paid yet; otherwise the
 * whole balance is. The whole balance is sent with no `amount`, so the API
 * charges what the invoice says is outstanding, not a figure worked out here
 * from the fee list.
 */
export function tuitionCheckout(
  terms: TuitionTerms,
  selected: TuitionPlan,
  custom: number
): TuitionCheckout {
  const { remaining, minimum } = terms
  const plan =
    terms.allowInstallments && !terms.partlyPaid ? selected : ("full" as const)

  switch (plan) {
    case "full":
      return {
        plan,
        shown: remaining,
        amount: undefined,
        valid: remaining === null || remaining > 0,
      }
    case "half":
      return {
        plan,
        shown: minimum,
        amount: minimum ?? undefined,
        valid: minimum !== null && remaining !== null && minimum <= remaining,
      }
    case "custom":
      return {
        plan,
        shown: custom,
        amount: custom,
        valid:
          minimum !== null &&
          remaining !== null &&
          custom >= minimum &&
          custom <= remaining,
      }
  }
}

/** The refusal code the API raises for a fee its institution has not set up. */
const FEE_NOT_CONFIGURED = "FEE_NOT_CONFIGURED"

/**
 * What the payer is told when the fee itself was never set up — bundle 67
 * ruling 12 (README:1484-1485), which overturns D-35's "FEE_NOT_CONFIGURED
 * shows the shipped generic payment-failure line". It is not a failure the
 * payer can retry out of (bundle 68: an unset fee refuses to charge), and
 * the line says so: the registry has been told, and no money moved.
 */
export const FEE_NOT_CONFIGURED_PAYER_LINE =
  "This fee isn't set up for your programme yet — your registry has been told. Nothing was charged."

/**
 * The line the payer sees when an admission checkout could not be started.
 *
 * Not tuition-only: all three admission initiates — application, acceptance
 * and tuition — go through one backend wrapper, and it is the only caller of
 * the refusal (PaymentService::initiateForFeeType(), qhub_backend_api
 * app/Modules/Fee/Services/PaymentService.php:584), so all three can be
 * refused 422 FEE_NOT_CONFIGURED and all three owe the payer ruling 12's own
 * sentence for it. Every other refusal keeps the sections' shipped line,
 * because nothing else is known well enough to say more. The API's own
 * message is written for the institution and is never shown to the payer
 * either way.
 */
export function initiateFailureLine(error: unknown): string {
  if (errorCode(error) === FEE_NOT_CONFIGURED)
    return FEE_NOT_CONFIGURED_PAYER_LINE

  return "Failed to initiate payment. Please try again."
}

/* ------------------------------------------------------------------ */
/*  MOCK DATA — dev-only fixtures, see devSimulate*()/devResetAll() below   */
/* ------------------------------------------------------------------ */

let mockStudent: AdmissionStudent = {
  id: "std-001",
  name: "Chukwuemeka Okonkwo",
  email: "c.okonkwo@students.unilag.edu.ng",
  department: "Computer Science",
  faculty: "Science",
  application_payment_status: "unpaid",
  application_status: "not_started",
  admission_status: "pending",
  acceptance_payment_status: "unpaid",
  tuition_payment_status: "unpaid",
  tuition_amount_paid: 0,
  tuition_terms: null,
  has_applied: false,
  is_admitted: false,
  session: "2025/2026",
  offer_expiry_date: null,
}

/* ------------------------------------------------------------------ */
/*  Public API                                                          */
/* ------------------------------------------------------------------ */

export const admissionService = {
  /* ---------- Fees ---------- */
  async fetchFees(): Promise<FeeSchedule> {
    /*
     * GET /fees/admission-schedule, NOT /fees/types?scope=admission.
     *
     * The old call could never succeed from this surface.
     * `FeeTypeController::index()` opens with `requireStaff()`, whose first
     * check is the self-scope `abort_if` — and `SelfScope::SELF_SCOPED_ROLES`
     * is `student`, `applicant`, `alumni`. So an applicant was refused 403
     * for BEING an applicant, the fee amounts were never read, and every
     * figure on the admission hub rendered "—". That staff gate is correct
     * (B191 §25: `/fees/types` serializes `amount` on EVERY fee, Qverse Plus
     * included), and `index()`'s docblock named the fix: "If an
     * applicant-facing caller turns up, it needs its own route rather than a
     * hole in this one."
     *
     * The new route is that. Authenticated-only, the same three fees active
     * only, and a NARROW projection — no commission, split, owner or
     * destination — so what it withholds is the shape of the reply rather
     * than a filter someone has to remember.
     *
     * Still {session, fees[]} directly, with no data envelope, so this read
     * is unchanged on the way back. `fees[].slug` is Laravel's `Str::slug` of
     * the fee name, which is what `feeBySlug()` keys on.
     */
    return apiClient.get<FeeSchedule>("/fees/admission-schedule", AUTH)
  },

  /* ---------- Student Data ---------- */
  async fetchStudentAdmission(): Promise<AdmissionStudent> {
    // Real API: GET /admission/student — Bruno: admission/Admission - Student Aggregate.bru
    // Student Admission Progress spec §3. Composed server-side and answered in
    // a data envelope (AdmissionController::studentAggregate), which apiClient
    // does not unwrap: read through it here, as /admissions/my is read below.
    // Left wrapped, every payment status and tuition_amount_paid the sections
    // and the step derivation read would be undefined.
    const { data } = await apiClient.get<{ data: AdmissionStudent }>(
      "/admission/student",
      AUTH
    )
    return data
  },

  /* ---------- Initiate Application Payment ---------- */
  async initiateApplicationPayment(): Promise<PaymentInitiationResponse> {
    // Real API: POST /fees/payments/application/initiate — Bruno: fee/Payments - Initiate Application.bru
    return apiClient.post<PaymentInitiationResponse>(
      "/fees/payments/application/initiate",
      { method: "GATEWAY", callbackUrl: admissionCallbackUrl() },
      AUTH
    )
  },

  /* ---------- Verify an Admission Payment (any fee type) ---------- */
  async verifyPayment(reference: string): Promise<PaymentVerificationResponse> {
    // Real API: POST /fees/payments/verify/:reference — Bruno: fee/Payments - Verify.bru
    return verifyGatewayPayment(reference)
  },

  /* ---------- Initiate Acceptance Fee Payment ---------- */
  async initiateAcceptanceFeePayment(): Promise<PaymentInitiationResponse> {
    // Real API: POST /fees/payments/acceptance/initiate — Bruno: fee/Payments - Initiate Acceptance.bru
    return apiClient.post<PaymentInitiationResponse>(
      "/fees/payments/acceptance/initiate",
      { method: "GATEWAY", callbackUrl: admissionCallbackUrl() },
      AUTH
    )
  },

  /* ---------- Initiate Tuition Payment ---------- */
  async initiateTuitionPayment(
    amount?: number
  ): Promise<PaymentInitiationResponse> {
    // Real API: POST /fees/payments/tuition/initiate — Bruno: fee/Payments - Initiate Tuition.bru
    // `amount` is the installment the payer chose, in naira. The API takes it
    // only where the tuition fee allows installments and refuses anything
    // else. Left out, the API charges the invoice's whole outstanding balance,
    // which is what the full plan and a balance payment ask for: the fee list
    // this portal reads cannot know that balance, so it never sends one.
    return apiClient.post<PaymentInitiationResponse>(
      "/fees/payments/tuition/initiate",
      {
        method: "GATEWAY",
        ...(amount === undefined ? {} : { amount }),
        callbackUrl: admissionCallbackUrl(),
      },
      AUTH
    )
  },

  /* ---------- Dev-only: Simulate status changes ---------- */
  async devSimulateAppPaymentPaid(): Promise<AdmissionStudent> {
    await delay(500)
    mockStudent = {
      ...mockStudent,
      application_payment_status: "paid",
    }
    return { ...mockStudent }
  },

  async devSimulateApplied(): Promise<AdmissionStudent> {
    await delay(500)
    mockStudent = {
      ...mockStudent,
      has_applied: true,
      application_status: "submitted",
    }
    return { ...mockStudent }
  },

  async devSimulateAdmissionOffered(): Promise<AdmissionStudent> {
    await delay(500)
    // Set expiry to 14 days from now
    const expiry = new Date()
    expiry.setDate(expiry.getDate() + 14)
    mockStudent = {
      ...mockStudent,
      admission_status: "offered",
      is_admitted: true,
      offer_expiry_date: expiry.toISOString(),
    }
    return { ...mockStudent }
  },

  async devSimulateAdmissionAccepted(): Promise<AdmissionStudent> {
    await delay(500)
    mockStudent = {
      ...mockStudent,
      admission_status: "accepted",
      acceptance_payment_status: "paid",
    }
    return { ...mockStudent }
  },

  async devSimulateTuitionPaid(): Promise<AdmissionStudent> {
    await delay(500)
    mockStudent = {
      ...mockStudent,
      tuition_payment_status: "paid",
      tuition_amount_paid: 195_000,
    }
    return { ...mockStudent }
  },

  /* ---------- Accept Admission ---------- */
  async acceptAdmission(): Promise<AdmissionStudent> {
    // Real API: PATCH /admissions/:id/accept — admission_README.md "Admissions" table
    // (Bruno: admission/Admissions - Accept.bru). Same admissionId-resolution pattern
    // as declineAdmission() below. On success the backend auto-creates the applicant's
    // acceptance-fee invoice, so a fresh fetchStudentAdmission() picks that up too.
    const { data: admission } = await apiClient.get<{
      data: { id: number }
    }>("/admissions/my", AUTH)
    await apiClient.patch<{ data: unknown }>(
      `/admissions/${admission.id}/accept`,
      undefined,
      AUTH
    )
    return admissionService.fetchStudentAdmission()
  },

  /* ---------- Decline Admission ---------- */
  async declineAdmission(): Promise<AdmissionStudent> {
    // Real API: PATCH /admissions/:id/decline — admission_README.md "Admissions" table,
    // already a full match (Student Admission Progress spec §6) — the only reason this
    // couldn't be called before was not knowing the applicant's own admissionId, which
    // GET /admissions/my (Bruno: admission/Admissions - My.bru) now resolves.
    const { data: admission } = await apiClient.get<{
      data: { id: number }
    }>("/admissions/my", AUTH)
    await apiClient.patch<{ data: unknown }>(
      `/admissions/${admission.id}/decline`,
      undefined,
      AUTH
    )
    return admissionService.fetchStudentAdmission()
  },

  /* ---------- Dev-only: Simulate Declined ---------- */
  async devSimulateDeclined(): Promise<AdmissionStudent> {
    await delay(500)
    mockStudent = {
      ...mockStudent,
      admission_status: "declined",
      is_admitted: false,
      offer_expiry_date: null,
    }
    return { ...mockStudent }
  },

  /* ---------- Dev-only: Simulate Expired ---------- */
  async devSimulateExpired(): Promise<AdmissionStudent> {
    await delay(500)
    mockStudent = {
      ...mockStudent,
      admission_status: "expired",
      is_admitted: false,
      offer_expiry_date: new Date(Date.now() - 86400000).toISOString(), // yesterday
    }
    return { ...mockStudent }
  },

  async devResetAll(): Promise<AdmissionStudent> {
    await delay(300)
    mockStudent = {
      id: "std-001",
      name: "Chukwuemeka Okonkwo",
      email: "c.okonkwo@students.unilag.edu.ng",
      department: "Computer Science",
      faculty: "Science",
      application_payment_status: "unpaid",
      application_status: "not_started",
      admission_status: "pending",
      acceptance_payment_status: "unpaid",
      tuition_payment_status: "unpaid",
      tuition_amount_paid: 0,
      tuition_terms: null,
      has_applied: false,
      is_admitted: false,
      session: "2025/2026",
      offer_expiry_date: null,
    }
    return { ...mockStudent }
  },
}

export const admissionKeys = {
  all: ["admission"] as const,
  fees: () => [...admissionKeys.all, "fees"] as const,
  student: () => [...admissionKeys.all, "student"] as const,
  verifyPayment: (reference: string) =>
    [...admissionKeys.all, "verify", reference] as const,
}

export const admissionQueryOptions = {
  fees: () =>
    createApiQueryOptions({
      queryKey: admissionKeys.fees(),
      queryFn: admissionService.fetchFees,
    }),

  student: () =>
    createApiQueryOptions({
      queryKey: admissionKeys.student(),
      queryFn: admissionService.fetchStudentAdmission,
    }),

  verifyPayment: (reference: string) =>
    createApiQueryOptions({
      queryKey: admissionKeys.verifyPayment(reference),
      queryFn: () => admissionService.verifyPayment(reference),
    }),
}

export const admissionMutationOptions = {
  initiateApplicationPayment: () =>
    createApiMutationOptions<PaymentInitiationResponse, void>({
      mutationKey: [
        ...admissionKeys.all,
        "payments",
        "application",
        "initiate",
      ],
      mutationFn: () => admissionService.initiateApplicationPayment(),
    }),

  initiateAcceptanceFeePayment: () =>
    createApiMutationOptions<PaymentInitiationResponse, void>({
      mutationKey: [...admissionKeys.all, "payments", "acceptance", "initiate"],
      mutationFn: () => admissionService.initiateAcceptanceFeePayment(),
    }),

  initiateTuitionPayment: () =>
    createApiMutationOptions<PaymentInitiationResponse, number | undefined>({
      mutationKey: [...admissionKeys.all, "payments", "tuition", "initiate"],
      mutationFn: admissionService.initiateTuitionPayment,
    }),

  simulateAppPaymentPaid: () =>
    createApiMutationOptions<AdmissionStudent, void>({
      mutationKey: [...admissionKeys.all, "dev", "app-paid"],
      mutationFn: () => admissionService.devSimulateAppPaymentPaid(),
    }),

  simulateApplied: () =>
    createApiMutationOptions<AdmissionStudent, void>({
      mutationKey: [...admissionKeys.all, "dev", "applied"],
      mutationFn: () => admissionService.devSimulateApplied(),
    }),

  simulateOffered: () =>
    createApiMutationOptions<AdmissionStudent, void>({
      mutationKey: [...admissionKeys.all, "dev", "offered"],
      mutationFn: () => admissionService.devSimulateAdmissionOffered(),
    }),

  simulateAccepted: () =>
    createApiMutationOptions<AdmissionStudent, void>({
      mutationKey: [...admissionKeys.all, "dev", "accepted"],
      mutationFn: () => admissionService.devSimulateAdmissionAccepted(),
    }),

  simulateDeclined: () =>
    createApiMutationOptions<AdmissionStudent, void>({
      mutationKey: [...admissionKeys.all, "dev", "declined"],
      mutationFn: () => admissionService.devSimulateDeclined(),
    }),

  simulateExpired: () =>
    createApiMutationOptions<AdmissionStudent, void>({
      mutationKey: [...admissionKeys.all, "dev", "expired"],
      mutationFn: () => admissionService.devSimulateExpired(),
    }),

  acceptAdmission: () =>
    createApiMutationOptions<AdmissionStudent, void>({
      mutationKey: [...admissionKeys.all, "accept"],
      mutationFn: () => admissionService.acceptAdmission(),
    }),

  declineAdmission: () =>
    createApiMutationOptions<AdmissionStudent, void>({
      mutationKey: [...admissionKeys.all, "decline"],
      mutationFn: () => admissionService.declineAdmission(),
    }),

  simulateTuitionPaid: () =>
    createApiMutationOptions<AdmissionStudent, void>({
      mutationKey: [...admissionKeys.all, "dev", "tuition-paid"],
      mutationFn: () => admissionService.devSimulateTuitionPaid(),
    }),

  resetAll: () =>
    createApiMutationOptions<AdmissionStudent, void>({
      mutationKey: [...admissionKeys.all, "dev", "reset"],
      mutationFn: () => admissionService.devResetAll(),
    }),
}
