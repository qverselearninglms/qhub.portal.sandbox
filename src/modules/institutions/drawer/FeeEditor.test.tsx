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

/*
 * The ladder has its own read and its own suite (RuleLadder.test.tsx). Mocked
 * to a bare marker here so this file stays about the EDITOR: what it writes
 * and which controls it offers. Without the mock the ladder would reach for a
 * real query client, and a failure in it would read as a failure here.
 */
vi.mock("@/modules/institutions/drawer/RuleLadder", () => ({
  RuleLadder: () => "THE LADDER",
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
  partMinBps: 5000,
  // §5b — FORMAT 4. `full` is what the API defaults an unset fee to, so a
  // fixture that left these out would be testing a shape the wire never
  // sends.
  extraYear: "full",
  extraYearAmountMinor: 0,
  extraYearPerUnitHonoured: true,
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

  /**
   * §5b's AMOUNT IS KOBO ON THE WIRE WHILE §5's IS NAIRA, through the SAME
   * `Money` primitive — which commits major units.
   *
   * That asymmetry is the API's: `amount` is validated as naira and
   * `extraYearAmountMinor` as minor units. Sending the major figure here
   * would price an extra year at a hundredth of what the bursar typed, and
   * nothing on the screen would say so — the figure would read back correctly
   * from the kobo the server stored, one hundredth of the way down.
   */
  it("§5b writes the extra-year amount in kobo, not naira", () => {
    mount(editor({ extraYear: "unit", extraYearAmountMinor: 0 }))

    const rate = Array.from(host?.querySelectorAll("input") ?? []).find(
      (i) => i.defaultValue === "0"
    )
    expect(rate, "the per-unit rate field is not drawn").toBeTruthy()

    act(() => {
      rate!.value = "1500"
      rate!.dispatchEvent(new Event("input", { bubbles: true }))
      rate!.dispatchEvent(new FocusEvent("focusout", { bubbles: true }))
    })

    expect(sent()).toEqual({ extraYearAmountMinor: 150000 })

    // Not the naira figure, which is what the primitive hands the caller.
    expect(sent()).not.toEqual({ extraYearAmountMinor: 1500 })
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

describe("§5b · extra-year students", () => {
  it("writes `extraYear` and not the read name", () => {
    mount(editor())
    press("Per credit unit")

    expect(sent()).toEqual({ extraYear: "unit" })

    /*
     * `sometimes` RULES SKIP SILENTLY. A payload keyed on the column name, or
     * on anything the request class does not carry, answers 200 and changes
     * nothing — the trap this whole file exists for.
     */
    expect(sent()).not.toHaveProperty("extraYearPricing")
    expect(sent()).not.toHaveProperty("extra_year_pricing")
  })

  it("draws the amount field only for the two options that take one", () => {
    mount(editor({ extraYear: "full", extraYearAmountMinor: 150000 }))

    /*
     * THE STORED FIGURE SURVIVES A CHANGE OF OPTION — the API keeps it — so
     * the field must be hidden rather than the value cleared. A card that
     * always drew it would show a bursar a per-unit rate on a fee that is not
     * charged per unit.
     */
    expect(
      Array.from(host?.querySelectorAll("input") ?? []).some(
        (i) => i.defaultValue === "1500"
      )
    ).toBe(false)

    act(() => root?.unmount())
    mount(editor({ extraYear: "unit", extraYearAmountMinor: 150000 }))

    expect(
      Array.from(host?.querySelectorAll("input") ?? []).some(
        (i) => i.defaultValue === "1500"
      ),
      "the per-unit rate is not drawn for the option that uses it"
    ).toBe(true)
  })

  it("draws the note for the option in force", () => {
    mount(editor({ extraYear: "unit" }))

    expect(text()).toContain(
      "Per-unit pricing is charged once course approval exists"
    )
    expect(text()).not.toContain("Raised once registration is approved")
  })
})

describe("the rule ladder", () => {
  /**
   * The editor's remaining responsibility for the ladder is exactly this:
   * mount it for a fee that varies by student and not for one that does not.
   * Everything else — the rows, the reordering, the units, the empty-catalogue
   * state — belongs to RuleLadder and is tested there, because the ladder has
   * its OWN read (the contract card's rule projection carries no ids, so
   * nothing there can address a rule).
   */
  it("mounts the ladder for a fee that varies by student", () => {
    mount(editor({ pricingMode: "rules" }))

    expect(text()).toContain("THE LADDER")
  })

  it("does not mount it for a flat fee", () => {
    mount(editor({ pricingMode: "flat" }))

    expect(text()).not.toContain("THE LADDER")
  })
})

describe("a switched-off fee", () => {
  it("says its settings are kept", () => {
    mount(editor({ isActive: false }))

    expect(text()).toContain("Settings are kept if you switch it back on.")
  })
})
