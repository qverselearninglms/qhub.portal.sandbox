// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest"
import { createRoot } from "react-dom/client"
import { act } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"

import { Accommodation } from "@/modules/portal/components/accommodation/Accommodation"
import {
  SAVE_NOTICE,
  pickOfferHours,
  settingsDraft,
  settingsSaveRequest,
} from "@/modules/portal/data/accommodationSettings"
import { errorStatus, serverWords } from "@/lib/api-error"
import { ApiClientError } from "@/lib/clients/apiClient"
import {
  accommodationApi,
  accommodationKeys,
  type CycleOverview,
  type CycleRow,
  type CycleWithFees,
} from "@/services/accommodationApi"
import { feeManagementKeys } from "@/services/feeManagementApi"

/**
 * THE CYCLE & SETTINGS SAVE, END TO END THROUGH THE PAGE THAT OWNS IT.
 *
 * The data module's own suite proves what the request body is; the tab's
 * render suite proves which controls are live. Neither can prove the two
 * things that are only true of the wiring, and both of which are expensive:
 *
 *  - A 409 — the method freeze, which is the one refusal this form can walk
 *    into by drawing a chip the server will not take — reaches `onRefused`,
 *    the reporter the page renders VERBATIM, and puts no "saved" line on the
 *    bell.
 *  - A success repopulates the form FROM THE RESPONSE. The save REPLACES the
 *    fee map, so only the answer knows which room types survived it; a form
 *    that kept its draft, or re-read the cycle, would be showing something
 *    else.
 */

const actEnv = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
actEnv.IS_REACT_ACT_ENVIRONMENT = true

const cycle: CycleRow = {
  id: 7,
  sessionId: 3,
  phase: "open",
  method: "priority",
  offerHours: 72,
  ballotSeed: 4127,
  eligibleLevels: { "100L": true, "200L": true },
  priorityGroups: { medical: true, union: false },
  appOpenAt: new Date(2026, 9, 1).toISOString(),
  appCloseAt: new Date(2026, 9, 17).toISOString(),
  allocDate: new Date(2026, 9, 19).toISOString(),
  checkinFrom: new Date(2026, 9, 26).toISOString(),
  // One of the five is null, and `present` means the key still goes out.
  checkinTo: null,
  ranAt: null,
  autoOffersFreedBeds: false,
  refundPercent: 100,
  methodEditable: true,
}

const money = (minor: number) => ({ minor, display: "₦" + String(minor / 100) })

/** The three room types the cycle prices, as the read serves them. */
const withFees: CycleWithFees = {
  ...cycle,
  fees: [
    {
      roomType: "ens2",
      amount: money(18_000_000),
      bedsPerRoom: 2,
      label: "En-suite · 2 per room",
      feeTypeId: 31,
      billable: true,
    },
    {
      roomType: "std2",
      amount: money(14_000_000),
      bedsPerRoom: 2,
      label: "Standard · 2 per room",
      feeTypeId: 30,
      billable: true,
    },
    {
      roomType: "std4",
      amount: money(12_000_000),
      bedsPerRoom: 4,
      label: "Standard · 4 per room",
      feeTypeId: 29,
      billable: true,
    },
  ],
}

const overview: CycleOverview = {
  cycle,
  beds: { total: 864, occupied: 760, reserved: 40, vacant: 60, blocked: 4 },
  applications: { live: 92, claimsToReview: 0, byStatus: { SUBMITTED: 80 } },
  money: {
    collected: money(0),
    collectedGross: money(0),
    refunded: money(0),
    refundsDueCount: 0,
    refundsDue: money(0),
  },
  todo: {
    claimsToReview: 0,
    pendingRequests: 0,
    urgentUnassignedRepairs: 0,
    refundsDue: 0,
    disputedConditionReports: 0,
  },
}

type Mounted = {
  host: HTMLElement
  client: QueryClient
  notices: string[]
  refusals: { error: unknown; drawn?: string }[]
}

/**
 * The surface, on the Cycle & settings tab, with EVERY READ ALREADY IN THE
 * CACHE and held fresh.
 *
 * Priming rather than mocking the four reads is the point: nothing in this
 * file may reach the network, and a re-read during the save would be a fetch
 * this suite would see as a cache miss rather than as the quiet refresh it is.
 */
