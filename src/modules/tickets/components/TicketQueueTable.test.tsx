// @vitest-environment happy-dom
import { act, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  queue: vi.fn(),
  mutate: vi.fn(),
  confirm: vi.fn(),
}))

// The queue's own two hooks, so the page renders one fixed answer rather than
// a fetch. Their query keys, fetchers and page arithmetic are proved in
// queue-pager.test.ts; what is under test here is the screen they feed.
vi.mock("@/modules/tickets/hooks/use-tickets", () => ({
  useTicketQueue: () => mocks.queue(),
  useBulkTicketAction: () => ({ isPending: false, mutate: mocks.mutate }),
}))

vi.mock("@/modules/platform-shared/ConfirmProvider", () => ({
  useConfirm: () => mocks.confirm,
}))

import {
  BULK_RESOLVE_LINE_CAP,
  NOT_RESOLVED_FILE_NAME,
  selectionText,
  TicketQueueTable,
} from "@/modules/tickets/components/TicketQueueTable"
import type {
  BulkTicketResult,
  TicketQueuePage,
} from "@/modules/tickets/services/tickets.service"
import type { Ticket } from "@/modules/tickets/types"

/**
 * The support queue, mounted.
 *
 * bulk-resolve.test.ts proves `bulkResolveBanner`'s return shape and
 * `notResolvedCsv`'s rows, and reads the component's own source for the parts
 * it cannot call. A returned shape is not a banner, though: the function can
 * be right and the banner never reach the screen — nothing in a source regex
 * knows whether `resolved` is ever set, whether the confirm is awaited, or
 * whether the overflow line survives being split around its control. So this
 * suite ticks a row, resolves it, and reads what an operator would read.
 *
 * Bundle 67 ruling 14 (README:1488-1489) is the behaviour under test: one line
 * per failure, capped at five, with a real download for the rest.
 */

const ticket = (id: number, reference: string): Ticket => ({
  id,
  reference,
  subject: "Timetable clash on Monday",
  category: "Academic",
  priority: "NORMAL",
  status: "OPEN",
  raisedBy: "A. Bursar",
  createdAt: "2026-09-01T09:00:00Z",
  lastActivityAt: "2026-09-02T09:00:00Z",
  institution: "Qverse Academy",
})

const META: TicketQueuePage["meta"] = {
  total: 2,
  currentPage: 1,
  lastPage: 1,
  openCount: 2,
  unassignedCount: 1,
  breachingCount: 0,
  p1Count: 0,
  resolvedCount: 7,
  allCount: 9,
  openedTodayCount: 1,
}

const TICKETS = [ticket(1, "TKT-1001"), ticket(2, "TKT-1002")]

/**
 * React only lets act() drive a render when the environment says it may, and
 * globalThis carries no declaration for that flag — so it is reached through a
 * narrow cast rather than by augmenting the global type from a test file.
 */
const actEnv = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }

let host: HTMLElement
let root: ReturnType<typeof createRoot>

const mount = async (element: ReactElement) => {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => {
    root.render(element)
  })
  return host
}

/** The innermost element whose own trimmed text is exactly `text`. */
const byText = (text: string): HTMLElement | null =>
  Array.from(host.querySelectorAll<HTMLElement>("*")).findLast(
    (el) => el.textContent?.trim() === text
  ) ?? null

const byLabel = (label: string) =>
  host.querySelector<HTMLElement>(`[aria-label="${label}"]`)

const click = async (el: HTMLElement | null) => {
  expect(el).not.toBeNull()
  await act(async () => {
    el?.click()
  })
}

/** Ticks the first row, resolves it, and hands the API this answer. */
const resolveOneWith = async (result: BulkTicketResult) => {
  mocks.mutate.mockImplementation(
    (
      _vars: unknown,
      options: { onSuccess: (value: BulkTicketResult) => void }
    ) => options.onSuccess(result)
  )

  await mount(<TicketQueueTable onOpen={() => undefined} selectedId={null} />)
  await click(byLabel("Select TKT-1001"))
  await click(byText("Resolve selected"))
}

const failures = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: 1000 + i,
    reference: `TKT-${1001 + i}`,
    reason: "It is already resolved.",
  }))

