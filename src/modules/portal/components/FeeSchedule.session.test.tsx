// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  resetKeptSessionDrafts,
  resetSessionDrafts,
  seedSessionDrafts,
} from "@/lib/session/drafts"
import { FeeSchedule } from "@/modules/portal/components/FeeSchedule"
import { FEE_AMOUNT_PLACEHOLDER } from "@/modules/portal/data/feeSchedule"
import {
  feeScheduleKeys,
  type WireFeeSchedule,
} from "@/services/feeScheduleApi"

/**
 * The fee amount an ended session kept: restored once, and then left alone.
 *
 * This is the one composer on the portal whose kept draft cannot be claimed on
 * the first render. The row it belongs to carries the programme type the save is
 * addressed to, so the restore has to wait for the schedule's own read — and
 * that wait is an effect keyed on "are there rows yet". There being rows is NOT
 * a one-way door: `toScheduleCard` reports `groups: null` for a read that
 * FAILED, while React Query keeps the old rows cached, so a background refetch
 * that fails and then succeeds flips the key null and back again.
 *
 * Unspent, the restore fires a second time on that flip and resets the amount
 * the bursar has been typing since — silently, back to the digits the last
 * session left — or reopens an editor they had deliberately cancelled. Neither
 * is provable by reading the source, and both are exactly the loss the warning's
 * "Anything you'd saved stays saved" rules out. So the card mounts here for
 * real, against a schedule that fails in the middle.
 */

const api = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn() }))

vi.mock("@/lib/clients/apiClient", () => ({ default: api }))

const FEE_ID = 11

const SCHEDULE: WireFeeSchedule = {
  session: "2026/2027",
  sessionId: 3,
  groups: [
    {
      type: "Degree (Undergraduate)",
      typeKey: "DEGREE",
      programmeCount: 24,
      studentCount: 8412,
      meta: "24 programmes · 8,412 students",
      fees: [
        {
          id: FEE_ID,
          name: "Tuition",
          // Kobo, as everywhere on this wire: ₦45,000.
          amountMinor: 4_500_000,
          currency: "NGN",
          when: "Each session",
          isActive: true,
        },
      ],
    },
  ],
}

/** A read that failed on the server rather than one it refused. */
const FAILED_READ = { status: 500, message: "Server error (500)" }

const actEnv = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }

let host: HTMLElement
let root: ReturnType<typeof createRoot>
let client: QueryClient

/**
 * Let the query settle and React commit what came back — through real tasks
 * rather than microtasks, because the read's own retry is scheduled on a timer.
 */
const settle = async () => {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

const render = async () => {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <FeeSchedule canManage onRefused={vi.fn()} onNotice={vi.fn()} />
      </QueryClientProvider>
    )
  })
  await settle()
}

const amountBox = () =>
  host.querySelector<HTMLInputElement>(
    `input[placeholder="${FEE_AMOUNT_PLACEHOLDER}"]`
  )

/**
 * Types through the DOM's own value setter, as a keystroke does — React tracks
 * what it last rendered on a mounted input, and a plain assignment moves that
 * tracker too, so the change would look to React like nothing at all.
 */
const typeInto = async (el: HTMLInputElement, value: string) => {
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value"
  )!.set!

  await act(async () => {
    setter.call(el, value)
    el.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

const refetch = async () => {
  await act(async () => {
    await client.refetchQueries({ queryKey: feeScheduleKeys.all })
  })
  await settle()
}

beforeEach(() => {
  actEnv.IS_REACT_ACT_ENVIRONMENT = true
  resetSessionDrafts("portal")
  resetKeptSessionDrafts("portal")
  api.get.mockReset()
  api.get.mockResolvedValue(SCHEDULE)
  // The read's own rule, `retryScheduleRead`, allows one retry of a failure that
  // was not a refusal; with no delay that retry lands inside the same settle.
  client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  client.clear()
})

describe("a fee amount an ended session kept", () => {
  it("reopens the row it was typed against, with the digits in it", async () => {
    seedSessionDrafts("portal", { [`fsDraft:${FEE_ID}`]: "45000" })

    await render()

    expect(amountBox()?.value).toBe("45000")
  })

  it("is spent, so a read that fails and returns cannot undo the typing", async () => {
    seedSessionDrafts("portal", { [`fsDraft:${FEE_ID}`]: "45000" })

    await render()
    expect(amountBox()?.value).toBe("45000")

    // The registrar is back on their kept figure and types it up to the fee they
    // actually meant to set.
    await typeInto(amountBox()!, "52000")
    expect(amountBox()?.value).toBe("52000")

    // A window-focus refetch fails — twice, because the read retries once — and
    // the card reports no rows while the cache still holds them.
    api.get.mockRejectedValueOnce(FAILED_READ)
    api.get.mockRejectedValueOnce(FAILED_READ)
    await refetch()
    expect(amountBox()).toBeNull()

    // And the next read comes back. The rows arriving a second time is not a
    // second sign-in: what is in the box is what they typed.
    await refetch()
    expect(amountBox()?.value).toBe("52000")
  })

  it("is not offered again to the next card that mounts", async () => {
    seedSessionDrafts("portal", { [`fsDraft:${FEE_ID}`]: "45000" })

    await render()
    expect(amountBox()?.value).toBe("45000")

    await act(async () => root.unmount())
    host.remove()

    await render()

    // A draft restored is a draft spent: the rows are there and the editor is
    // closed, rather than reopening on the last session's figure.
    expect(amountBox()).toBeNull()
  })
})
