import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The admission payments' gateway calls.
 *
 * Each initiate names the admission callback page on this portal's origin,
 * so Credo returns the payer to verify-payments/page.tsx. That page verifies
 * every fee type through one call on the reference alone — Credo's callback
 * carries its transRef and no documented amount — and shows what the API
 * answered.
 */
const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get, post },
  createApiQueryOptions: <T>(options: T) => options,
  createApiMutationOptions: <T>(options: T) => options,
}))

import {
  admissionKeys,
  admissionQueryOptions,
  admissionService,
  feeBySlug,
  tuitionCheckout,
  tuitionInitiateFailureLine,
  tuitionTerms,
} from "./admissionService"
import type { AdmissionStudent, FeeItem, FeeSchedule } from "../types/admission"

const AUTH = { access_token: true }
const CALLBACK = "https://unilag.qhub.ng/verify-payments"

describe("the admission initiate calls", () => {
  beforeEach(() => {
    post.mockReset()
    post.mockResolvedValue({
      success: true,
      reference: "PAY-2026-000001",
      gateway_url: "https://pay.credodemo.com/abc",
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  const atPortal = () =>
    vi.stubGlobal("window", { location: { origin: "https://unilag.qhub.ng" } })

  it("the application fee names the admission callback page", async () => {
    atPortal()

    await admissionService.initiateApplicationPayment()

    expect(post).toHaveBeenCalledWith(
      "/fees/payments/application/initiate",
      { method: "GATEWAY", callbackUrl: CALLBACK },
      AUTH
    )
  })

  it("the acceptance fee names the admission callback page", async () => {
    atPortal()

    await admissionService.initiateAcceptanceFeePayment()

    expect(post).toHaveBeenCalledWith(
      "/fees/payments/acceptance/initiate",
      { method: "GATEWAY", callbackUrl: CALLBACK },
      AUTH
    )
  })

  it("tuition names the admission callback page and keeps its amount", async () => {
    atPortal()

    await admissionService.initiateTuitionPayment(97500)

    expect(post).toHaveBeenCalledWith(
      "/fees/payments/tuition/initiate",
      { method: "GATEWAY", amount: 97500, callbackUrl: CALLBACK },
      AUTH
    )
  })

  it("the whole balance sends no amount: the API charges the invoice's", async () => {
    atPortal()

    await admissionService.initiateTuitionPayment()
    await admissionService.initiateTuitionPayment(undefined)

    for (const [, body] of post.mock.calls) {
      expect(body).toEqual({ method: "GATEWAY", callbackUrl: CALLBACK })
      expect(Object.keys(body)).not.toContain("amount")
    }
  })

  it("leaves callbackUrl out when there is no browser origin", async () => {
    await admissionService.initiateApplicationPayment()
    await admissionService.initiateTuitionPayment(97500)

    expect(JSON.parse(JSON.stringify(post.mock.calls[0][1]))).toEqual({
      method: "GATEWAY",
    })
    expect(JSON.parse(JSON.stringify(post.mock.calls[1][1]))).toEqual({
      method: "GATEWAY",
      amount: 97500,
    })
  })

  it("answers with the fields the payment sections read, unrenamed", async () => {
    atPortal()

    await expect(
      admissionService.initiateApplicationPayment()
    ).resolves.toEqual({
      success: true,
      reference: "PAY-2026-000001",
      gateway_url: "https://pay.credodemo.com/abc",
    })
  })
})

describe("admissionService.verifyPayment", () => {
  beforeEach(() => post.mockReset())

  it("verifies Credo's transRef, and shows what the API answered", async () => {
    post.mockResolvedValue({
      paymentId: 9,
      status: "COMPLETED",
      invoice: { id: 4, amountPaid: 10000, status: "PAID" },
    })

    await expect(admissionService.verifyPayment("vs_abc123")).resolves.toEqual({
      success: true,
      status: "paid",
      reference: "vs_abc123",
      amount: 10000,
      message: "Payment verified successfully",
    })
    expect(post).toHaveBeenCalledWith(
      "/fees/payments/verify/vs_abc123",
      undefined,
      AUTH
    )
  })

  it("verifies our own reference the same way", async () => {
    post.mockResolvedValue({
      paymentId: 9,
      status: "PENDING",
      invoice: { id: 4, amountPaid: "0.00", status: "PENDING" },
    })

    await expect(
      admissionService.verifyPayment("PAY-2026-000001")
    ).resolves.toMatchObject({ success: false, status: "pending", amount: 0 })
    expect(post).toHaveBeenCalledWith(
      "/fees/payments/verify/PAY-2026-000001",
      undefined,
      AUTH
    )
  })

  it("sends a crafted reference as one encoded path segment", async () => {
    post.mockResolvedValue({
      paymentId: 9,
      status: "PENDING",
      invoice: { id: 4, amountPaid: "0.00", status: "PENDING" },
    })

    await admissionService.verifyPayment("../../invoices/resolve")

    expect(post).toHaveBeenCalledWith(
      "/fees/payments/verify/..%2F..%2Finvoices%2Fresolve",
      undefined,
      AUTH
    )
  })

  it("is one query per reference, whatever the fee type", () => {
    const options = admissionQueryOptions.verifyPayment("vs_abc123")

    expect(options.queryKey).toEqual(admissionKeys.verifyPayment("vs_abc123"))
    expect(admissionKeys.verifyPayment("vs_abc123")).toEqual([
      "admission",
      "verify",
      "vs_abc123",
    ])
  })
})

/**
 * What the tuition section shows and asks the API to charge
 * (TuitionPaymentSection.tsx). The fee list names the tuition fee by
 * Laravel's Str::slug of its name and sends its amount as a decimal string,
 * with whether it allows installments.
 */
const tuition = (fee: Partial<Record<string, unknown>> = {}): FeeItem =>
  ({
    id: "3",
    name: "Tuition Fee",
    slug: "tuition-fee",
    amount: "195000.00",
    currency: "NGN",
    allowInstallments: true,
    ...fee,
  }) as unknown as FeeItem

/** The application and acceptance fees as the same list gives them. */
const admissionFee = (fee: Partial<Record<string, unknown>>): FeeItem =>
  ({
    id: "1",
    name: "Application Fee",
    slug: "application-fee",
    amount: "10000.00",
    currency: "NGN",
    ...fee,
  }) as unknown as FeeItem

const schedule = (...fees: FeeItem[]): FeeSchedule => ({
  session: "2026/2027",
  fees,
})

/**
 * The one fee lookup all three admission payment sections read. The API slugs
 * every fee with Laravel's Str::slug of its name, so the hyphen form is what
 * arrives; the amount arrives as a decimal string.
 */
describe("feeBySlug", () => {
  const fees = schedule(
    admissionFee({}),
    admissionFee({
      id: "2",
      name: "Acceptance Fee",
      slug: "acceptance-fee",
      amount: "30000.00",
    }),
    tuition()
  )

  it("finds the fee by the hyphen slug the API sends", () => {
    expect(feeBySlug(fees, "application-fee")).toMatchObject({
      name: "Application Fee",
    })
    expect(feeBySlug(fees, "acceptance-fee")).toMatchObject({
      name: "Acceptance Fee",
    })
    expect(feeBySlug(fees, "tuition-fee")).toMatchObject({
      name: "Tuition Fee",
    })
  })

  it("reads the decimal-string amount as a number, so it renders as money", () => {
    const fee = feeBySlug(fees, "application-fee")

    expect(fee?.amount).toBe(10000)
    expect(typeof fee?.amount).toBe("number")
    // What FeeInfoCard prints: never the raw "10000.00".
    expect(fee?.amount.toLocaleString()).toBe("10,000")
  })

  it("keeps the rest of the fee as listed", () => {
    expect(feeBySlug(fees, "tuition-fee")).toMatchObject({
      slug: "tuition-fee",
      currency: "NGN",
      allowInstallments: true,
    })
  })

  it("reads the spec's underscore slug as the same fee", () => {
    expect(
      feeBySlug(
        schedule(admissionFee({ slug: "application_fee" })),
        "application-fee"
      )
    ).toMatchObject({ amount: 10000 })
  })

  it("has no fee where the institution lists none, and none stands in", () => {
    expect(feeBySlug(schedule(), "application-fee")).toBeNull()
    expect(feeBySlug(fees, "acceptance-fee")).not.toBeNull()
    expect(
      feeBySlug(
        schedule(admissionFee({ slug: "acceptance-fee" })),
        "application-fee"
      )
    ).toBeNull()
  })

  it("has no fee where the listed amount cannot be read", () => {
    expect(
      feeBySlug(schedule(admissionFee({ amount: "TBC" })), "application-fee")
    ).toBeNull()
  })
})

describe("tuitionTerms", () => {
  it("reads the tuition fee the API lists, its amount as a number", () => {
    const terms = tuitionTerms(schedule(tuition()), 0)

    expect(terms).toMatchObject({
      total: 195000,
      remaining: 195000,
      minimum: 97500,
      partlyPaid: false,
      allowInstallments: true,
    })
    expect(terms.fee).toMatchObject({ name: "Tuition Fee", amount: 195000 })
  })

  it("reads the configured amount, whatever it is", () => {
    const terms = tuitionTerms(schedule(tuition({ amount: "250000.50" })), 0)

    expect(terms).toMatchObject({ total: 250000.5, minimum: 125001 })
  })

  it("takes installments only from the fee", () => {
    expect(
      tuitionTerms(schedule(tuition({ allowInstallments: false })), 0)
        .allowInstallments
    ).toBe(false)
    expect(
      tuitionTerms(schedule(tuition({ allowInstallments: undefined })), 0)
        .allowInstallments
    ).toBe(false)
  })

  it("puts no amount in for a tuition fee the institution has not listed", () => {
    const terms = tuitionTerms(schedule(), 0)

    expect(terms).toEqual({
      fee: null,
      total: null,
      paid: 0,
      remaining: null,
      minimum: null,
      partlyPaid: false,
      allowInstallments: false,
    })
  })

  it("knows a part-paid tuition by what is left", () => {
    expect(tuitionTerms(schedule(tuition()), 100000)).toMatchObject({
      remaining: 95000,
      partlyPaid: true,
    })
    expect(tuitionTerms(schedule(tuition()), 195000).partlyPaid).toBe(false)
  })
})

describe("tuitionCheckout", () => {
  const installments = tuitionTerms(schedule(tuition()), 0)
  const whole = tuitionTerms(schedule(tuition({ allowInstallments: false })), 0)
  afterEach(() => vi.unstubAllGlobals())

  it("sends the chosen installment where the fee allows installments", async () => {
    vi.stubGlobal("window", { location: { origin: "https://unilag.qhub.ng" } })
    post.mockReset()
    post.mockResolvedValue({ success: true, reference: "r", gateway_url: "u" })

    const half = tuitionCheckout(installments, "half", 0)
    expect(half).toEqual({
      plan: "half",
      shown: 97500,
      amount: 97500,
      valid: true,
    })

    await admissionService.initiateTuitionPayment(half.amount)
    expect(post).toHaveBeenCalledWith(
      "/fees/payments/tuition/initiate",
      { method: "GATEWAY", amount: 97500, callbackUrl: CALLBACK },
      AUTH
    )
  })

  it("sends a custom amount from half the fee up to the balance", () => {
    expect(tuitionCheckout(installments, "custom", 120000)).toEqual({
      plan: "custom",
      shown: 120000,
      amount: 120000,
      valid: true,
    })
    expect(tuitionCheckout(installments, "custom", 97499).valid).toBe(false)
    expect(tuitionCheckout(installments, "custom", 195001).valid).toBe(false)
  })

  it("the full plan sends no amount and shows the whole fee", () => {
    expect(tuitionCheckout(installments, "full", 0)).toEqual({
      plan: "full",
      shown: 195000,
      amount: undefined,
      valid: true,
    })
  })

  it("never sends half or custom where the fee does not allow installments", () => {
    for (const selected of ["half", "custom"] as const) {
      expect(tuitionCheckout(whole, selected, 120000)).toEqual({
        plan: "full",
        shown: 195000,
        amount: undefined,
        valid: true,
      })
    }
  })

  it("lets a part-paid payer pay a balance smaller than half the fee", () => {
    const terms = tuitionTerms(schedule(tuition()), 100000)

    expect(tuitionCheckout(terms, "half", 0)).toEqual({
      plan: "full",
      shown: 95000,
      amount: undefined,
      valid: true,
    })
  })

  it("leaves an unlisted fee to the API, with no amount shown or sent", () => {
    expect(tuitionCheckout(tuitionTerms(schedule(), 0), "half", 0)).toEqual({
      plan: "full",
      shown: null,
      amount: undefined,
      valid: true,
    })
  })
})

describe("a tuition checkout the API refuses", () => {
  it("shows FEE_NOT_CONFIGURED as the section's shipped failure line", () => {
    // As apiClient rejects: an ApiClientError carrying the 422 body.
    const refusal = Object.assign(
      new Error("This fee has not been set up by your institution."),
      {
        name: "ApiClientError",
        status: 422,
        data: {
          message: "This fee has not been set up by your institution.",
          error: { code: "FEE_NOT_CONFIGURED" },
        },
      }
    )

    expect(tuitionInitiateFailureLine(refusal)).toBe(
      "Failed to initiate payment. Please try again."
    )
  })
})

describe("the tuition section", () => {
  const ADMISSION = path.resolve(process.cwd(), "src", "app", "(admission)")
  const section = readFileSync(
    path.join(ADMISSION, "components", "TuitionPaymentSection.tsx"),
    "utf8"
  )

  function sources(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) return sources(full)
      return /\.(ts|tsx)$/.test(entry.name) && !entry.name.includes(".test.")
        ? [full]
        : []
    })
  }

  it("prices nothing itself", () => {
    expect(section).not.toMatch(/195_?000/)
  })

  it("imports no fee-amount constant anywhere in the admission section", () => {
    for (const file of sources(ADMISSION)) {
      const source = readFileSync(file, "utf8")
      expect(source, file).not.toMatch(/_FEE_AMOUNT\b/)
      expect(source, file).not.toMatch(/payment_\w+_fee\b/)
    }
  })

  it("sends the plan in force and shows the shipped line on a refusal", () => {
    expect(section).toContain("initPayment.mutateAsync(checkout.amount)")
    expect(section).toContain("toast.error(tuitionInitiateFailureLine(error))")
    expect(section).toContain(
      '.filter((plan) => plan.id === "full" || terms.allowInstallments)'
    )
  })
})

/**
 * GET /admission/student answers in a data envelope
 * (AdmissionController::studentAggregate), and apiClient does not unwrap it.
 * Read straight, every payment status and tuition_amount_paid the sections
 * and the step derivation depend on would be undefined.
 */
describe("admissionService.fetchStudentAdmission", () => {
  const payer = (fields: Partial<AdmissionStudent> = {}): AdmissionStudent =>
    ({
      id: "41",
      name: "Adaeze Nwosu",
      email: "adaeze@students.unilag.edu.ng",
      department: "Computer Science",
      faculty: "Science",
      application_payment_status: "paid",
      application_status: "submitted",
      admission_status: "accepted",
      acceptance_payment_status: "paid",
      tuition_payment_status: "partial",
      tuition_amount_paid: 100000,
      has_applied: true,
      is_admitted: true,
      session: "2026/2027",
      offer_expiry_date: null,
      ...fields,
    }) as AdmissionStudent

  beforeEach(() => get.mockReset())

  it("reads the student through the API's data envelope", async () => {
    const student = payer()
    get.mockResolvedValue({ data: student })

    const read = await admissionService.fetchStudentAdmission()

    expect(read).toEqual(student)
    expect(read).not.toHaveProperty("data")
    expect(read.tuition_payment_status).toBe("partial")
    expect(get).toHaveBeenCalledWith("/admission/student", AUTH)
  })

  it("gives the tuition section a part-paid payer, not an undefined one", async () => {
    get.mockResolvedValue({ data: payer({ tuition_amount_paid: 100000 }) })

    const read = await admissionService.fetchStudentAdmission()
    const terms = tuitionTerms(schedule(tuition()), read.tuition_amount_paid)

    expect(read.tuition_amount_paid).toBe(100000)
    expect(terms).toMatchObject({
      paid: 100000,
      remaining: 95000,
      partlyPaid: true,
    })
    // The whole balance, not half the fee: a part-paid payer pays what is left.
    expect(tuitionCheckout(terms, "half", 0)).toMatchObject({
      plan: "full",
      shown: 95000,
      amount: undefined,
    })
  })
})

/**
 * The application and acceptance sections read the same fee list, by the
 * slugs the API sends, and price nothing themselves.
 */
describe("the application and acceptance fee sections", () => {
  const COMPONENTS = path.resolve(
    process.cwd(),
    "src",
    "app",
    "(admission)",
    "components"
  )
  const read = (name: string) =>
    readFileSync(path.join(COMPONENTS, name), "utf8")
  const application = read("ApplicationPaymentSection.tsx")
  const acceptance = read("AcceptanceFeeSection.tsx")

  it("looks each fee up by the hyphen slug, through the one lookup", () => {
    expect(application).toContain('feeBySlug(fees, "application-fee")')
    expect(acceptance).toContain('feeBySlug(fees, "acceptance-fee")')
    for (const source of [application, acceptance]) {
      expect(source).not.toMatch(/_fee"/)
    }
  })

  it("prices nothing itself: no fallback figure is left", () => {
    expect(application).not.toContain('"10,000"')
    expect(acceptance).not.toContain('"30,000"')
    for (const source of [application, acceptance]) {
      expect(source).not.toMatch(/\d{1,3},\d{3}/)
    }
  })

  it("shows '—' where the institution lists no such fee", () => {
    for (const source of [application, acceptance]) {
      expect(source).toContain('amount === null ? "—"')
    }
  })

  it("passes the numeric-amount copy of the fee to FeeInfoCard", () => {
    expect(application).toContain("FeeInfoCard fee={appFee}")
    expect(acceptance).toContain("FeeInfoCard fee={accFee}")
  })
})
