import { readFileSync } from "node:fs"
import path from "node:path"

import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The ticket queue pages, and its tabs, subtitle and stats count the estate.
 *
 * The API has always paged the queue (25 a page), but the console sent no
 * page and drew no pager, so every ticket past the first page was out of
 * reach. The queue now asks for a page and a page size, draws the footer
 * (MI:2148-2160), and takes every count it draws from the API's meta —
 * never from the one page it happens to hold.
 */
const { get } = vi.hoisted(() => ({ get: vi.fn() }))

vi.mock("@/lib/clients/apiClient", () => ({ default: { get } }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
// Hands back the options each hook passes, so the query's key, fetcher and
// placeholder run as written without a React tree around them.
vi.mock("@tanstack/react-query", () => ({
  useMutation: (options: unknown) => options,
  useQuery: (options: unknown) => options,
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

import {
  QUEUE_PAGE_SIZES,
  QUEUE_TABS,
  queueFooter,
  queueParams,
  queueStats,
  queueSubtitle,
  tabCount,
  type QueueTab,
} from "@/modules/tickets/components/TicketQueueTable"
import {
  isPageTurn,
  // Renamed: with react-query mocked above it is a plain function here, not
  // a hook call inside a component.
  useTicketQueue as ticketQueueOptions,
} from "@/modules/tickets/hooks/use-tickets"
import {
  platformTicketsService,
  ticketKeys,
  type TicketQueuePage,
  type TicketQueueParams,
} from "@/modules/tickets/services/tickets.service"

/** PlatformTicketController::index's meta, as the API sends it. */
const META: TicketQueuePage["meta"] = {
  total: 30,
  currentPage: 2,
  lastPage: 4,
  openCount: 30,
  unassignedCount: 7,
  breachingCount: 3,
  p1Count: 2,
  resolvedCount: 41,
  allCount: 75,
  openedTodayCount: 4,
}

/** The meta an API from before the extra counts sends. */
const OLD_META: TicketQueuePage["meta"] = {
  total: 30,
  currentPage: 1,
  lastPage: 4,
  openCount: 30,
  unassignedCount: 7,
}

type QueueOptions = {
  queryKey: readonly unknown[]
  queryFn: () => Promise<TicketQueuePage>
  placeholderData: (
    previous: TicketQueuePage | undefined,
    previousQuery: { queryKey: readonly unknown[] } | undefined
  ) => TicketQueuePage | undefined
}

const options = (params: TicketQueueParams) =>
  ticketQueueOptions(params) as unknown as QueueOptions

beforeEach(() => {
  get.mockReset()
})

describe("asking for a page", () => {
  it("sends the page and the page size to the API", async () => {
    get.mockResolvedValueOnce({ data: [], meta: META })

    await platformTicketsService.queue(queueParams("Open", 2, 16))

    expect(get).toHaveBeenCalledWith("/platform/tickets", {
      access_token: true,
      params: { status: "active", page: 2, perPage: 16 },
    })
  })

  it("the hook's fetcher sends the page it was given, and keys the query by it", async () => {
    get.mockResolvedValue({ data: [], meta: META })

    const second = options(queueParams("All", 2, 8))
    await second.queryFn()

    expect(get).toHaveBeenLastCalledWith("/platform/tickets", {
      access_token: true,
      params: { page: 2, perPage: 8 },
    })
    // A different page is a different query — not page 1 served from cache.
    expect(second.queryKey).toEqual(ticketKeys.queue({ page: 2, perPage: 8 }))
    expect(second.queryKey).not.toEqual(
      options(queueParams("All", 1, 8)).queryKey
    )
  })

  it("starts at eight a page, with 8/16/32 offered (bundle 12)", () => {
    expect(QUEUE_PAGE_SIZES).toEqual([8, 16, 32])
  })
})

describe("the tabs", () => {
  it("are the draft's five, in its order", () => {
    expect(QUEUE_TABS).toEqual([
      "Open",
      "Unassigned",
      "Breaching",
      "Resolved",
      "All",
    ])
  })

  it("each filter on the server, so a tab reaches past the first page", () => {
    const filters = (tab: QueueTab) => queueParams(tab, 1, 8)

    expect(filters("Open")).toEqual({ status: "active", page: 1, perPage: 8 })
    expect(filters("Unassigned")).toEqual({
      status: "active",
      assignedTo: "unassigned",
      page: 1,
      perPage: 8,
    })
    expect(filters("Breaching")).toEqual({
      sla: "breaching",
      page: 1,
      perPage: 8,
    })
    expect(filters("Resolved")).toEqual({
      status: "RESOLVED",
      page: 1,
      perPage: 8,
    })
    expect(filters("All")).toEqual({ page: 1, perPage: 8 })
  })

  it("take their counts from the server's meta, not from the page held", () => {
    expect(QUEUE_TABS.map((tab) => tabCount(tab, META))).toEqual([
      30, 7, 3, 41, 75,
    ])
  })

  it("leave a count the API did not send unknown, never zero", () => {
    expect(tabCount("Breaching", OLD_META)).toBeUndefined()
    expect(tabCount("Open", undefined)).toBeUndefined()
  })
})

describe("the footer", () => {
  it("shows Page 2 of N from the API's answer", () => {
    expect(queueFooter("Open", 2, META).label).toBe("Page 2 of 4")
  })

  it("says how much of the estate the tab holds, in the draft's words", () => {
    expect(queueFooter("Unassigned", 2, META).summary).toBe(
      "Showing 30 of 75 tickets in view · Unassigned"
    )
  })

  it("offers Previous and Next only where there is a page to go to", () => {
    expect(queueFooter("All", 1, { ...META, currentPage: 1 })).toMatchObject({
      canPrev: false,
      canNext: true,
    })
    expect(queueFooter("All", 2, META)).toMatchObject({
      canPrev: true,
      canNext: true,
    })
    expect(queueFooter("All", 4, { ...META, currentPage: 4 })).toMatchObject({
      canPrev: true,
      canNext: false,
    })
  })

  it("makes no claim before the API has answered", () => {
    expect(queueFooter("Open", 1, undefined)).toEqual({
      summary: "Showing — of — tickets in view · Open",
      label: "Page 1 of —",
      canPrev: false,
      canNext: false,
    })
  })
})

describe("the subtitle and stats", () => {
  it("words the subtitle as drawn, with the server's counts", () => {
    expect(queueSubtitle(META)).toBe(
      "30 open across all tenants · 3 breaching first-response SLA · 7 unassigned"
    )
  })

  it("labels the stats as drawn", () => {
    expect(queueStats(META).map((s) => s.label)).toEqual([
      "Open",
      "Breaching SLA",
      "P1 critical",
      "Unassigned",
      "Median first response",
      "Resolved this week",
    ])
  })

  it("shows the counted figures and renders the unmeasured ones as —", () => {
    expect(queueStats(META).map((s) => s.value)).toEqual([
      "30",
      "3",
      "2",
      "7",
      "—",
      "—",
    ])
    expect(queueStats(OLD_META).map((s) => s.value)).toEqual([
      "30",
      "—",
      "—",
      "7",
      "—",
      "—",
    ])
  })

  it("notes on Open how many opened today, from the API's count", () => {
    expect(queueStats(META)[0]).toMatchObject({
      label: "Open",
      value: "30",
      delta: "+4 today",
    })
    expect(queueStats({ ...META, openedTodayCount: 0 })[0].delta).toBe(
      "+0 today"
    )
  })

  it("leaves the note unknown when the API did not count it", () => {
    expect(queueStats(OLD_META)[0].delta).toBe("—")
    expect(queueStats(undefined)[0].delta).toBe("—")
  })

  it("withholds the notes nothing measures", () => {
    const notes = queueStats(META)
      .map((s) => s.delta)
      .join(" ")

    expect(notes).not.toMatch(/target 30m|\+12%|exam week/)
  })

  it("never renders an unknown figure as zero", () => {
    const text = [
      queueSubtitle(undefined),
      ...queueStats(undefined).map((s) => s.value),
      queueFooter("All", 1, undefined).summary,
    ].join(" ")

    expect(text).not.toMatch(/\b0\b/)
    expect(queueSubtitle(undefined)).toBe(
      "— open across all tenants · — breaching first-response SLA · — unassigned"
    )
  })

  it("prints no undefined or NaN anywhere", () => {
    for (const meta of [META, OLD_META, undefined]) {
      const text = JSON.stringify([
        queueSubtitle(meta),
        queueStats(meta),
        queueFooter("Breaching", 1, meta),
        QUEUE_TABS.map((tab) => tabCount(tab, meta)),
      ])

      expect(text).not.toMatch(/undefined|NaN/)
    }
  })
})

/**
 * Switching tabs blanked every figure on the screen to "—" while the new tab
 * loaded, although the counts are estate-wide and identical in every tab's
 * answer. The queue keeps the last meta beside the rows and draws the counts
 * from it; the footer, which is this tab's own page, still waits.
 */
describe("switching tabs", () => {
  /** What the queue hands its count helpers: this answer, or the last one. */
  const counts = (
    meta: TicketQueuePage["meta"] | undefined,
    last: TicketQueuePage["meta"] | undefined
  ) => meta ?? last

  it("keeps every estate-wide figure while the next tab loads", () => {
    const held = counts(undefined, META)

    expect(queueSubtitle(held)).toBe(queueSubtitle(META))
    expect(queueSubtitle(held)).not.toContain("—")
    expect(queueStats(held).map((s) => s.value)).toEqual(
      queueStats(META).map((s) => s.value)
    )
    expect(QUEUE_TABS.map((tab) => tabCount(tab, held))).toEqual([
      30, 7, 3, 41, 75,
    ])
  })

  it("takes the new tab's counts as soon as that tab answers", () => {
    const answered = { ...META, openCount: 31, unassignedCount: 8 }

    expect(tabCount("Open", counts(answered, META))).toBe(31)
    expect(tabCount("Unassigned", counts(answered, META))).toBe(8)
  })

  it("still blanks them before anything has answered at all", () => {
    expect(queueSubtitle(counts(undefined, undefined))).toBe(
      "— open across all tenants · — breaching first-response SLA · — unassigned"
    )
    expect(tabCount("Open", counts(undefined, undefined))).toBeUndefined()
  })

  it("counts from the retained meta, and pages from this tab's own", () => {
    const code = readFileSync(
      path.resolve(
        process.cwd(),
        "src/modules/tickets/components/TicketQueueTable.tsx"
      ),
      "utf8"
    ).replace(/\/\/.*$/gm, "")

    expect(code).toMatch(/const counts = meta \?\? lastMeta/)
    expect(code).toMatch(/queueSubtitle\(counts\)/)
    expect(code).toMatch(/queueStats\(counts\)/)
    expect(code).toMatch(/tabCount\(value, counts\)/)
    // The footer's total, currentPage and lastPage are the tab's own.
    expect(code).toMatch(/queueFooter\(tab, page, meta\)/)
  })
})

describe("turning a page", () => {
  const page = (n: number): TicketQueuePage => ({
    data: [],
    meta: { ...META, currentPage: n },
  })

  it("keeps the page being left on screen until the next lands", () => {
    const next = options(queueParams("Open", 3, 8))
    const previousQuery = {
      queryKey: ticketKeys.queue(queueParams("Open", 2, 8)),
    }

    expect(next.placeholderData(page(2), previousQuery)).toEqual(page(2))
  })

  it("counts a new page size as a page turn", () => {
    expect(
      isPageTurn(
        ticketKeys.queue(queueParams("Open", 1, 8)),
        queueParams("Open", 1, 32)
      )
    ).toBe(true)
  })

  it("never shows another tab's rows while a tab loads", () => {
    const breaching = options(queueParams("Breaching", 1, 8))
    const previousQuery = {
      queryKey: ticketKeys.queue(queueParams("Open", 1, 8)),
    }

    expect(breaching.placeholderData(page(1), previousQuery)).toBeUndefined()
  })

  it("never shows another institution's rows in the drawer's queue", () => {
    expect(isPageTurn(ticketKeys.queue({ tenantId: 4 }), { tenantId: 5 })).toBe(
      false
    )
    expect(isPageTurn(undefined, { tenantId: 5 })).toBe(false)
  })
})
