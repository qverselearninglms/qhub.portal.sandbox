// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { GoLiveChecklistCard } from "@/modules/institutions/drawer/GoLiveChecklistCard"
import type { GoLive } from "@/modules/institutions/drawer/GoLiveChecklistCard"

/**
 * B206 §6 — THE ROW TICKS ITSELF.
 *
 * "On returning to Overview, by the banner button or the drawer menu, re-read
 * the checklist so a row fixed on the other tab shows ✓ straight away."
 *
 * ===================================================================
 * WHY THIS NEEDS A REAL QueryClient
 * ===================================================================
 * `GoLiveChecklistCard.test.ts` mocks `@tanstack/react-query` wholesale and
 * renders through `renderToStaticMarkup`, so there is no cache, no remount and
 * no staleness in it at all — every assertion there is about what the card
 * draws from a value handed to it. A policy about when a query REFETCHES is
 * invisible to that file: delete `staleTime` and all 24 of its tests still
 * pass. So this is a second file rather than a case in that one.
 *
 * The mutation this guards: drop `staleTime: 0` (or `refetchOnMount`) from the
 * read and the global two-minute default in `Providers.tsx` takes over. A
 * staff member who jumps to Payments, names an account and comes back lands
 * inside that window, gets the cached answer, and the row they just satisfied
 * still reads ✕ — which is precisely the promise §6 makes.
 */

const mocks = vi.hoisted(() => ({ get: vi.fn() }))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: (...args: unknown[]) => mocks.get(...args) },
}))

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

const actEnv = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }

actEnv.IS_REACT_ACT_ENVIRONMENT = true

/**
 * THE ROW UNDER TEST IS FIXED ON ANOTHER TAB, deliberately.
 *
 * B207: "Verify §6 against a row fixed on another tab, not row 2." Row 2 is
 * the short name, and `ShortNameCard` invalidates the `["institutions",
 * tenantId]` prefix on save — so row 2 would tick itself with or without this
 * card's freshness policy, and a test built on it passes against the bug.
 *
 * `bursary_contact` is fixed on Settlements, by a card that has never heard of
 * this query. Nothing invalidates on its behalf. If the row ticks, it is
 * because the checklist was re-read.
 */
const checklist = (bursaryDone: boolean): GoLive => ({
  ready: false,
  done: bursaryDone ? 2 : 1,
  total: 12,
  items: [
    {
      key: "contract_published",
      label: "Contract published",
      state: "done",
      detail: null,
    },
    {
      key: "bursary_contact",
      label: "Bursary contact added",
      state: bursaryDone ? "done" : "todo",
      detail: null,
    },
  ],
})

let host: HTMLElement
let root: ReturnType<typeof createRoot>
let client: QueryClient

beforeEach(() => {
  mocks.get.mockReset()
  /*
   * THE CLIENT IS SHARED ACROSS BOTH MOUNTS, which is the whole point: a fresh
   * client per mount has an empty cache, so a stale-serving card would look
   * like a fresh one and the test would pass against the bug it exists to
   * catch. One client, two mounts — the drawer's own shape.
   */
  client = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        // The production default, reproduced here deliberately. Without it
        // this test runs against react-query's own default and proves
        // nothing about the app.
        staleTime: 1000 * 60 * 2,
      },
    },
  })
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

const mount = async () => {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)

  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <GoLiveChecklistCard
          tenantId={41}
          schoolName="University of Lagos"
          onJump={() => {}}
        />
      </QueryClientProvider>
    )
  })

  // The read resolves after mount, so the first paint is the empty one. Run to
  // a MACROTASK rather than a fixed number of microticks — how many the query
  // layer needs is not this test's business. The module's own shape, from
  // ConfigurationHistoryCard.test.tsx.
  for (let round = 0; round < 5; round += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

const unmount = async () => {
  await act(async () => root.unmount())
  host.remove()
}

describe("B206 §6 · returning to Overview re-reads the checklist", () => {
  it("refetches on remount even inside the global stale window", async () => {
    mocks.get.mockResolvedValue({ data: checklist(false) })

    await mount()
    expect(mocks.get).toHaveBeenCalledTimes(1)

    await unmount()

    // The staff member named the bursary contact on Settlements. No
    // invalidation reaches this query — that card has never heard of it.
    mocks.get.mockResolvedValue({ data: checklist(true) })

    await mount()

    // Two reads, not one. Under the inherited two-minute staleTime this is 1,
    // and the card paints the row it already had.
    expect(mocks.get).toHaveBeenCalledTimes(2)
  })

  it("paints the row that was fixed elsewhere, not the cached one", async () => {
    mocks.get.mockResolvedValue({ data: checklist(false) })
    await mount()

    // Asserted against its opposite: the ✕ must be there first, or the ✓
    // assertion below could pass on a card that never showed anything else.
    expect(host.textContent).toContain("✕")

    await unmount()
    mocks.get.mockResolvedValue({ data: checklist(true) })
    await mount()

    expect(host.textContent).not.toContain("✕")
    expect(host.textContent).toContain("✓")
  })
})
