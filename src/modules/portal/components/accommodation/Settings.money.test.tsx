// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest"
import { createRoot } from "react-dom/client"
import { act } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"

import { Accommodation } from "@/modules/portal/components/accommodation/Accommodation"
import {
  accommodationApi,
  accommodationKeys,
  type CycleOverview,
  type CycleRow,
  type CycleWithFees,
} from "@/services/accommodationApi"
import { feeManagementKeys } from "@/services/feeManagementApi"

/**
 * THE CYCLE & SETTINGS SAVE, DRIVEN FOR WHAT IT DOES TO MONEY AND TO MAPS.
 *
 * `Settings.save.test.tsx` proves the wiring: the body, the 409, the
 * repopulate, the discard of a draft whose row moved. This file drives the two
 * things that only show up in the AMOUNTS and in the key SETS, both of which
 * the `PUT`'s replace makes expensive and neither of which a single save can
 * expose:
 *
 *  - A PRICE CARRYING KOBO, through a save about something else, TWICE. The
 *    drawn box is whole naira; `amount_minor` is kobo. A fix that reads the
 *    exact amount off the served row holds for one save and can still lose the
 *    kobo on the next, so the second save is the case that matters.
 *  - A DRAFT TYPED OVER AN EARLIER READ. `eligibleLevels` and the switched-on
 *    half of `priorityGroups` are the draft's alone — no served-row lookup
 *    rescues them the way the fee map's does — so a stale draft DELETES a
 *    level and a tier another officer just added. The replace keeps no copy.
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
  checkinTo: null,
  ranAt: null,
  autoOffersFreedBeds: false,
  refundPercent: 100,
  methodEditable: true,
}

const money = (minor: number) => ({ minor, display: String(minor) })

const feeRow = (roomType: string, minor: number, feeTypeId: number) => ({
  roomType,
  amount: money(minor),
  bedsPerRoom: 2,
  label: roomType,
  feeTypeId,
  billable: true,
})

/**
 * THREE PRICES THE DRAWN BOX CANNOT SPELL: ₦120,000.50, ₦100,000.01 and
 * ₦180,000.99 all draw as whole naira, so each one is a row whose last unit
 * only the served amount knows.
 */
const kobo: CycleWithFees = {
  ...cycle,
  fees: [
    feeRow("ens2", 18_000_099, 31),
    feeRow("std2", 10_000_001, 30),
    feeRow("std4", 12_000_050, 29),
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

/** The surface on the Cycle & settings tab, every read already in the cache. */
async function mount(row: CycleWithFees) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Infinity, gcTime: Infinity },
    },
  })

  client.setQueryData(accommodationKeys.cycles(), [cycle])
  client.setQueryData(accommodationKeys.cycle(cycle.id), row)
  client.setQueryData(accommodationKeys.halls(), [])
  client.setQueryData(accommodationKeys.overview(cycle.id), overview)
  client.setQueryData(feeManagementKeys.sessionDetail(cycle.sessionId), {
    name: "2026/2027",
    endDate: null,
  })

  const notices: string[] = []
  const host = document.createElement("div")
  document.body.appendChild(host)

  await act(async () => {
    createRoot(host).render(
      <QueryClientProvider client={client}>
        <Accommodation
          school="University of Lagos"
          canManage
          canManageResidents
          canManageMaintenance
          canManageRequests
          canManageMoney
          onNotice={(text) => notices.push(text)}
          onRefused={() => {}}
          onRaiseTicket={() => {}}
        />
      </QueryClientProvider>
    )
  })

  await click(host, "Cycle & settings")

  return { host, client, notices }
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

/** `refreshAll()` verbatim, then a turn for the cache to notify its observers. */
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

