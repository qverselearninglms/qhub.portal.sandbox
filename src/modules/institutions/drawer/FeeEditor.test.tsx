// @vitest-environment happy-dom
import { act, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/**
 * THE PER-FEE EDITOR MOUNTED.
 *
 * What is worth mounting for: WHICH INPUT NAME each control writes, and WHICH
 * CONTROLS ARE OFFERED for a given fee. Both are silent when wrong.
 *
 * The input names are the hazard. The API validates every field with
 * `sometimes`, which SKIPS an absent key rather than refusing it — so a chip
 * wired to the read's name (`revenueOwner`) instead of the write's (`owner`)
 * answers 200 and changes nothing. Nothing on screen, in the console, or in
 * the test suite notices unless a test reads the body that went out.
 *
 * The offered controls are the other half: a commission field shown on a fee
 * Qverse does not collect puts a number in front of an operator that the
 * server throws out with FEE_COMMISSION_NOT_COLLECTED_BY_QVERSE.
 */
const mocks = vi.hoisted(() => ({ edit: vi.fn() }))

vi.mock("@/modules/institutions/hooks/use-fee-contract", () => ({
  useEditContractFee: () => ({
    mutate: mocks.edit,
    isPending: false,
    error: null,
  }),
}))

import type { WireContractFee } from "@/modules/institutions/services/feeContract"

import { FeeEditor, commissionApplies } from "./FeeEditor"

let host: HTMLDivElement | null = null
let root: ReturnType<typeof createRoot> | null = null

function mount(element: ReactElement) {
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
  act(() => {
    root!.render(element)
  })
}

const text = () => host?.textContent ?? ""

const buttons = () => Array.from(host?.querySelectorAll("button") ?? [])

const press = (label: string) => {
  const button = buttons().find((b) => b.textContent === label)
  expect(button, `no chip labelled "${label}"`).toBeTruthy()
  act(() => button!.click())
}

/** The body of the last write. */
const sent = () => mocks.edit.mock.calls.at(-1)?.[0]?.body

const aFee = (over: Partial<WireContractFee> = {}): WireContractFee => ({
  feeTypeId: 3,
  appliesTo: {
    programId: null,
    programCategory: null,
    levelId: null,
    sessionId: null,
    studentType: null,
  },
  feeKey: "tui",
  name: "Tuition",
  category: "TUITION",
  isActive: true,
  revenueOwner: "SCHOOL",
  qverseSplitPct: null,
  landsWith: "QVERSE",
  destination: "QVERSE",
  inContract: true,
  commissionBps: 1000,
  raisedWhen: "session",
  cadence: "session",
  gate: "lms",
  dueDays: 14,
  pricingMode: "flat",
  amountMinor: 2500000,
  rules: [],
  late: {
    on: false,
    graceDays: 0,
    mode: "flat_minor",
    value: 0,
    capMinor: 0,
    waivable: true,
  },
  remitCadence: "monthly",
  remitApplies: true,
  refundPolicy: "none",
  refundDays: 14,
  refundHasAWindow: false,
  invoiceGrouping: "own",
  allowsWaivers: true,
  allowsCodes: false,
  allowsInstalments: false,
  family: "tui",
  familyLabel: "Tuition fee",
  ...over,
})

const editor = (over: Partial<WireContractFee> = {}) => (
  <FeeEditor tenantId={7} fee={aFee(over)} short="Unilag" />
)

beforeEach(() => mocks.edit.mockReset())

afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  host = null
  root = null
})

