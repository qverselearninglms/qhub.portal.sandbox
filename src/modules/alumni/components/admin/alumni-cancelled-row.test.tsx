// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { CancelledList } from "@/modules/alumni/components/admin/alumni-events-tab"
import type { AlumniOfficeEventRow } from "@/modules/alumni/types"

/**
 * THE CANCELLED EVENT ROW — B223 §3.
 *
 * ===================================================================
 * WHAT ONLY A MOUNT PROVES HERE
 * ===================================================================
 * §3 turns "Only mark it after the money has moved." from a TOOLTIP into a
 * CONFIRM: pressing Mark refunded swaps the button for the sentence and two
 * controls, and "nothing is recorded until the second press."
 *
 * That last clause is the whole ruling and it is invisible to a static render.
 * The shipped code had the sentence in a `title` attribute — present in the
 * markup, readable by a snapshot test, and it stopped nothing: one press
 * recorded the refund. So these cases COUNT THE MUTATIONS rather than assert
 * the sentence is on screen.
 */

const mutate = vi.fn()

vi.mock("@/modules/alumni/hooks/use-alumni-mutations", () => ({
  useMarkRefunded: () => ({ mutate, isPending: false }),
  useCancelEvent: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteDraft: () => ({ mutate: vi.fn(), isPending: false }),
  usePublishEvent: () => ({ mutate: vi.fn(), isPending: false }),
}))

function row(over: Partial<AlumniOfficeEventRow> = {}): AlumniOfficeEventRow {
  return {
    id: 7,
    title: "Homecoming dinner",
    startsAt: "2027-02-01T18:00:00+01:00",
    endsAt: null,
    locationKind: "IN_PERSON",
    venue: "Main hall",
    link: null,
    description: null,
    capacity: 100,
    price: 15000,
    memberPrice: null,
    status: "CANCELLED",
    going: 2,
    priceLocked: true,
    ticketsSold: 2,
    refundsToMake: 1,
    refunds: [
      { id: 31, name: "Ada Obi", amount: 15000, how: "card", done: false },
    ],
    ...over,
  }
}

async function mount(rows: AlumniOfficeEventRow[]): Promise<HTMLElement> {
  const host = document.createElement("div")
  document.body.append(host)

  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })

  await act(async () => {
    createRoot(host).render(
      <QueryClientProvider client={client}>
        <CancelledList rows={rows} />
      </QueryClientProvider>
    )
  })

  return host
}

function buttonSaying(host: HTMLElement, words: string): HTMLButtonElement {
  const found = [...host.querySelectorAll("button")].find(
    (b) => (b.textContent ?? "").trim() === words
  )

  if (found === undefined) {
    throw new Error(
      `No button reading "${words}". Buttons: ${[
        ...host.querySelectorAll("button"),
      ]
        .map((b) => `"${(b.textContent ?? "").trim()}"`)
        .join(", ")}`
    )
  }

  return found as HTMLButtonElement
}

describe("the cancelled row's refunds", () => {
  beforeEach(() => {
    mutate.mockClear()
    document.body.innerHTML = ""
  })

  it("records nothing on the first press", async () => {
    const host = await mount([row()])

    await act(async () => {
      buttonSaying(host, "Mark refunded").click()
    })

    expect(mutate).not.toHaveBeenCalled()
    expect(host.textContent).toContain(
      "Only mark it after the money has moved."
    )
    expect(host.textContent).toContain("Not yet")
  })

  it("records it on the second press", async () => {
    const host = await mount([row()])

    await act(async () => {
      buttonSaying(host, "Mark refunded").click()
    })

    await act(async () => {
      buttonSaying(host, "Mark refunded").click()
    })

    expect(mutate).toHaveBeenCalledTimes(1)
    expect(mutate).toHaveBeenCalledWith({ eventId: 7, refundId: 31 })
  })

  /**
   * "Not yet" HAS TO PUT IT BACK, not merely hide the sentence. An officer who
   * backs out and changes their mind must get the same two presses again — a
   * build that cleared the sentence but left the primary armed would record the
   * refund on what looks like a first press.
   */
  it("goes back to one button on Not yet, and still asks twice after that", async () => {
    const host = await mount([row()])

    await act(async () => {
      buttonSaying(host, "Mark refunded").click()
    })

    await act(async () => {
      buttonSaying(host, "Not yet").click()
    })

    expect(host.textContent).not.toContain(
      "Only mark it after the money has moved."
    )
    expect(mutate).not.toHaveBeenCalled()

    await act(async () => {
      buttonSaying(host, "Mark refunded").click()
    })

    expect(mutate).not.toHaveBeenCalled()
  })

  /**
   * §3's free-event row: the bare word, plus the line that says why there is
   * nothing to do. Without it the row is CANCELLED over blank space, which
   * reads as a list that failed to load.
   */
  it("tells the officer a free event owes nobody anything", async () => {
    const host = await mount([row({ price: 0, refundsToMake: 0, refunds: [] })])

    expect(host.textContent).toContain("CANCELLED")
    expect(host.textContent).toContain(
      "A free event, so there's nothing to refund. Everyone going was told."
    )
    expect(host.textContent).not.toContain("ALL REFUNDED")
  })

  /**
   * THE SINGULAR, which §3 confirms as written. One refund reads "1 REFUND TO
   * MAKE" and two read "2 REFUNDS TO MAKE": a build that always pluralised
   * would pass any single-count assertion.
   */
  it("counts one refund in the singular and two in the plural", async () => {
    const one = await mount([row()])
    expect(one.textContent).toContain("CANCELLED · 1 REFUND TO MAKE")

    document.body.innerHTML = ""

    const two = await mount([
      row({
        refundsToMake: 2,
        refunds: [
          { id: 31, name: "Ada Obi", amount: 15000, how: "card", done: false },
          { id: 32, name: "Bem Tar", amount: 15000, how: null, done: false },
        ],
      }),
    ])

    expect(two.textContent).toContain("CANCELLED · 2 REFUNDS TO MAKE")
  })

  it("says how a refund was paid, in the drawn wording", async () => {
    const host = await mount([row()])

    expect(host.textContent).toContain("paid by card")
  })

  it("reads ALL REFUNDED once every refund is marked", async () => {
    const host = await mount([
      row({
        refundsToMake: 0,
        refunds: [
          { id: 31, name: "Ada Obi", amount: 15000, how: "card", done: true },
        ],
      }),
    ])

    expect(host.textContent).toContain("CANCELLED · ALL REFUNDED")
    expect(host.textContent).not.toContain("Not yet")
  })
})