describe("a save about the offer window, over prices carrying kobo", () => {
  it("carries every untouched row's exact minor amount", async () => {
    const saveSettings = vi
      .spyOn(accommodationApi, "saveSettings")
      .mockResolvedValue({ data: kobo })

    const { host } = await mount(kobo)

    await click(host, "24 hours")
    await click(host, "Save settings")

    const body = saveSettings.mock.calls[0][1]

    expect(body.offerHours).toBe(24)
    expect(body.fees.std4.amountMinor).toBe(12_000_050)
    expect(body.fees.std2.amountMinor).toBe(10_000_001)
    expect(body.fees.ens2.amountMinor).toBe(18_000_099)

    // Integers on the wire, not a rounded naira figure nor a float.
    const wire = JSON.stringify(body.fees)

    expect(wire).toContain('"amountMinor":12000050')
    expect(wire).toContain('"amountMinor":10000001')
    expect(wire).toContain('"amountMinor":18000099')
    expect(wire).not.toContain(".")
  })

  /** The largest amount the box's own digits reach, to the last kobo. */
  it("carries a price at the top of the drawn box's range", async () => {
    const big: CycleWithFees = {
      ...cycle,
      fees: [feeRow("std4", 99_999_999, 29)],
    }
    const saveSettings = vi
      .spyOn(accommodationApi, "saveSettings")
      .mockResolvedValue({ data: big })

    const { host } = await mount(big)

    await click(host, "24 hours")
    await click(host, "Save settings")

    expect(saveSettings.mock.calls[0][1].fees.std4.amountMinor).toBe(99_999_999)
  })

  /*
   * THE DISCRIMINATING HALF: the served amount is not the answer for every
   * row. The one box the officer typed in sends their digits, or the box is
   * inert — and its neighbours still keep their kobo.
   */
  it("sends the typed row's digits while its neighbours keep their kobo", async () => {
    const saveSettings = vi
      .spyOn(accommodationApi, "saveSettings")
      .mockResolvedValue({ data: kobo })

    const { host } = await mount(kobo)

    // The drawn order is std4, std2, ens2 — box 1 is std2.
    await typeInto(feeBoxes(host)[1], "155000")
    await click(host, "Save settings")

    const body = saveSettings.mock.calls[0][1]

    expect(body.fees.std2.amountMinor).toBe(15_500_000)
    expect(body.fees.std4.amountMinor).toBe(12_000_050)
    expect(body.fees.ens2.amountMinor).toBe(18_000_099)
  })

  /*
   * TWICE IN A ROW, because a fix that holds for one save and loses the kobo
   * on the next is the same bug moved. The second save repopulates from the
   * first's response, which is how this page reconciles the replace.
   */
  it("still carries the kobo on a second save, after the first has landed", async () => {
    const saved: CycleWithFees = {
      ...kobo,
      offerHours: 24,
      fees: [
        feeRow("ens2", 18_000_099, 31),
        feeRow("std2", 15_500_000, 30),
        feeRow("std4", 12_000_050, 29),
      ],
    }
    const saveSettings = vi
      .spyOn(accommodationApi, "saveSettings")
      .mockResolvedValue({ data: saved })

    const { host } = await mount(kobo)

    await typeInto(feeBoxes(host)[1], "155000")
    await click(host, "Save settings")

    expect(saveSettings.mock.calls[0][1].fees.std4.amountMinor).toBe(12_000_050)

    await click(host, "48 hours")
    await click(host, "Save settings")

    expect(saveSettings).toHaveBeenCalledTimes(2)

    const second = saveSettings.mock.calls[1][1]

    expect(second.offerHours).toBe(48)
    expect(second.fees.std4.amountMinor).toBe(12_000_050)
    expect(second.fees.ens2.amountMinor).toBe(18_000_099)
    expect(second.fees.std2.amountMinor).toBe(15_500_000)
  })

  /*
   * AND ACROSS A REAL RE-READ between the two saves, not only across the
   * response the page reconciles from: `refreshAll()` runs after every other
   * write on this page, so the second save's form is often a fresh read.
   */
  it("still carries the kobo on a save after a re-read", async () => {
    vi.spyOn(accommodationApi, "cycles").mockResolvedValue([cycle])
    vi.spyOn(accommodationApi, "overview").mockResolvedValue(overview)
    vi.spyOn(accommodationApi, "halls").mockResolvedValue([])
    vi.spyOn(accommodationApi, "cycle").mockResolvedValue(kobo)
    const saveSettings = vi
      .spyOn(accommodationApi, "saveSettings")
      .mockResolvedValue({ data: kobo })

    const { host, client } = await mount(kobo)

    await refreshAll(client)

    await click(host, "24 hours")
    await click(host, "Save settings")

    const body = saveSettings.mock.calls[0][1]

    expect(body.fees.std4.amountMinor).toBe(12_000_050)
    expect(body.fees.std2.amountMinor).toBe(10_000_001)
    expect(body.fees.ens2.amountMinor).toBe(18_000_099)
  })
})

