import { describe, expect, it } from "vitest"

import {
  NAIRA,
  naira,
  nairaFromWire,
  nairaTotal,
} from "@/modules/registration-form/public/money"

/**
 * MONEY AS THE STUDENT'S FORM DRAWS IT.
 *
 * The construction is the canvas's (`regform.js:254`). The thing most worth
 * pinning is the UNIT: this payload is in naira and the estate's other two
 * formatters take kobo, so the wrong import is a 100x error that still looks
 * like money.
 */

describe("a figure in naira", () => {
  it("draws the canvas's own construction", () => {
    expect(naira(7500)).toBe("₦7,500")
    expect(naira(0)).toBe("₦0")
    expect(naira(999)).toBe("₦999")
  })

  it("groups every three digits, however long the figure", () => {
    expect(naira(1000)).toBe("₦1,000")
    expect(naira(1234567)).toBe("₦1,234,567")
    expect(naira(12345678)).toBe("₦12,345,678")
  })

  /** Whole naira, rounded — the drawn form shows no kobo anywhere. */
  it("rounds to whole naira rather than truncating", () => {
    expect(naira(7500.4)).toBe("₦7,500")
    expect(naira(7500.5)).toBe("₦7,501")
    expect(naira(7500.99)).toBe("₦7,501")
  })

  it("puts the sign outside the symbol", () => {
    expect(naira(-750)).toBe("-₦750")
    expect(naira(-1500)).toBe("-₦1,500")
  })

  /**
   * NaN IS NOT ₦0. An unparseable amount means the figure is unknown, and a
   * confident zero tells a student they owe nothing.
   */
  it("says nothing about a figure it cannot read", () => {
    expect(naira(Number.NaN)).toBe("")
    expect(naira(Number.POSITIVE_INFINITY)).toBe("")
  })
})

describe("a figure as the wire sends it", () => {
  /**
   * THE UNIT. `feeLine()` serves `number_format((float) $invoice->amount, 2)`
   * in MAJOR units — the controller says so. The estate's other formatters
   * divide by 100, and using one here would draw ₦75 for a ₦7,500 fee.
   *
   * THIS ASSERTION IS THE GUARD: it fails the moment anything starts treating
   * this payload as kobo.
   */
  it("reads the decimal string as naira, not as kobo", () => {
    expect(nairaFromWire("7500.00")).toBe("₦7,500")
    expect(nairaFromWire("7500.00")).not.toBe("₦75")
  })

  it("reads a figure with kobo in it", () => {
    expect(nairaFromWire("7500.49")).toBe("₦7,500")
    expect(nairaFromWire("7500.50")).toBe("₦7,501")
  })

  /** An unpriced fee is not a free one. */
  it("says nothing for an amount the server did not set", () => {
    for (const amount of [null, undefined, "", "   "]) {
      expect(nairaFromWire(amount)).toBe("")
    }
  })

  it("says nothing for a string that is not a figure", () => {
    expect(nairaFromWire("free")).toBe("")
  })
})

describe("a total", () => {
  it("adds the lines up and draws the sum", () => {
    expect(nairaTotal(["7500.00", "2500.00"])).toBe("₦10,000")
  })

  /**
   * SUMMED BEFORE ROUNDING, so a total is the rounding of the sum rather than
   * the sum of the roundings — two lines of ₦7,500.50 are ₦15,001, not
   * ₦15,002.
   */
  it("rounds the sum, not each line", () => {
    expect(nairaTotal(["7500.50", "7500.50"])).toBe("₦15,001")
  })

  it("totals an empty list as nothing owed", () => {
    expect(nairaTotal([])).toBe("₦0")
  })

  /** One unpriced line makes the total unknown, not smaller. */
  it("will not total a list with an unpriced line in it", () => {
    expect(nairaTotal(["7500.00", null])).toBe("")
    expect(nairaTotal(["7500.00", "nonsense"])).toBe("")
  })
})

describe("the symbol", () => {
  it("is the naira sign, once, so no file carries the escape", () => {
    expect(NAIRA).toBe("₦")
    expect(naira(1).startsWith(NAIRA)).toBe(true)
  })
})
