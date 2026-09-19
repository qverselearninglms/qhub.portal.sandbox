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
    // Student Admission Progress spec §3. Composed server-side; returns AdmissionStudent directly.
    return apiClient.get<AdmissionStudent>("/admission/student", AUTH)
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
    amount: number
  ): Promise<PaymentInitiationResponse> {
    // Real API: POST /fees/payments/tuition/initiate — Bruno: fee/Payments - Initiate Tuition.bru
    // The bruno example body only shows {method: "GATEWAY"} (Tuition Fee has no
    // partial-payment example there) — `amount` is sent defensively so the
    // frontend's half/custom installment plan (TuitionPaymentSection.tsx) has a
    // chance of working; if the backend's DTO doesn't accept it yet, it should
    // either start accepting it or this needs a follow-up spec update.
    return apiClient.post<PaymentInitiationResponse>(
      "/fees/payments/tuition/initiate",
      { method: "GATEWAY", amount, callbackUrl: admissionCallbackUrl() },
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
    createApiMutationOptions<PaymentInitiationResponse, number>({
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