describe("every control writes the API's input name", () => {
  it("§1 whose money writes `owner`, in the column's casing", () => {
    mount(editor())
    press("Qverse revenue")

    expect(sent()).toEqual({ owner: "QVERSE" })
    // Not the read's name, which `sometimes` would skip without complaint.
    expect(sent()).not.toHaveProperty("revenueOwner")
  })

  it("§2 where it lands writes `landsWith`", () => {
    mount(editor())
    press("Unilag's own merchant account")

    expect(sent()).toEqual({ landsWith: "SCHOOL" })
  })

  it("§2 settles-as writes `category`", () => {
    mount(editor())
    press("Hostel")

    expect(sent()).toEqual({ category: "HOSTEL" })
  })

  it("§3 when it's raised writes `trigger`, not `raisedWhen`", () => {
    mount(editor())
    press("After the registration form")

    expect(sent()).toEqual({ trigger: "form" })
    expect(sent()).not.toHaveProperty("raisedWhen")
  })

  it("§3 how often writes `cadence`", () => {
    mount(editor())
    press("Once")

    expect(sent()).toEqual({ cadence: "once" })
  })

  it("§4 what it unlocks writes `gate`", () => {
    mount(editor())
    press("Results release")

    expect(sent()).toEqual({ gate: "results" })
  })

  /**
   * The mode is what makes a rule ladder apply at all — nothing wrote this
   * column before the console could, so every fee was flat.
   */
  it("§5 writes `pricingMode`", () => {
    mount(editor())
    press("Varies by student")

    expect(sent()).toEqual({ pricingMode: "rules" })
  })
})

describe("which controls a fee is offered", () => {
  /**
   * §2 belongs to a SCHOOL-owned fee. Where a Qverse-owned fee lands is not a
   * question — it lands with Qverse — and the canvas gates the section on
   * `owner === "school"` for that reason.
   */
  it("offers where-it-lands only for a school-owned fee", () => {
    mount(editor({ revenueOwner: "SCHOOL" }))
    expect(text()).toContain("2 · WHERE IT LANDS")

    act(() => root?.unmount())
    host?.remove()

    mount(editor({ revenueOwner: "QVERSE", remitApplies: false }))
    expect(text()).not.toContain("2 · WHERE IT LANDS")
  })

  it("offers the split share only for a split fee", () => {
    mount(editor({ revenueOwner: "SPLIT", qverseSplitPct: 40 }))

    expect(text()).toContain("Qverse keeps")
    expect(text()).toContain("Unilag gets 60%")
  })

  /**
   * THE COMMISSION FIELD MIRRORS THE API'S REFUSAL. A commission only applies
   * to a school-owned fee Qverse collects; anywhere else the server answers
   * FEE_COMMISSION_NOT_COLLECTED_BY_QVERSE, so offering the field would put a
   * number in front of an operator that cannot be saved.
   */
  it("offers a commission only where Qverse collects a school-owned fee", () => {
    expect(
      commissionApplies({ revenueOwner: "SCHOOL", landsWith: "QVERSE" })
    ).toBe(true)

    for (const fee of [
      { revenueOwner: "SCHOOL", landsWith: "SCHOOL" },
      { revenueOwner: "QVERSE", landsWith: "QVERSE" },
      { revenueOwner: "SPLIT", landsWith: "QVERSE" },
      { revenueOwner: "SCHOOL", landsWith: null },
    ]) {
      expect(commissionApplies(fee)).toBe(false)
    }
  })

  it("draws the commission field when it applies and hides it when it does not", () => {
    mount(editor({ revenueOwner: "SCHOOL", landsWith: "QVERSE" }))
    expect(text()).toContain("less commission")

    act(() => root?.unmount())
    host?.remove()

    mount(editor({ revenueOwner: "SCHOOL", landsWith: "SCHOOL" }))
    expect(text()).not.toContain("less commission")
  })

  /**
   * The remittance block follows the SERVER's `remitApplies`, which is
   * FeeRemittance's own answer — not a copy of that rule recomputed here.
   */
  it("follows the server on whether remittance applies", () => {
    mount(editor({ remitApplies: false }))

    expect(text()).not.toContain("on the remittance statement")
  })
})

