import { describe, expect, it } from "vitest"

import { amountRangeText, everyRateMinor, naira } from "./feeContractMoney"

const flat = { pricingMode: "flat", amountMinor: 2500000, rules: [] }

const rule = (amountMinor: number, position = 1) => ({
  position,
  dimension: "level",
  value: "100 Level",
  amountMinor,
})

describe("naira", () => {
  it("prints whole naira from kobo, grouped", () => {
    expect(naira(2500000)).toBe("₦25,000")
    expect(naira(100)).toBe("₦1")
  })

  /**
   * The canvas rounds to whole naira unconditionally (`Math.round`, :379).
   * That is right for its own seeded figures and wrong for a real column: a
   * fee at ₦25,000.50 drawn as ₦25,000 reads back a price fifty kobo from the
   * one that will be charged — and rounding on the way to a screen is how a
   * saved value loses its fraction if the screen's value is ever sent back.
   */
  it("keeps a kobo remainder instead of rounding it away", () => {
    expect(naira(2500050)).toBe("₦25,000.50")
    expect(naira(2500050)).not.toBe("₦25,000")
  })

  it("pads a single-digit kobo", () => {
    expect(naira(2500005)).toBe("₦25,000.05")
  })

  it("prints zero as ₦0, which the free-fee sentence relies on", () => {
    expect(naira(0)).toBe("₦0")
  })

  it("survives a figure the wire sent as something non-finite", () => {
    expect(naira(Number.NaN)).toBe("₦0")
  })
})

describe("everyRateMinor", () => {
  it("is just the flat amount for a flat-priced fee", () => {
    expect(everyRateMinor(flat)).toEqual([2500000])
  })

  /**
   * THE FLAT AMOUNT IS ALWAYS IN THE LIST. It is what a student matching no
   * rule pays, so a range that left it out would advertise a floor nobody is
   * charged — and the server's `everyRateMinor()` records the same rule.
   */
  it("includes the flat amount for a rules-priced fee", () => {
    expect(
      everyRateMinor({
        pricingMode: "rules",
        amountMinor: 2500000,
        rules: [rule(1500000)],
      })
    ).toEqual([1500000, 2500000])
  })

  it("ignores the rules when the fee is not priced by them", () => {
    expect(
      everyRateMinor({
        pricingMode: "flat",
        amountMinor: 2500000,
        rules: [rule(1)],
      })
    ).toEqual([2500000])
  })
})

describe("amountRangeText", () => {
  it("prints one figure when every rate is the same", () => {
    expect(amountRangeText(flat)).toBe("₦25,000")
  })

  it("prints a range from the lowest rate to the highest", () => {
    expect(
      amountRangeText({
        pricingMode: "rules",
        amountMinor: 2500000,
        rules: [rule(1500000), rule(2000000, 2)],
      })
    ).toBe("₦15,000–₦25,000")
  })

  /**
   * The bounds come from the AMOUNTS, not from the rule order. First-match
   * means the cheapest rule can sit anywhere in the ladder, so a range built
   * from the first and last rules would be wrong whenever it is not sorted.
   */
  it("does not take its bounds from the first and last rule", () => {
    expect(
      amountRangeText({
        pricingMode: "rules",
        amountMinor: 2000000,
        rules: [rule(2500000), rule(1000000, 2), rule(1800000, 3)],
      })
    ).toBe("₦10,000–₦25,000")
  })

  /**
   * A rules-priced fee whose rules all match its flat amount draws as ONE
   * figure, which is correct — the student pays that whatever bracket they
   * fall in — and it is also what distinguishes a real range from "this fee
   * has rules, so print a range".
   */
  it("collapses to one figure when the rules agree with the flat amount", () => {
    expect(
      amountRangeText({
        pricingMode: "rules",
        amountMinor: 2500000,
        rules: [rule(2500000), rule(2500000, 2)],
      })
    ).toBe("₦25,000")
  })

  it("keeps kobo in a range", () => {
    expect(
      amountRangeText({
        pricingMode: "rules",
        amountMinor: 2500050,
        rules: [rule(1500000)],
      })
    ).toBe("₦15,000–₦25,000.50")
  })
})
