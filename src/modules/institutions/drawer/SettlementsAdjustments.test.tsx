// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  waivers: vi.fn(),
  codes: vi.fn(),
  removeWaiver: vi.fn(),
  switchCode: vi.fn(),
  deleteCode: vi.fn(),
}))

vi.mock(
  "@/modules/platform-adjustments/hooks/use-platform-adjustments",
  () => ({
    useTenantWaivers: (tenantId: number) => mocks.waivers(tenantId),
    useTenantDiscountCodes: (tenantId: number) => mocks.codes(tenantId),
    useRemoveWaiver: () => mocks.removeWaiver(),
    useSwitchDiscountCode: () => mocks.switchCode(),
    useDeleteDiscountCode: () => mocks.deleteCode(),
  })
)

import { SettlementsAdjustments } from "@/modules/institutions/drawer/SettlementsAdjustments"

/**
 * The adjustments half MOUNTED (:158-204).
 *
 * SettlementsAdjustments.test.ts holds the sentences. This checks the three
 * cards are there, the two that are NOT are not, and that the controls
 * reach the right row.
 */
const WAIVER = {
  id: 11,
  matricNumber: "U/2026/001",
  feeTypeId: 3,
  feeName: "Tuition",
  coversEveryFee: false,
  percent: 50,
  kind: "Scholarship",
  reason: "State scholarship board",
  grantedByName: "A. Rivera",
  grantedAt: "2026-10-11T09:12:00+01:00",
  alreadyRegistered: false,
}

const CODE = {
  id: 22,
  code: "EARLYBIRD",
  feeTypeId: null,
  feeName: null,
  coversEveryFee: true,
  mode: "pct",
  value: "10%",
  maxUses: 0,
  timesUsed: 14,
  expiresOn: null,
  isActive: true,
  createdByName: "A. Rivera",
  createdAt: "2026-10-11T09:12:00+01:00",
}

function answer(data: unknown[]) {
  return { data, isPending: false, error: null }
}

function actMock(fn: ReturnType<typeof vi.fn>) {
  return { mutate: fn, isPending: false, error: null }
}

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
let removed: ReturnType<typeof vi.fn>
let switched: ReturnType<typeof vi.fn>
let deleted: ReturnType<typeof vi.fn>

