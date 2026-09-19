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
const { post } = vi.hoisted(() => ({ post: vi.fn() }))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { post },
  createApiQueryOptions: <T>(options: T) => options,
  createApiMutationOptions: <T>(options: T) => options,
}))

import {
  admissionKeys,
  admissionQueryOptions,
  admissionService,
} from "./admissionService"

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