async function mount(canManage = true): Promise<Mounted> {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Infinity, gcTime: Infinity },
    },
  })

  client.setQueryData(accommodationKeys.cycles(), [cycle])
  client.setQueryData(accommodationKeys.cycle(cycle.id), withFees)
  client.setQueryData(accommodationKeys.halls(), [])
  client.setQueryData(accommodationKeys.overview(cycle.id), overview)
  client.setQueryData(feeManagementKeys.sessionDetail(cycle.sessionId), {
    name: "2026/2027",
    endDate: null,
  })

  const notices: string[] = []
  const refusals: { error: unknown; drawn?: string }[] = []

  const host = document.createElement("div")
  document.body.appendChild(host)

  await act(async () => {
    createRoot(host).render(
      <QueryClientProvider client={client}>
        <Accommodation
          school="University of Lagos"
          canManage={canManage}
          canManageResidents={canManage}
          canManageMaintenance={canManage}
          canManageRequests={canManage}
          canManageMoney={canManage}
          onNotice={(text) => notices.push(text)}
          onRefused={(error, drawn) => refusals.push({ error, drawn })}
          onRaiseTicket={() => {}}
        />
      </QueryClientProvider>
    )
  })

  await click(host, "Cycle & settings")

  return { host, client, notices, refusals }
}

const buttonLabelled = (host: HTMLElement, label: string) =>
  [...host.querySelectorAll("button")].find((b) => b.textContent === label)

async function click(host: HTMLElement, label: string) {
  const button = buttonLabelled(host, label)

  expect(button, label).toBeDefined()

  await act(async () => {
    button?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
  })
}

/** The fee boxes are the inputs after the four drawn date boxes. */
const feeBoxes = (host: HTMLElement) =>
  [...host.querySelectorAll("input")].slice(4)

