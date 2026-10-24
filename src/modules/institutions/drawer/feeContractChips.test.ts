import { describe, expect, it } from "vitest"

import {
  CADENCE_CHIPS,
  CATEGORY_CHIPS,
  GATE_CHIPS,
  PRICING_MODE_CHIPS,
  TRIGGER_CHIPS,
  chipFor,
  landsChips,
  ownerChips,
} from "./feeContractChips"

/**
 * THE VALUES ARE PINNED AGAINST THE SERVER'S ENUMS, transcribed here from the
 * PHP constants rather than from the canvas.
 *
 * The canvas spells owner and lands LOWERCASE (`qverse`, `school`, `split`)
 * and the columns store them UPPERCASE. Every other vocabulary on this
 * surface agrees in both, which is precisely what makes the pair easy to
 * miss: a chip set lifted straight from the canvas looks right, compiles,
 * renders, and writes values the API refuses — on two of seven controls.
 */
const SERVER = {
  // FeeOwnership::OWNER_* and LANDS_*
  owner: ["QVERSE", "SCHOOL", "SPLIT"],
  lands: ["QVERSE", "SCHOOL"],
  // UpdateFeeTypeRequest's `in:` list
  category: [
    "APPLICATION",
    "ACCEPTANCE",
    "TUITION",
    "HOSTEL",
    "CLEARANCE",
    "OTHER",
  ],
  // FeeTriggers::ALL
  trigger: ["form", "account", "session", "bursary"],
  // FeeCadences::ALL
  cadence: ["once", "session", "semester"],
  // FeeGates::ALL — THREE. `form` and `exams` are withdrawn by B94 ruling 19.
  gate: ["none", "lms", "results"],
  // FeePricing::MODES
  pricingMode: ["flat", "rules"],
}

const values = (chips: { value: string }[]) => chips.map((c) => c.value)

describe("every chip writes a value the column understands", () => {
  it("offers the three owners in the column's own casing", () => {
    expect(values(ownerChips("Unilag")).sort()).toEqual(
      [...SERVER.owner].sort()
    )
  })

  it("offers both landing accounts in the column's own casing", () => {
    expect(values(landsChips("Unilag")).sort()).toEqual(
      [...SERVER.lands].sort()
    )
  })

  /**
   * THE MISMATCH, ASSERTED DIRECTLY. The canvas's own spellings must not
   * appear as values — a chip carrying `qverse` would be refused by the API,
   * and the refusal would read as a validation bug rather than a casing one.
   */
  it("never writes the canvas's lowercase spelling for owner or lands", () => {
    const written = [
      ...values(ownerChips("Unilag")),
      ...values(landsChips("Unilag")),
    ]

    for (const canvasSpelling of ["qverse", "school", "split"]) {
      expect(written).not.toContain(canvasSpelling)
    }
  })

  it("offers the six categories", () => {
    expect(values(CATEGORY_CHIPS)).toEqual(SERVER.category)
  })

  it("offers the four triggers, lowercase as the column stores them", () => {
    expect(values(TRIGGER_CHIPS)).toEqual(SERVER.trigger)
  })

  it("offers the three cadences", () => {
    expect(values(CADENCE_CHIPS)).toEqual(SERVER.cadence)
  })

  /**
   * Three gates and not five. A chip for a withdrawn gate would write a value
   * `Rule::in(FeeGates::ALL)` refuses — and the two withdrawn ones still
   * exist as constants, so they are exactly the kind of value that looks
   * available when you read the enum class rather than its ALL list.
   */
  it("offers only the gates the API still accepts", () => {
    expect(values(GATE_CHIPS)).toEqual(SERVER.gate)
    expect(values(GATE_CHIPS)).not.toContain("form")
    expect(values(GATE_CHIPS)).not.toContain("exams")
  })

  it("offers both pricing modes", () => {
    expect(values(PRICING_MODE_CHIPS)).toEqual(SERVER.pricingMode)
  })
})

describe("the labels are the canvas's", () => {
  it("names the school in the labels that are about the school", () => {
    const labels = [
      ...ownerChips("Unilag").map((c) => c.label),
      ...landsChips("Unilag").map((c) => c.label),
    ]

    expect(labels).toContain("Unilag's — collected on its behalf")
    expect(labels).toContain("Split between Qverse and Unilag")
    expect(labels).toContain("Unilag's own merchant account")
  })

  it("carries the canvas's tip on every trigger", () => {
    for (const chip of TRIGGER_CHIPS) {
      expect(chip.tip && chip.tip.length > 0).toBe(true)
    }
  })

  it("carries the canvas's note on the gates that hold something back", () => {
    expect(chipFor(GATE_CHIPS, "lms")?.note).toBe(
      "The LMS stays locked until it's paid."
    )
    // "Nothing" withholds nothing, so it has no note to draw.
    expect(chipFor(GATE_CHIPS, "none")?.note).toBeUndefined()
  })

  /** Every chip has a label — an unlabelled chip renders as a blank box. */
  it("labels every option on every control", () => {
    const every = [
      ...ownerChips("U"),
      ...landsChips("U"),
      ...CATEGORY_CHIPS,
      ...TRIGGER_CHIPS,
      ...CADENCE_CHIPS,
      ...GATE_CHIPS,
      ...PRICING_MODE_CHIPS,
    ]

    for (const chip of every) {
      expect(chip.label.trim()).not.toBe("")
      expect(chip.label).not.toBe(chip.value)
    }
  })
})

describe("chipFor", () => {
  it("finds the chip a stored value selects", () => {
    expect(chipFor(TRIGGER_CHIPS, "session")?.label).toBe(
      "At the start of each session"
    )
  })

  /**
   * NULL, NOT THE FIRST CHIP. A fee holding a withdrawn gate — `form`, from
   * before B94 ruling 19 — must not draw as "Nothing" selected: that shows
   * the operator a term the fee does not have, and a Save would then write
   * it. Nothing selected is the honest rendering of a value this control
   * cannot offer.
   */
  it("selects nothing for a value the control does not offer", () => {
    expect(chipFor(GATE_CHIPS, "form")).toBeNull()
    expect(chipFor(GATE_CHIPS, "exams")).toBeNull()
  })

  it("selects nothing when the column is null", () => {
    expect(chipFor(TRIGGER_CHIPS, null)).toBeNull()
  })

  /** The canvas's casing finds nothing, which is the mismatch made visible. */
  it("does not match a value in the canvas's casing", () => {
    expect(chipFor(ownerChips("U"), "qverse")).toBeNull()
    expect(chipFor(ownerChips("U"), "QVERSE")).not.toBeNull()
  })
})
