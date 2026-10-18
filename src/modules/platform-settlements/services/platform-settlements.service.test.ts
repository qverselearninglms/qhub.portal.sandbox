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
const { get } = vi.hoisted(() => ({ get: vi.fn() }))

vi.mock("@/lib/clients/apiClient", () => ({ default: { get } }))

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
