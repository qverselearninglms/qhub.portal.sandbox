import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The two estate revenue reads reach the wire.
 *
 * Both are GETs whose whole contract is in the query string, so what is
 * asserted here is the path and the params: a dropped `to` is a different
 * month, a dropped `schools[]` is the whole estate instead of a retry, and a
 * CSV fetched as JSON is a corrupted file.
 *
 * The query is parsed on the way out, so a refused query throws where it is
 * called rather than rejecting — the same as every act in this service,
 * which parse their payloads the same way. React Query catches a synchronous
 * throw out of a queryFn and surfaces it as the query's error, so a surface
 * sees it exactly as it sees a refusal from the API.
 */
const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))

vi.mock("@/lib/clients/apiClient", () => ({ default: { get, post } }))

import { platformSettlementsService } from "@/modules/platform-settlements/services/platform-settlements.service"

describe("platformSettlementsService.estateRevenue", () => {
  beforeEach(() => {
    get.mockReset()
    get.mockResolvedValue({})
  })

  it("sends the span and the retry slugs", async () => {
    await platformSettlementsService.estateRevenue({
      from: "2026-06",
      to: "2026-07",
      schools: ["bells", "cova"],
    })

    expect(get).toHaveBeenCalledWith("/platform/settlements/revenue", {
      access_token: true,
      params: { from: "2026-06", to: "2026-07", schools: ["bells", "cova"] },
    })
  })

  it("leaves `to` off rather than defaulting it, as the server does that", async () => {
    await platformSettlementsService.estateRevenue({ from: "2026-06" })

    expect(get).toHaveBeenCalledWith("/platform/settlements/revenue", {
      access_token: true,
      params: { from: "2026-06" },
    })
  })

  /**
   * The request this would send carries no `schools[]` at all — axios drops
   * an empty array — and the API reads an absent `schools[]` as every
   * school. So the call never leaves: a retry of nothing must not become a
   * read of everything.
   */
  it("refuses an empty retry instead of reading the whole estate", () => {
    expect(() =>
      platformSettlementsService.estateRevenue({
        from: "2026-06",
        schools: [],
      })
    ).toThrow()

    expect(get).not.toHaveBeenCalled()
  })

  it("refuses a month that is not YYYY-MM", () => {
    expect(() =>
      platformSettlementsService.estateRevenue({ from: "June 2026" })
    ).toThrow()

    expect(get).not.toHaveBeenCalled()
  })
})

describe("platformSettlementsService.estateRevenueCsv", () => {
  beforeEach(() => {
    get.mockReset()
    get.mockResolvedValue(new Blob())
  })

  it("asks for the file itself, from the csv path, with no slugs", async () => {
    await platformSettlementsService.estateRevenueCsv({
      from: "2026-06",
      to: "2026-07",
    })

    expect(get).toHaveBeenCalledWith("/platform/settlements/revenue/csv", {
      access_token: true,
      params: { from: "2026-06", to: "2026-07" },
      responseType: "blob",
    })
  })
})

const AUTH = { access_token: true }