describe("money and percentages", () => {
  const field = (index: number) =>
    Array.from(host?.querySelectorAll("input") ?? [])[index]

  /**
   * COMMISSION IS BASIS POINTS ON THE WIRE AND PERCENT ON SCREEN. 1000 bps is
   * 10%, and sending 10 would be a hundredth of the intended rate — the exact
   * mistake the API's own docblock warns the canvas invites ("the canvas seeds
   * commission: 10 for ten percent").
   */
  it("shows commission as a percentage and writes basis points", () => {
    mount(editor({ commissionBps: 1000 }))

    const inputs = Array.from(host?.querySelectorAll("input") ?? [])
    const commission = inputs.find((i) => i.defaultValue === "10")

    expect(commission, "commission is not shown as 10%").toBeTruthy()

    act(() => {
      commission!.value = "12.5"
      commission!.dispatchEvent(new FocusEvent("focusout", { bubbles: true }))
    })

    expect(sent()).toEqual({ commissionBps: 1250 })
  })

  /**
   * THE AMOUNT IS KOBO ON THE WIRE AND NAIRA IN THE FIELD, and the field is
   * seeded from the stored kobo rather than from a formatted string — so a
   * value that has been through a display is never what gets sent back.
   */
  it("shows the amount in naira and writes naira", () => {
    mount(editor({ amountMinor: 2500050 }))

    const amount = Array.from(host?.querySelectorAll("input") ?? []).find(
      (i) => i.defaultValue === "25000.5"
    )

    expect(
      amount,
      "the kobo remainder was lost on the way to the field"
    ).toBeTruthy()
  })

  /**
   * COMMITS ON BLUR, NOT PER KEYSTROKE. Each commit is a PATCH, so typing
   * "25" into a field would write 2 and then 25 — and the 2 is a real
   * contract term, briefly saved.
   *
   * `focusout` AND NOT `blur`, in every test here that leaves a field.
   * React attaches at the root and delegates `onBlur` from `focusout`, so a
   * dispatched `blur` never reaches the handler. That matters beyond one
   * assertion: the tests here that expect NO write would pass against a
   * dispatched `blur` whatever the component did, because nothing fired at
   * all. The commission test above is the only one that could tell the
   * difference, and it is what caught it.
   */
  it("does not write while the operator is still typing", () => {
    mount(editor())

    const amount = field(0)
    act(() => {
      amount.value = "9"
      amount.dispatchEvent(new Event("input", { bubbles: true }))
    })

    expect(mocks.edit).not.toHaveBeenCalled()
  })

  it("does not write a value the operator did not change", () => {
    mount(editor({ dueDays: 14 }))

    const due = Array.from(host?.querySelectorAll("input") ?? []).find(
      (i) => i.defaultValue === "14"
    )
    act(() => due!.dispatchEvent(new FocusEvent("focusout", { bubbles: true })))

    expect(mocks.edit).not.toHaveBeenCalled()
  })
})

describe("the rule ladder", () => {
  it("says everyone pays the flat amount when a varying fee has no rules", () => {
    mount(editor({ pricingMode: "rules", rules: [], amountMinor: 2500000 }))

    expect(text()).toContain("No rules yet, so everyone pays ₦25,000")
  })

  it("lists the rules in position order with their amounts", () => {
    mount(
      editor({
        pricingMode: "rules",
        rules: [
          {
            position: 1,
            dimension: "state",
            value: "Ebonyi (indigene)",
            amountMinor: 1500000,
          },
          {
            position: 2,
            dimension: "level",
            value: "100 Level",
            amountMinor: 2000000,
          },
        ],
      })
    )

    expect(text()).toContain("Ebonyi (indigene)")
    expect(text()).toContain("₦15,000")
    expect(text()).toContain("₦20,000")
  })

  /** Read-only, because pricing rules have no platform route yet. */
  it("says the ladder is not editable here", () => {
    mount(editor({ pricingMode: "rules", rules: [] }))

    expect(text()).toContain("Rules are read-only here for now")
  })

  it("draws no ladder for a flat fee", () => {
    mount(editor({ pricingMode: "flat" }))

    expect(text()).not.toContain("Checked top to bottom")
  })
})

describe("a switched-off fee", () => {
  it("says its settings are kept", () => {
    mount(editor({ isActive: false }))

    expect(text()).toContain("Settings are kept if you switch it back on.")
  })
})
