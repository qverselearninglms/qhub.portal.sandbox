import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The student fees flow's two gateway calls.
 *
 * Initiate names this portal's own callback page, so Credo returns the payer
 * to the page that verifies the payment instead of the one default URL on
 * the business's dashboard. Verify takes whichever reference the callback
 * carried — Credo's transRef or our own — as one path segment.
 */
const { post } = vi.hoisted(() => ({ post: vi.fn() }))

vi.mock("@/lib/clients/apiClient", () => ({ default: { post } }))

import { feeManagementService } from "@/modules/fee-management/services/fee-management.service"

const AUTH = { access_token: true }

const dto = { invoiceId: 12, amount: 25000, method: "GATEWAY" as const }

describe("feeManagementService.initiatePayment", () => {
  beforeEach(() => {
    post.mockReset()
    post.mockResolvedValue({
      paymentId: 1,
      referenceNumber: "PAY-2026-000001",
      checkoutUrl: "https://pay.credodemo.com/abc",
      status: "PENDING",
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it("sends the student fees callback page on this portal's origin", async () => {
    vi.stubGlobal("window", { location: { origin: "https://unilag.qhub.ng" } })

    await feeManagementService.initiatePayment(dto)

    expect(post).toHaveBeenCalledWith(
      "/fees/payments/initiate",
      {
        invoiceId: 12,
        amount: 25000,
        method: "GATEWAY",
        callbackUrl: "https://unilag.qhub.ng/student/fees/payment/callback",
      },
      AUTH
    )
  })

  it("leaves callbackUrl out when there is no browser origin", async () => {
    await feeManagementService.initiatePayment(dto)

    const body = post.mock.calls[0][1]
    expect(JSON.parse(JSON.stringify(body))).toEqual({
      invoiceId: 12,
      amount: 25000,
      method: "GATEWAY",
    })
  })

  it("answers with the response as the API gave it", async () => {
    await expect(feeManagementService.initiatePayment(dto)).resolves.toEqual({
      paymentId: 1,
      referenceNumber: "PAY-2026-000001",
      checkoutUrl: "https://pay.credodemo.com/abc",
      status: "PENDING",
    })
  })
})

describe("feeManagementService.verifyPayment", () => {
  beforeEach(() => {
    post.mockReset()
    post.mockResolvedValue({
      paymentId: 1,
      status: "COMPLETED",
      invoice: { id: 12, amountPaid: "25000.00", status: "PAID" },
    })
  })

  it("verifies Credo's transRef as readily as our own reference", async () => {
    await feeManagementService.verifyPayment("vs_abc123")
    await feeManagementService.verifyPayment("PAY-2026-000001")

    expect(post).toHaveBeenNthCalledWith(
      1,
      "/fees/payments/verify/vs_abc123",
      undefined,
      AUTH
    )
    expect(post).toHaveBeenNthCalledWith(
      2,
      "/fees/payments/verify/PAY-2026-000001",
      undefined,
      AUTH
    )
  })

  it("sends a crafted reference as one encoded path segment", async () => {
    await feeManagementService.verifyPayment("../../invoices/resolve")

    expect(post).toHaveBeenCalledWith(
      "/fees/payments/verify/..%2F..%2Finvoices%2Fresolve",
      undefined,
      AUTH
    )
  })
})