async function typeInto(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value"
  )?.set

  await act(async () => {
    setter?.call(input, value)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

/**
 * `refreshAll()`, verbatim — the one line every other write on this page runs
 * on success — and then a turn of the macrotask queue.
 *
 * The invalidation's own promise settles when the refetches do; the cache
 * notifies its observers on a scheduled batch after that, so without the
 * second turn React has not yet re-rendered on the row that just landed and
 * the DOM still shows the previous one.
 */
async function refreshAll(client: QueryClient) {
  await act(async () => {
    await client.invalidateQueries({ queryKey: accommodationKeys.all })
  })
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

afterEach(() => {
  vi.restoreAllMocks()
  document.body.innerHTML = ""
})

describe("saving the cycle settings", () => {
  it("puts the whole fee map, the draft's change and the server's own dates", async () => {
    const saveSettings = vi
      .spyOn(accommodationApi, "saveSettings")
      .mockResolvedValue({ data: withFees })

    const { host } = await mount()

    await click(host, "24 hours")
    await click(host, "Save settings")

    expect(saveSettings).toHaveBeenCalledTimes(1)

    const [cycleId, body] = saveSettings.mock.calls[0]

    expect(cycleId).toBe(7)
    expect(body.offerHours).toBe(24)

    // EVERY room type the cycle prices, on a save about the offer window —
    // a missing key is a deleted price and an unbillable hall.
    expect(body.fees).toEqual({
      std4: { amountMinor: 12_000_000, feeTypeId: 29 },
      std2: { amountMinor: 14_000_000, feeTypeId: 30 },
      ens2: { amountMinor: 18_000_000, feeTypeId: 31 },
    })

    // The five instants are the cycle's own, the null one included and sent.
    expect(body.appOpenAt).toBe(cycle.appOpenAt)
    expect(body.appCloseAt).toBe(cycle.appCloseAt)
    expect(body.allocDate).toBe(cycle.allocDate)
    expect(body.checkinFrom).toBe(cycle.checkinFrom)
    expect(body.checkinTo).toBe(null)
    expect(Object.keys(body)).toContain("checkinTo")
  })

  it("clears a price by leaving its key out, never by sending a zero", async () => {
    const saveSettings = vi
      .spyOn(accommodationApi, "saveSettings")
      .mockResolvedValue({ data: withFees })

    const { host } = await mount()

    await typeInto(feeBoxes(host)[1], "")
    await click(host, "Save settings")

    const body = saveSettings.mock.calls[0][1]

    expect(Object.keys(body.fees).sort()).toEqual(["ens2", "std4"])
    expect(JSON.stringify(body.fees)).not.toContain('"amountMinor":0')
  })

  /*
   * THE METHOD FREEZE. The model refuses a `method` change once the cycle
   * leaves `METHOD_EDITABLE_PHASES` and the module answers its own 409
   * envelope. `methodEditable` keeps the chips locked while the server says
   * so, but the phase can move under an open form — so the refusal has to
   * arrive somewhere a reader sees it, which is `onRefused`, rendered verbatim.
   */
  it("surfaces a 409 through the page's own refusal path", async () => {
    const refused = new ApiClientError("Conflict", undefined, 409, {
      error: {
        code: "INVALID_STATE_TRANSITION",
        message: "The allocation method is frozen once the cycle is 'offers'.",
      },
    })

    vi.spyOn(accommodationApi, "saveSettings").mockRejectedValue(refused)

    const { host, notices, refusals } = await mount()

    await click(host, "First come, first served")
    await click(host, "Save settings")

    expect(refusals).toHaveLength(1)
    expect(refusals[0].error).toBe(refused)
    // No sentence of this page's own: the server's words or none at all.
    expect(refusals[0].drawn).toBe(undefined)
    expect(errorStatus(refusals[0].error)).toBe(409)
    expect(serverWords(refusals[0].error)).toBe(
      "The allocation method is frozen once the cycle is 'offers'."
    )

    // And nothing said it saved.
    expect(notices).not.toContain(SAVE_NOTICE)

    // The draft survives a refusal, so the officer has not lost the change.
    expect(host.textContent).toContain("Discard")
  })

  /*
   * THE ROUND TRIP. The response here deliberately disagrees with the draft —
   * a 48-hour window and a std4 price nobody typed, which is what a save
   * racing another officer's comes back as — because the form must read the
   * answer and not the question.
   */
  it("repopulates the form from the response, not from the draft", async () => {
    const saved: CycleWithFees = {
      ...withFees,
      offerHours: 48,
      fees: [
        withFees.fees[0],
        { ...withFees.fees[2], amount: money(12_500_000) },
      ],
    }

    vi.spyOn(accommodationApi, "saveSettings").mockResolvedValue({
      data: saved,
    })
    const reread = vi.spyOn(accommodationApi, "cycle")

    const { host, client, notices } = await mount()

    await click(host, "24 hours")
    await typeInto(feeBoxes(host)[1], "")
    await click(host, "Save settings")

    expect(notices).toContain(SAVE_NOTICE)

    // The offer window is the response's 48, not the 24 that was sent.
    expect(buttonLabelled(host, "48 hours")?.style.fontWeight).toBe("600")
    expect(buttonLabelled(host, "24 hours")?.style.fontWeight).toBe("500")

    // std4 is the response's amount, std2 is the price the replace removed,
    // and ens2 is untouched.
    expect(feeBoxes(host).map((i) => i.value)).toEqual(["125000", "", "180000"])

    // The draft is gone with it: nothing left to discard or to save.
    expect(host.textContent).not.toContain("Discard")
    expect(buttonLabelled(host, "Save settings")?.disabled).toBe(true)

    // Reconciled from the response — the cycle was not read again.
    expect(reread).not.toHaveBeenCalled()
    expect(
      client.getQueryData<CycleWithFees>(accommodationKeys.cycle(cycle.id))
    ).toEqual(saved)

    // And the list the header line reads carries the saved row too.
    expect(
      client.getQueryData<CycleRow[]>(accommodationKeys.cycles())?.[0]
        .offerHours
    ).toBe(48)
  })

  /*
   * THE ROW MOVED UNDER AN OPEN FORM.
   *
   * The officer edits the offer window; another officer's write lands and
   * `refreshAll()` invalidates; `GET /cycles/{cycle}` answers a SECOND time
   * with a moved applications-close date and a re-priced std2. The PUT
   * replaces and carries no version or etag, so last-write-wins is the
   * endpoint's and no client can fix it — but a body composed from two reads
   * of the row is this client's own, and it writes read 1's price back over
   * read 2's while echoing read 2's dates.
   */
  it("discards a draft whose row has been re-read, rather than mixing the two", async () => {
    const read2: CycleWithFees = {
      ...withFees,
      appCloseAt: new Date(2026, 10, 29).toISOString(),
      fees: [
        withFees.fees[0],
        { ...withFees.fees[1], amount: money(15_500_000) },
        withFees.fees[2],
      ],
    }

    vi.spyOn(accommodationApi, "cycles").mockResolvedValue([cycle])
    vi.spyOn(accommodationApi, "overview").mockResolvedValue(overview)
    vi.spyOn(accommodationApi, "halls").mockResolvedValue([])
    const reread = vi.spyOn(accommodationApi, "cycle").mockResolvedValue(read2)
    const saveSettings = vi
      .spyOn(accommodationApi, "saveSettings")
      .mockResolvedValue({ data: read2 })

    const { host, client } = await mount()

    await click(host, "24 hours")
    expect(host.textContent).toContain("Discard")

    await refreshAll(client)

    expect(reread).toHaveBeenCalledTimes(1)

    // The form is read 2 throughout: ITS prices beside ITS offer window, and
    // not read 2's dates over read 1's std2.
    expect(feeBoxes(host).map((i) => i.value)).toEqual([
      "120000",
      "155000",
      "180000",
    ])
    expect(buttonLabelled(host, "72 hours")?.style.fontWeight).toBe("600")

    // Which is the drawn Discard behaviour, arrived at by itself: the link
    // has nothing to put back and leaves, and Save has nothing to put.
    expect(host.textContent).not.toContain("Discard")
    expect(buttonLabelled(host, "Save settings")?.disabled).toBe(true)

    // And the next save describes ONE row, to the byte.
    await click(host, "24 hours")
    await click(host, "Save settings")

    const body = saveSettings.mock.calls[0][1]

    expect(body).toEqual(
      settingsSaveRequest(read2, pickOfferHours(settingsDraft(read2), "24"))
    )
    expect(body.appCloseAt).toBe(read2.appCloseAt)
    expect(body.fees.std2.amountMinor).toBe(15_500_000)
  })

  /*
   * A REFRESH THAT CHANGED NOTHING IS NOT A MOVE, and the officer's unsaved
   * change must survive it: `refreshAll()` runs after every write on this
   * page, nearly all of them about halls, residents and repairs. The cache's
   * structural sharing hands back the SAME cycle object when the read returns
   * the same row, so the draft is still a draft of that row.
   */
  it("keeps the draft when the refresh returns the same row", async () => {
    vi.spyOn(accommodationApi, "cycles").mockResolvedValue([cycle])
    vi.spyOn(accommodationApi, "overview").mockResolvedValue(overview)
    vi.spyOn(accommodationApi, "halls").mockResolvedValue([])
    const reread = vi
      .spyOn(accommodationApi, "cycle")
      .mockResolvedValue({ ...withFees, fees: [...withFees.fees] })

    const { host, client } = await mount()

    await click(host, "24 hours")

    await refreshAll(client)

    expect(reread).toHaveBeenCalledTimes(1)
    expect(host.textContent).toContain("Discard")
    expect(buttonLabelled(host, "24 hours")?.style.fontWeight).toBe("600")
  })

  /*
   * THE DRAWN SAVE-TIME CHECK (js:477): the canvas's own sentence, and no
   * request. The endpoint refuses it too — `eligibleLevels` must hold a true —
   * but the officer gets the drawn words rather than a validation error.
   */
  it("refuses a save with no eligible level in the drawn words", async () => {
    const saveSettings = vi.spyOn(accommodationApi, "saveSettings")

    const { host, notices } = await mount()

    await click(host, "100L")
    await click(host, "200L")
    await click(host, "Save settings")

    expect(notices).toContain("Pick at least one eligible level")
    expect(saveSettings).not.toHaveBeenCalled()
  })
})
