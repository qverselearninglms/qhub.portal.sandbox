import { beforeEach, describe, expect, it, vi } from "vitest"

const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))

vi.mock("@/lib/clients/apiClient", () => ({ default: { get, post } }))

import {
  platformHeldPaymentKeys,
  platformHeldPaymentsService,
} from "@/modules/platform-held-payments/services/platform-held-payments.service"

const AUTH = { access_token: true }

beforeEach(() => {
  get.mockReset()
  post.mockReset()
})

describe("the held-payment transport", () => {
  /**
   * THE ENVELOPE. This index answers `{data, meta}` — a client that assumed
   * the bare body the settlements routes answer would read `undefined` and
   * draw an empty queue with no error at all.
   */
  it("unwraps the queue", async () => {
    get.mockResolvedValue({
      data: [{ paymentId: 9001 }],
      meta: { total: 1 },
    })

    await expect(platformHeldPaymentsService.listQueue(7)).resolves.toEqual([
      { paymentId: 9001 },
    ])

    expect(get).toHaveBeenCalledWith("/platform/tenants/7/held-payments", AUTH)
  })

  it("posts the refund to the payment's own path", async () => {
    post.mockResolvedValue({})

    await platformHeldPaymentsService.markRefunded(7, 9001)

    expect(post).toHaveBeenCalledWith(
      "/platform/tenants/7/held-payments/9001/refund",
      {},
      AUTH
    )
  })

  /**
   * AND IT CARRIES NO AMOUNT. The figure is the gateway's own, read under a
   * row lock server-side; the drawn confirm names it and does not offer it
   * for editing. A body with an amount in it would be a second opinion on a
   * number the provider reported.
   */
  it("sends no amount, whatever it is handed", async () => {
    post.mockResolvedValue({})

    await platformHeldPaymentsService.markRefunded(7, 9001, {
      reason: "Paid back by transfer",
    })

    expect(post.mock.calls[0]?.[1]).toEqual({ reason: "Paid back by transfer" })
    expect(JSON.stringify(post.mock.calls[0]?.[1])).not.toContain("amount")
  })

  it("refuses a reason longer than the column before the request", () => {
    expect(() =>
      platformHeldPaymentsService.markRefunded(7, 9001, {
        reason: "x".repeat(501),
      })
    ).toThrow()

    expect(post).not.toHaveBeenCalled()
  })

  /** One school's queue is not another's. */
  it("keys the queue per school", () => {
    expect([...platformHeldPaymentKeys.queue(7)]).not.toEqual([
      ...platformHeldPaymentKeys.queue(8),
    ])
  })
})
