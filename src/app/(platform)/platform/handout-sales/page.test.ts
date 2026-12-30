import { describe, expect, it } from "vitest"

import {
  dayBeforeIso,
  nextFor,
  ordinal,
  rateProblem,
} from "@/app/(platform)/platform/handout-sales/page"

/**
 * B210 §4's own arithmetic and its three refusals.
 *
 * The screen is drawn from `b210/Handout Sales.dc.html`; what is testable
 * without a DOM is the part of it that computes rather than renders, and that
 * is where §4's wording can quietly go wrong — an ordinal that reads "the
 * 21th", a cutoff that names the pay day instead of the day before it, or a
 * rate field that accepts a third decimal the server will refuse.
 */
describe("§4's day-of-month ordinal", () => {
  it("writes the ordinals §4 puts in prose", () => {
    expect(ordinal(1)).toBe("1st")
    expect(ordinal(2)).toBe("2nd")
    expect(ordinal(3)).toBe("3rd")
    expect(ordinal(4)).toBe("4th")
    expect(ordinal(25)).toBe("25th")
  })

  /**
   * The teens are the case a naive `n % 10` gets wrong, and 11-13 are all
   * offerable pay days.
   */
  it("does not write the 11th as the 11st", () => {
    expect(ordinal(11)).toBe("11th")
    expect(ordinal(12)).toBe("12th")
    expect(ordinal(13)).toBe("13th")
  })

  it("still writes 21st and 22nd", () => {
    expect(ordinal(21)).toBe("21st")
    expect(ordinal(22)).toBe("22nd")
    expect(ordinal(23)).toBe("23rd")
  })
})

describe("§4's cutoff day", () => {
  /**
   * "Sales up to the end of {the day before}." Naming the pay day itself
   * would promise an operator a cycle a day longer than the one being paid.
   */
  it("names the day before the pay day", () => {
    expect(dayBeforeIso("2027-01-25")).toBe("2027-01-24")
  })

  it("crosses a month boundary", () => {
    expect(dayBeforeIso("2027-02-01")).toBe("2027-01-31")
  })

  it("crosses a year boundary", () => {
    expect(dayBeforeIso("2027-01-01")).toBe("2026-12-31")
  })

  it("handles a leap day", () => {
    expect(dayBeforeIso("2028-03-01")).toBe("2028-02-29")
  })

  it("gives the input back rather than inventing a date", () => {
    expect(dayBeforeIso("not-a-date")).toBe("not-a-date")
  })
})

describe("§4's share-rate field", () => {
  it("accepts the ruled range", () => {
    expect(rateProblem("0")).toBeNull()
    expect(rateProblem("10")).toBeNull()
    expect(rateProblem("12.5")).toBeNull()
    expect(rateProblem("12.75")).toBeNull()
    expect(rateProblem("50")).toBeNull()
  })

  it("says §4's sentence when nothing usable was typed", () => {
    expect(rateProblem("")).toBe("Enter a percentage.")
    expect(rateProblem("   ")).toBe("Enter a percentage.")
    expect(rateProblem("ten")).toBe("Enter a percentage.")
    expect(rateProblem("1e2")).toBe("Enter a percentage.")
  })

  it("says §4's sentence outside 0 to 50", () => {
    expect(rateProblem("50.01")).toBe("Use a rate between 0 and 50%.")
    expect(rateProblem("100")).toBe("Use a rate between 0 and 50%.")
  })

  /**
   * Two decimals of percent is exactly one basis point, which is what the
   * column stores. A third decimal has nowhere to go.
   */
  it("says §4's sentence past two decimals", () => {
    expect(rateProblem("10.005")).toBe("Use at most two decimal places.")
    expect(rateProblem("1.2345")).toBe("Use at most two decimal places.")
  })

  /**
   * ORDER MATTERS, and this is the case that proves it: 50.001 is both out of
   * range and over-precise. §4 tests the range first, so the operator is told
   * the thing that makes their figure impossible rather than the thing that
   * makes it badly typed.
   */
  it("reports the range before the precision", () => {
    expect(rateProblem("50.001")).toBe("Use a rate between 0 and 50%.")
  })

  it("refuses a negative, which the field's own sign cannot produce", () => {
    expect(rateProblem("-5")).toBe("Enter a percentage.")
  })
})

describe("§4's note beside Save pay day", () => {
  const setting = {
    day: 25,
    saved: true,
    next: ["2027-01-25", "2027-02-25", "2027-03-25"],
    covers: "25 Dec – 24 Jan",
  }

  it("names the picked day in the month of the next pay day", () => {
    expect(nextFor(8, setting)).toBe("2027-01-08")
  })

  it("pads a single digit, so the date stays an ISO date", () => {
    expect(nextFor(3, setting)).toBe("2027-01-03")
  })

  it("falls back to the next pay day when nothing is picked", () => {
    expect(nextFor(null, setting)).toBe("2027-01-25")
  })

  it("says nothing rather than guessing when the estate has no next pay day", () => {
    expect(nextFor(8, { ...setting, next: [] })).toBe("")
  })
})