describe("a draft typed over an earlier read of the cycle", () => {
  /*
   * THE FIELDS ONLY THE DRAFT CARRIES. The fee map takes an untouched row's
   * amount off the cycle being saved, so it survives a stale draft on its own.
   * `eligibleLevels` and the switched-on half of `priorityGroups` do not: they
   * are sent from the draft alone, and the `PUT` replaces, so a draft typed
   * over read 1 DELETES a level and a tier read 2 gained.
   */
  it("cannot delete a level or a tier the newer read gained", async () => {
    const read2: CycleWithFees = {
      ...kobo,
      eligibleLevels: { "100L": true, "200L": true, "300L": true },
      priorityGroups: { medical: true, union: false, sports: true },
    }

    vi.spyOn(accommodationApi, "cycles").mockResolvedValue([cycle])
    vi.spyOn(accommodationApi, "overview").mockResolvedValue(overview)
    vi.spyOn(accommodationApi, "halls").mockResolvedValue([])
    vi.spyOn(accommodationApi, "cycle").mockResolvedValue(read2)
    const saveSettings = vi
      .spyOn(accommodationApi, "saveSettings")
      .mockResolvedValue({ data: read2 })

    const { host, client } = await mount(kobo)

    await click(host, "24 hours")
    await refreshAll(client)
    await click(host, "24 hours")
    await click(host, "Save settings")

    const body = saveSettings.mock.calls[0][1]

    expect(body.eligibleLevels["300L"]).toBe(true)
    expect(body.priorityGroups.sports).toBe(true)
  })

  /*
   * MID-EDIT, the discard is the DRAWN behaviour and nothing else: the boxes
   * go back to the server's values, the Discard link leaves, Save is refused.
   * There is no sentence for "the cycle moved under your form" in the canvas,
   * so this asserts that none was written — nothing on the bell, and no word
   * on screen that was not there before.
   */
  it("discards in the drawn way, and says nothing that was not drawn", async () => {
    const read2: CycleWithFees = {
      ...kobo,
      appCloseAt: new Date(2026, 10, 29).toISOString(),
    }

    vi.spyOn(accommodationApi, "cycles").mockResolvedValue([cycle])
    vi.spyOn(accommodationApi, "overview").mockResolvedValue(overview)
    vi.spyOn(accommodationApi, "halls").mockResolvedValue([])
    vi.spyOn(accommodationApi, "cycle").mockResolvedValue(read2)

    const { host, client, notices } = await mount(kobo)

    await typeInto(feeBoxes(host)[0], "130000")
    expect(host.textContent).toContain("Discard")

    const before = host.textContent ?? ""

    await refreshAll(client)

    const after = host.textContent ?? ""

    expect(feeBoxes(host)[0].value).toBe("120000")
    expect(after).not.toContain("Discard")
    expect(buttonLabelled(host, "Save settings")?.disabled).toBe(true)

    expect(notices).toEqual([])
    expect(
      after
        .split(/(?<=[.·])\s*/)
        .filter((part) => part.length > 3 && !before.includes(part))
    ).toEqual([])
  })
})

describe("a draft that differs from clean without changing the body", () => {
  const onlyStd4: CycleWithFees = {
    ...cycle,
    fees: [feeRow("std4", 12_000_000, 29)],
  }

  /*
   * A ZERO IN AN UNPRICED BOX. `roomTypeFeeFor()` reads `<= 0` as "not
   * priced", so the save omits the key either way and the body does not move —
   * which is the only question the dirty flag asks.
   */
  it("is clean when an unpriced box is typed with a zero", async () => {
    const saveSettings = vi.spyOn(accommodationApi, "saveSettings")

    const { host } = await mount(onlyStd4)

    await typeInto(feeBoxes(host)[2], "0")

    expect(host.textContent).not.toContain("Discard")
    expect(buttonLabelled(host, "Save settings")?.disabled).toBe(true)

    await click(host, "Save settings")

    expect(saveSettings).not.toHaveBeenCalled()
  })

  /** Leading zeros: a different draft string, the same amount on the wire. */
  it("is clean when a priced box is retyped with leading zeros", async () => {
    const { host } = await mount(onlyStd4)

    await typeInto(feeBoxes(host)[0], "00120000")

    expect(host.textContent).not.toContain("Discard")
    expect(buttonLabelled(host, "Save settings")?.disabled).toBe(true)
  })

  /** And the plain round trip, which has to leave the form clean too. */
  it("is clean when a level is toggled off and back on", async () => {
    const { host } = await mount(kobo)

    await click(host, "100L")
    expect(host.textContent).toContain("Discard")

    await click(host, "100L")

    expect(host.textContent).not.toContain("Discard")
    expect(buttonLabelled(host, "Save settings")?.disabled).toBe(true)
  })
})
