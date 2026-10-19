import { describe, expect, it, vi } from "vitest"

const { get, post, patch, del } = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  del: vi.fn(),
}))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get, post, patch, delete: del },
}))

import { platformAdjustmentsService } from "@/modules/platform-adjustments/services/platform-adjustments.service"

const AUTH = { access_token: true }

/**
 * The six adjustment routes, as the console calls them.
 *
 * The paths are asserted literally: a wrong segment is a 404 at runtime and
 * nothing earlier catches it.
 */
describe("the adjustments transport", () => {
  /**
   * THE ENVELOPE, which is the thing most likely to be got wrong here.
   *
   * These two indexes answer `{ data, meta }` while the settlements routes
   * beside them answer a BARE body. A client that assumed one envelope for
   * the whole surface would read `undefined` for the rows and draw an empty
   * card with no error at all.
   */
  it("unwraps the adjustment log, which is wrapped the same way", async () => {
    get.mockResolvedValue({
      data: [{ id: 91, sentence: "Code X deleted" }],
      meta: { total: 48, limit: 20 },
    })

    await expect(
      platformAdjustmentsService.listAdjustmentLog(7)
    ).resolves.toEqual([{ id: 91, sentence: "Code X deleted" }])

    expect(get).toHaveBeenCalledWith("/platform/tenants/7/adjustment-log", AUTH)
  })

  it("unwraps the waiver list, which is wrapped", async () => {
    get.mockResolvedValue({ data: [{ id: 1 }], meta: { total: 1 } })

    await expect(platformAdjustmentsService.listWaivers(7)).resolves.toEqual([
      { id: 1 },
    ])

    expect(get).toHaveBeenCalledWith("/platform/tenants/7/waivers", AUTH)
  })

  it("unwraps the discount-code list the same way", async () => {
    get.mockResolvedValue({ data: [{ id: 2 }], meta: {} })

    await expect(
      platformAdjustmentsService.listDiscountCodes(7)
    ).resolves.toEqual([{ id: 2 }])

    expect(get).toHaveBeenCalledWith("/platform/tenants/7/discount-codes", AUTH)
  })

  it("grants a waiver over every fee when no fee is named", () => {
    post.mockResolvedValue({})

    void platformAdjustmentsService.grantWaiver(7, {
      matricNumber: "U/2026/001",
      feeTypeId: null,
      percent: 50,
      kind: "Scholarship",
      reason: "State scholarship board",
    })

    expect(post.mock.calls[0]![0]).toBe("/platform/tenants/7/waivers")
    expect(post.mock.calls[0]![1]).toEqual({
      matricNumber: "U/2026/001",
      feeTypeId: null,
      percent: 50,
      kind: "Scholarship",
      reason: "State scholarship board",
    })
  })

  /**
   * A BLANK REASON IS A LEGITIMATE REQUEST, and the client must be able to
   * make it. The server takes `reason` as a length rule only and refuses
   * emptiness with a typed code carrying the drawn sentence; a `min(1)` here
   * would swallow that and leave the operator with a client-side message
   * nobody wrote.
   */
  it("sends a blank reason rather than refusing it locally", () => {
    post.mockResolvedValue({})
    post.mockClear()

    void platformAdjustmentsService.grantWaiver(7, {
      matricNumber: "U/2026/001",
      feeTypeId: null,
      percent: 50,
      kind: "Waiver",
      reason: "",
    })

    expect(post).toHaveBeenCalled()
    expect(post.mock.calls[0]![1].reason).toBe("")
  })

  it("removes a waiver by its own id", () => {
    del.mockResolvedValue({})

    void platformAdjustmentsService.removeWaiver(7, 42)

    expect(del).toHaveBeenCalledWith("/platform/tenants/7/waivers/42", AUTH)
  })

  it("issues a code without the optional keys when they are not given", () => {
    post.mockResolvedValue({})
    post.mockClear()

    void platformAdjustmentsService.issueDiscountCode(7, {
      code: "EARLYBIRD",
      feeTypeId: 3,
      mode: "pct",
      value: 10,
    })

    expect(post.mock.calls[0]![0]).toBe("/platform/tenants/7/discount-codes")
    expect(post.mock.calls[0]![1]).toEqual({
      code: "EARLYBIRD",
      feeTypeId: 3,
      mode: "pct",
      value: 10,
    })
  })

  it("switches a code rather than deleting it", () => {
    patch.mockResolvedValue({})

    void platformAdjustmentsService.switchDiscountCode(7, 9, {
      isActive: false,
    })

    expect(patch).toHaveBeenCalledWith(
      "/platform/tenants/7/discount-codes/9",
      { isActive: false },
      AUTH
    )
  })

  it("deletes a code outright when asked to", () => {
    del.mockClear()
    del.mockResolvedValue({})

    void platformAdjustmentsService.deleteDiscountCode(7, 9)

    expect(del).toHaveBeenCalledWith(
      "/platform/tenants/7/discount-codes/9",
      AUTH
    )
  })

  it("sends only what each schema names", () => {
    post.mockResolvedValue({})
    post.mockClear()

    void platformAdjustmentsService.issueDiscountCode(7, {
      code: "X",
      feeTypeId: null,
      mode: "flat",
      value: 500,
      timesUsed: 99,
    } as never)

    expect(post.mock.calls[0]![1]).not.toHaveProperty("timesUsed")
  })
})