beforeEach(() => {
  actEnv.IS_REACT_ACT_ENVIRONMENT = true
  mocks.mutate.mockReset()
  mocks.confirm.mockReset()
  mocks.confirm.mockResolvedValue(true)
  mocks.queue.mockReturnValue({
    data: { data: TICKETS, meta: META },
    isPending: false,
    isPlaceholderData: false,
  })
})

afterEach(async () => {
  await act(async () => {
    root.unmount()
  })
  host.remove()
})

describe("the ticket queue, mounted in a document", () => {
  it("draws its title, its tabs and a row for each ticket", async () => {
    await mount(<TicketQueueTable onOpen={() => undefined} selectedId={null} />)

    expect(byText("Tickets")).not.toBeNull()
    expect(byText("Open")).not.toBeNull()
    expect(byLabel("Select TKT-1001")).not.toBeNull()
    expect(byLabel("Select TKT-1002")).not.toBeNull()
  })

  it("opens the selection bar on a ticked row, in the draft's count", async () => {
    await mount(<TicketQueueTable onOpen={() => undefined} selectedId={null} />)

    expect(host.textContent).not.toContain(selectionText(1))

    await click(byLabel("Select TKT-1001"))

    expect(byText(selectionText(1))).not.toBeNull()
    expect(byLabel("Select TKT-1001")?.getAttribute("aria-pressed")).toBe(
      "true"
    )
    expect(byText("Resolve selected")).not.toBeNull()
  })

  it("stands the all-clear banner over the queue when nothing was refused", async () => {
    await resolveOneWith({ applied: 3, failed: [] })

    const banner = host.querySelector('[role="status"]')

    expect(banner?.textContent).toContain("3 tickets resolved.")
    // The bar goes with the selection the run cleared.
    expect(host.textContent).not.toContain(selectionText(1))
  })

  it("gives every refusal its own line, in the ruling's sentence", async () => {
    await resolveOneWith({ applied: 1, failed: failures(2) })

    const banner = host.querySelector('[role="status"]')!
    const lines = Array.from(banner.querySelectorAll("div > div")).map((el) =>
      el.textContent?.trim()
    )

    expect(lines).toContain("1 resolved.")
    expect(lines).toContain(
      "TKT-1001 was not — It is already resolved. It stays selected-state open in the queue."
    )
    expect(lines).toContain(
      "TKT-1002 was not — It is already resolved. It stays selected-state open in the queue."
    )
    // Under the cap, so there is no overflow line to read.
    expect(banner.textContent).not.toContain("download the list")
  })

  it("stops at five and hands the rest over as a file", async () => {
    await resolveOneWith({ applied: 1, failed: failures(7) })

    const banner = host.querySelector('[role="status"]')!

    expect(banner.textContent).toContain("and 2 more (download the list)")
    // Five named, and the sixth is not among them.
    expect(banner.textContent).toContain("TKT-1005 was not —")
    expect(banner.textContent).not.toContain("TKT-1006 was not —")
    expect(banner.textContent?.match(/ was not — /g) ?? []).toHaveLength(
      BULK_RESOLVE_LINE_CAP
    )

    // "download the list" is a control, not words — and it writes a real file.
    const control = Array.from(banner.querySelectorAll("button")).find(
      (b) => b.textContent === "download the list"
    )
    expect(control).toBeDefined()

    const anchors: HTMLAnchorElement[] = []
    const created = vi.spyOn(document, "createElement")
    created.mockImplementation(((tag: string) => {
      const el = Object.getPrototypeOf(document).createElement.call(
        document,
        tag
      ) as HTMLElement
      if (tag === "a") anchors.push(el as HTMLAnchorElement)
      return el
    }) as typeof document.createElement)

    const urls = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:not-resolved")
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined)

    await click(control ?? null)

    expect(urls).toHaveBeenCalledOnce()
    expect(anchors.at(0)?.download).toBe(NOT_RESOLVED_FILE_NAME)

    created.mockRestore()
    vi.restoreAllMocks()
  })

  it("asks before it resolves, and stops when the answer is no", async () => {
    mocks.confirm.mockResolvedValue(false)

    await resolveOneWith({ applied: 1, failed: [] })

    expect(mocks.confirm).toHaveBeenCalledOnce()
    expect(mocks.mutate).not.toHaveBeenCalled()
    expect(host.querySelector('[role="status"]')).toBeNull()
    // The selection is still there to try again with.
    expect(byText(selectionText(1))).not.toBeNull()
  })
})
