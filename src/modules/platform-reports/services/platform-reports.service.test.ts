import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * How many runs the report history asks for.
 *
 * The console's pagers are 8 / 16 / 32 and default to 8, but this list used to
 * send no size at all and take whatever the endpoint decided — 25 rows, and for
 * a while 10, because the endpoint floored anything smaller. A page size the
 * server picks is a page size nobody drew.
 *
 * The size is also part of the cache key. It was not, and a key that leaves the
 * size out hands a request for one size the answer already stored for another.
 */
const { get } = vi.hoisted(() => ({ get: vi.fn() }))

vi.mock("@/lib/clients/apiClient", () => ({ default: { get } }))

import {
  platformReportKeys,
  platformReportsService,
  REPORT_RUNS_PAGE_SIZE,
} from "@/modules/platform-reports/services/platform-reports.service"

/** The query string of the request the service just sent. */
function sentQuery(): URLSearchParams {
  const url = get.mock.calls[0]?.[0] as string | undefined
  expect(url, "the service sent no request").toBeTypeOf("string")

  return new URL(url as string, "https://console.test").searchParams
}

describe("the run history's page size", () => {
  beforeEach(() => {
    get.mockReset()
    get.mockResolvedValue({
      data: [],
      meta: { total: 0, perPage: 8, currentPage: 1, lastPage: 1 },
    })
  })

  it("is eight — the smallest size the console's pager offers", () => {
    expect(REPORT_RUNS_PAGE_SIZE).toBe(8)
  })

  it("is sent on the request rather than left to the endpoint", async () => {
    await platformReportsService.runs({ status: "READY", page: 2 })

    expect(sentQuery().get("perPage")).toBe("8")
  })

  it("is still sent when the caller asks for nothing else", async () => {
    await platformReportsService.runs({})

    expect(sentQuery().get("perPage")).toBe("8")
  })

  it("sends the size the caller asked for when there is one", async () => {
    await platformReportsService.runs({ page: 1, perPage: 32 })

    expect(sentQuery().get("perPage")).toBe("32")
  })

  it("keys two sizes of the same page as two different answers", () => {
    expect(platformReportKeys.runs("READY", 1, 8)).not.toEqual(
      platformReportKeys.runs("READY", 1, 16)
    )
  })

  it("carries the size in the key, not just a differing one", () => {
    expect(
      platformReportKeys.runs("READY", 1, REPORT_RUNS_PAGE_SIZE)
    ).toContain(8)
  })
})