describe("recording a refund", () => {
  beforeEach(() => {
    post.mockReset()
  })

  /**
   * THE PATH IS NOT UNDER `/statements`. Every other act in this module
   * is `…/statements/{period}/…`; this one is keyed by PAYMENT. A lift
   * that reached for the module's own `periodPath` would 404, and
   * nothing before runtime would say so.
   */
  it("posts to the payment's own route, not the statements path", async () => {
    post.mockResolvedValue({
      paymentId: 9001,
      refundedMinor: 500_000,
      status: "COMPLETED",
      recordedAt: "2026-10-18 14:03:12",
    })

    await platformSettlementsService.recordRefund(7, 9001, {
      amountMinor: 500_000,
    })

    expect(post).toHaveBeenCalledWith(
      "/platform/tenants/7/payments/9001/refund",
      { amountMinor: 500_000 },
      AUTH
    )
    expect(post.mock.calls[0]?.[0]).not.toContain("/statements")
  })

  /**
   * THE PAYLOAD IS PARSED ON THE WAY OUT, which is what stops a figure
   * that is not whole kobo reaching a column that cannot hold it — and
   * what stops a zero reaching an endpoint that would answer 409.
   */
  it("refuses a zero and a fractional kobo before the request", () => {
    // SYNCHRONOUS, not a rejection — the payload is parsed before the
    // request is built, which is this service's standing shape.
    expect(() =>
      platformSettlementsService.recordRefund(7, 9001, { amountMinor: 0 })
    ).toThrow()

    expect(() =>
      platformSettlementsService.recordRefund(7, 9001, {
        amountMinor: 500_000.5,
      })
    ).toThrow()

    expect(post).not.toHaveBeenCalled()
  })

  /** The answer is BARE — no `{ data }` to unwrap, like its siblings. */
  it("returns the writer's own shape, unwrapped", async () => {
    const answer = {
      paymentId: 9001,
      refundedMinor: 500_000,
      status: "COMPLETED",
      recordedAt: "2026-10-18 14:03:12",
    }

    post.mockResolvedValue(answer)

    await expect(
      platformSettlementsService.recordRefund(7, 9001, {
        amountMinor: 500_000,
      })
    ).resolves.toEqual(answer)
  })
})

/**
 * THE ENVELOPE, pinned against what the API actually sends.
 *
 * `listStatements` was typed as returning a bare array while
 * `PlatformTenantStatementController::index` answers `['months' => [...]]`
 * (:189). `apiClient.get<T>` is a type ASSERTION over the body, not a parse,
 * so `tsc` could not see it and the whole Settlements tab died on production:
 * "Cannot read properties of undefined (reading 'period')".
 *
 * The crash is worth spelling out, because the tab HAD a correct empty state
 * sitting two lines above the throw. The consumer did
 *
 *     const months = data ?? []
 *     if (months.length === 0) return "No months to show yet."
 *     const selected = period ?? months[0]!.period
 *
 * and an object has no `length`, so `0 === undefined` was false, the guard
 * passed, and `months[0]` was undefined. A non-null assertion is what let it
 * compile.
 *
 * So the mock here answers exactly what the server answers, and the test
 * fails if the client stops unwrapping it.
 */
describe("platformSettlementsService.listStatements", () => {
  beforeEach(() => {
    get.mockReset()
  })

  const aMonth = (period: string) => ({
    period,
    statusLabel: "Draft",
    collectedMinor: 1500000,
  })

  it("unwraps the months the server wraps them in", async () => {
    get.mockResolvedValueOnce({
      months: [aMonth("2026-10"), aMonth("2026-09")],
    })

    const months = await platformSettlementsService.listStatements(7)

    expect(Array.isArray(months)).toBe(true)
    expect(months.map((month) => month.period)).toEqual(["2026-10", "2026-09"])
  })

  /**
   * The regression, stated as what the CONSUMER does with it — because
   * "returns an array" is satisfied by a client that happens to be right once,
   * while this is the exact pair of reads that threw.
   */
  it("never returns the envelope itself", async () => {
    const envelope = { months: [aMonth("2026-10")] }
    get.mockResolvedValueOnce(envelope)

    const months = await platformSettlementsService.listStatements(7)

    expect(months).not.toBe(envelope)
    expect(months).not.toHaveProperty("months")
    expect(months.length).toBe(1)
    expect(months[0]?.period).toBe("2026-10")
  })

  /** An answer with no months is no months, not a crash. */
  it("answers an empty list when the key is absent", async () => {
    get.mockResolvedValueOnce({})

    await expect(platformSettlementsService.listStatements(7)).resolves.toEqual(
      []
    )
  })

  it("asks the tenant's own statements path", async () => {
    get.mockResolvedValueOnce({ months: [] })

    await platformSettlementsService.listStatements(7)

    expect(get.mock.calls.at(-1)?.[0]).toContain("/tenants/7/statements")
  })
})