beforeEach(() => {
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)

  removed = vi.fn()
  switched = vi.fn()
  deleted = vi.fn()

  mocks.waivers.mockReturnValue(answer([WAIVER]))
  mocks.codes.mockReturnValue(answer([CODE]))
  mocks.removeWaiver.mockReturnValue(actMock(removed))
  mocks.switchCode.mockReturnValue(actMock(switched))
  mocks.deleteCode.mockReturnValue(actMock(deleted))
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

async function open() {
  await act(async () => {
    root.render(<SettlementsAdjustments tenantId={7} />)
  })
}

function button(label: string) {
  return Array.from(host.querySelectorAll("button")).find(
    (b) => b.textContent?.trim() === label
  )
}

describe("§ the adjustments half", () => {
  it("stands the three cards it can, in the drawn order", async () => {
    await open()

    const text = host.textContent ?? ""
    const order = ["Late fees", "Waivers & scholarships", "Discount codes"]

    let at = -1
    for (const heading of order) {
      const next = text.indexOf(heading, at + 1)
      expect(next, `${heading} is missing or out of order`).toBeGreaterThan(at)
      at = next
    }
  })

  it("carries the Late fees card's two sentences whole", async () => {
    // Pure copy with no data behind it — the one card here that needs no
    // endpoint, because late fees are a per-fee contract term.
    await open()

    const text = host.textContent ?? ""

    expect(text).toContain(
      "Set per fee in Fees & contract: a surcharge added once, a set number of days after that fee's due date."
    )
    expect(text).toContain(
      'Registration forms → Settings → "Accept late registrations until".'
    )
  })

  it("reads both lists for the school it was given", async () => {
    await open()

    expect(mocks.waivers).toHaveBeenCalledWith(7)
    expect(mocks.codes).toHaveBeenCalledWith(7)
  })

  it("draws a waiver row with its matric, its line and its sub-line", async () => {
    await open()

    const text = host.textContent ?? ""

    expect(text).toContain("U/2026/001")
    expect(text).toContain("Scholarship 50% off Tuition")
    expect(text).toContain("State scholarship board · A. Rivera · 11 Oct 2026")
  })

  it("removes the waiver whose row was pressed", async () => {
    mocks.waivers.mockReturnValue(
      answer([WAIVER, { ...WAIVER, id: 12, matricNumber: "U/2026/002" }])
    )

    await open()

    const removes = Array.from(host.querySelectorAll("button")).filter(
      (b) => b.textContent?.trim() === "Remove"
    )

    expect(removes).toHaveLength(2)

    await act(async () => {
      removes[1]!.click()
    })

    // The SECOND row's id, not the first — a handler closing over the wrong
    // row would withdraw somebody else's scholarship.
    expect(removed).toHaveBeenCalledWith({ tenantId: 7, waiverId: 12 })
  })

  it("draws a code row with its switch in the right position", async () => {
    await open()

    const toggle = host.querySelector('[role="switch"]')

    expect(toggle?.getAttribute("aria-checked")).toBe("true")
    expect(host.textContent).toContain("EARLYBIRD")
    expect(host.textContent).toContain("10% off All fees")
    expect(host.textContent).toContain("14 used")
  })

  it("switches a code to the opposite of what it is", async () => {
    mocks.codes.mockReturnValue(answer([{ ...CODE, isActive: false }]))

    await open()

    const toggle = host.querySelector('[role="switch"]') as HTMLButtonElement

    expect(toggle.getAttribute("aria-checked")).toBe("false")

    await act(async () => {
      toggle.click()
    })

    expect(switched).toHaveBeenCalledWith({
      tenantId: 7,
      codeId: 22,
      payload: { isActive: true },
    })
  })

  it("asks for the code to go, and lets the server decide what that means", async () => {
    await open()

    await act(async () => {
      button("Delete")!.click()
    })

    expect(deleted).toHaveBeenCalledWith({ tenantId: 7, codeId: 22 })
  })

  /**
   * NO EMPTY STATE, which is the drawn behaviour and not an omission here:
   * the canvas puts the row list straight under the paragraph with no guard
   * between them, so a school with no waivers shows the paragraph and the
   * card stops.
   */
  it("shows the paragraph and nothing else when there is nothing to list", async () => {
    mocks.waivers.mockReturnValue(answer([]))
    mocks.codes.mockReturnValue(answer([]))

    await open()

    const text = host.textContent ?? ""

    expect(text).toContain(
      "Applied automatically when that matric number registers."
    )
    expect(text).toContain("Students type a code at Review & submit.")
    expect(host.querySelector('[role="switch"]')).toBeNull()
    expect(button("Remove")).toBeUndefined()
  })

  it("says the server's words when a list cannot be read", async () => {
    mocks.waivers.mockReturnValue({
      data: undefined,
      isPending: false,
      error: new Error("Network Error"),
    })

    await open()

    expect(host.textContent).toContain("Network Error")
    // The other card is unaffected — one failed read is not a failed tab.
    expect(host.textContent).toContain("EARLYBIRD")
  })

  /**
   * THE TWO COMPOSERS AND THE LOG ARE NOT DRAWN, each for a reason that is
   * not a choice, so each is asserted absent rather than left to be noticed
   * missing. The fee selects need a list of a school's fee types and no
   * console endpoint serves one; the log has no endpoint at all.
   */
  it("draws neither composer, nor the adjustment log", async () => {
    await open()

    const text = host.textContent ?? ""

    expect(button("Add waiver")).toBeUndefined()
    expect(button("Create code")).toBeUndefined()
    expect(text).not.toContain("Adjustment log")
    expect(text).not.toContain("No changes yet.")
  })
})
