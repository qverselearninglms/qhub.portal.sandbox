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

import apiClient, {
  createApiMutationOptions,
  createApiQueryOptions,
} from "@/lib/clients/apiClient"
import {
  ADMISSION_CALLBACK_PATH,
  browserCallbackUrl,
  verifyPaymentPath,
} from "@/lib/payment-callback"
import type {
  AdmissionStudent,
  FeeItem,
  FeeSchedule,
  PaymentInitiationResponse,
  PaymentVerificationResponse,
  PaymentStatus,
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
  status: "COMPLETED" | "FAILED" | "PENDING"
  invoice: {
    id: number
    amountPaid: string
    status: "PENDING" | "PARTIALLY_PAID" | "PAID" | "OVERDUE"
  }
}

const VERIFY_STATUS_MAP: Record<
  RealVerifyPaymentResponse["status"],
  PaymentStatus
> = {
  COMPLETED: "paid",
  FAILED: "failed",
  PENDING: "pending",
}

const VERIFY_MESSAGE_MAP: Record<RealVerifyPaymentResponse["status"], string> =
  {
    COMPLETED: "Payment verified successfully",
    FAILED: "Payment failed. Please try again.",
    PENDING: "Payment is still pending confirmation.",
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
  return {
    success: result.status === "COMPLETED",
    status: VERIFY_STATUS_MAP[result.status],
    reference,
    amount: Number(result.invoice.amountPaid),
    message: VERIFY_MESSAGE_MAP[result.status],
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

// GET /fees/types?scope=admission names each fee by Laravel's Str::slug of
// its name, "tuition-fee"; the admission spec wrote "tuition_fee". Both forms
// are read as the same fee.
const hyphenated = (slug: string) =>
  String(slug).replace(/_/g, "-").toLowerCase()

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
  const amount = listed === undefined ? NaN : Number(listed.amount)

  return listed === undefined || !Number.isFinite(amount)
    ? null
    : { ...listed, amount }
}

/**
 * The tuition fee off the admission fee list, and what is left of it. No
 * listed fee means no known total, and nothing stands in for it.
 */
export function tuitionTerms(
  schedule: FeeSchedule,
  paid: number
): TuitionTerms {
  // The fee list is not scoped to the payer's session or program (the portal
  // passes no sessionId), while the API invoices the fee whose session
  // matches the payer. With more than one active Tuition Fee, the total and
  // allowInstallments read here can belong to another fee than the invoice's;
  // the API still checks half/custom against the invoice. To be replaced by
  // the payer's own invoice terms from the API.
  const fee = feeBySlug(schedule, "tuition-fee")
  const total = fee === null ? null : fee.amount
  const remaining = total === null ? null : total - paid

  return {
    fee,
    total,
    paid,
    remaining,
    minimum: total === null ? null : Math.ceil(total / 2),
    partlyPaid: paid > 0 && (remaining === null || remaining > 0),
    allowInstallments: fee !== null && fee.allowInstallments === true,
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

/**
 * The line the payer sees when a tuition checkout could not be started: the
 * section's shipped one, for every refusal. A fee the institution has not set
 * up (422 FEE_NOT_CONFIGURED) included — D-35 rules that refusal shows this
 * same shipped line, so nothing here is pending. The API's own message is
 * written for the institution and is never shown to the payer.
 */
export function tuitionInitiateFailureLine(_error: unknown): string {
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
    // Real API: GET /fees/types?scope=admission — Bruno: fee/Fee Types - List (Admission Scope).bru
    // Student Admission Progress spec §2. Returns {session, fees[]} directly (no data envelope).
    return apiClient.get<FeeSchedule>("/fees/types", {
      ...AUTH,
      params: { scope: "admission" },
    })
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
