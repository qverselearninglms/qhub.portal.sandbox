import { describe, expect, it } from "vitest"

import {
  CODE_PLACEHOLDER,
  DUE_NOW,
  NOTHING_TO_PAY,
  adjustmentSaid,
  billsSomething,
  codeButtonLabel,
  codeMessageSaid,
  dueNowTotal,
  feeLine,
  feeLines,
  payeeSaid,
} from "@/modules/registration-form/public/fee-lines"
import type {
  Quote,
  QuotedFee,
} from "@/modules/registration-form/public/quote-client"

/**
 * WHAT THE REVIEW STEP SAYS A REGISTRATION COSTS — S9B.8.
 *
 * The strings are the canvas's (`:115-120`, `:267`, `:269`). Where a drawn
 * clause is dropped, the test says which and why.
 */

const fee = (over: Partial<QuotedFee> = {}): QuotedFee => ({
  feeTypeId: 1,
  name: "Registration fee",
  amount: "7500.00",
  amountMinor: 750000,
  baseMinor: 750000,
  dueDate: "2026-11-15",
  stage: "form",
  destination: "SCHOOL",
  adjustments: [],
  ...over,
})

const quote = (over: Partial<Quote> = {}): Quote => ({
  quotable: true,
  version: 3,
  assumed: false,
  /*
   * NULL BY DEFAULT — B219 §30. A quote with no dimensions is the honest base
   * for these cases: none of them is about the contract line, so a fixture
   * that invented a faculty would make every one of them assert against a
   * state the server did not report.
   */
  pricedFor: null,
  fees: [fee()],
  payees: [
    {
      destination: "SCHOOL",
      position: 1,
      of: 1,
      total: "7500.00",
      totalMinor: 750000,
    },
  ],
  code: { verdict: "CODE_EMPTY", usable: false },
  ...over,
})

describe("one fee", () => {
  it("names it, prices it, and says where the money goes", () => {
    expect(feeLine(fee(), "KASU")).toEqual({
      name: "Registration fee",
      amount: "₦7,500",
      sub: "Paid to KASU directly",
    })
  })

  /**
   * THE BASE IS SHOWN ONLY WHEN SOMETHING CAME OFF IT. Repeating the same
   * figure twice tells a student nothing and reads as a mistake.
   */
  it("does not repeat the figure when nothing was taken off", () => {
    expect(feeLine(fee(), "KASU").sub).not.toContain("₦7,500 ·")
  })

  it("shows the base and what came off it when something did", () => {
    const discounted = fee({
      amount: "6750.00",
      amountMinor: 675000,
      adjustments: [{ kind: "code", label: "EARLY10", amountMinor: -75000 }],
    })

    expect(feeLine(discounted, "KASU")).toEqual({
      name: "Registration fee",
      amount: "₦6,750",
      sub: "₦7,500 · EARLY10 −₦750 · Paid to KASU directly",
    })
  })

  it("lists several adjustments in the order the server gave them", () => {
    const both = fee({
      amount: "7750.00",
      amountMinor: 775000,
      adjustments: [
        { kind: "late", label: "Late fee", amountMinor: 100000 },
        { kind: "code", label: "EARLY10", amountMinor: -75000 },
      ],
    })

    expect(feeLine(both, "KASU").sub).toBe(
      "₦7,500 · Late fee +₦1,000 · EARLY10 −₦750 · Paid to KASU directly"
    )
  })

  it("draws a line for each fee", () => {
    expect(
      feeLines(
        quote({
          fees: [fee(), fee({ name: "Platform fee", amount: "2500.00" })],
        }),
        "KASU"
      ).map((line) => line.name)
    ).toEqual(["Registration fee", "Platform fee"])
  })
})

describe("one adjustment", () => {
  /**
   * THE SIGN IS A MINUS SIGN, U+2212, not a hyphen — what the drawn source
   * carries, and what lines up with digits in the mono face the figures are
   * set in.
   */
  it("puts the sign before the symbol, and uses a real minus", () => {
    expect(
      adjustmentSaid({ kind: "code", label: "EARLY10", amountMinor: -75000 })
    ).toBe("EARLY10 −₦750")
    expect(
      adjustmentSaid({ kind: "late", label: "Late fee", amountMinor: 100000 })
    ).toBe("Late fee +₦1,000")
  })

  it("does not use a hyphen for a reduction", () => {
    expect(
      adjustmentSaid({ kind: "code", label: "EARLY10", amountMinor: -75000 })
    ).not.toContain("-₦")
  })
})

describe("where the money goes", () => {
  /**
   * THE DESTINATION IS UPPERCASE on this wire. The canvas compares it in
   * lower case, which is its own store's spelling — the same trap
   * `payment-cards.ts` pins.
   */
  it("reads the server's uppercase destination", () => {
    expect(payeeSaid("SCHOOL", "KASU")).toBe("Paid to KASU directly")
    expect(payeeSaid("school", "KASU")).not.toBe("Paid to KASU directly")
  })

  it("names Qverse for anything the school does not collect", () => {
    expect(payeeSaid("QVERSE", "KASU")).toBe(
      "Paid to Qverse Technologies for KASU"
    )
  })

  it("names no school it has not got", () => {
    expect(payeeSaid("SCHOOL", null)).toBe("Paid to your school directly")
    expect(payeeSaid("QVERSE", "  ")).toBe("Paid to Qverse Technologies")
  })
})

describe("the total", () => {
  /**
   * SUMMED FROM THE PAYEES, which the server has already added up per
   * destination in integer arithmetic. Re-adding the fee lines would be a
   * second sum of the same money.
   */
  it("adds the payees up", () => {
    expect(
      dueNowTotal(
        quote({
          payees: [
            {
              destination: "QVERSE",
              position: 1,
              of: 2,
              total: "2500.00",
              totalMinor: 250000,
            },
            {
              destination: "SCHOOL",
              position: 2,
              of: 2,
              total: "7500.00",
              totalMinor: 750000,
            },
          ],
        })
      )
    ).toBe("₦10,000")
  })

  it("is labelled as the canvas labels it", () => {
    expect(DUE_NOW).toBe("Due now")
  })

  it("says so when there is nothing to pay", () => {
    expect(billsSomething(quote({ fees: [], payees: [] }))).toBe(false)
    expect(billsSomething(quote())).toBe(true)
    expect(NOTHING_TO_PAY).toBe("Nothing to pay when you submit.")
  })
})

describe("the discount code box", () => {
  it("offers to apply, then to remove", () => {
    expect(codeButtonLabel(false)).toBe("Apply")
    expect(codeButtonLabel(true)).toBe("Remove")
    expect(CODE_PLACEHOLDER).toBe("Discount code (optional)")
  })

  it("says nothing when nothing has been typed", () => {
    expect(codeMessageSaid(quote(), null)).toBeNull()
    expect(codeMessageSaid(quote(), "   ")).toBeNull()
  })

  /**
   * WHICH FEES IT APPLIED TO IS READ FROM THE ADJUSTMENT LINES, not assumed
   * from the verdict — `kind: "code"` is what the server actually put on each
   * fee.
   */
  it("names the fees a live code actually reduced", () => {
    /*
     * THE THREE FEES DIFFER IN THE DIMENSION THE CODE READS. One carries a
     * CODE adjustment, one carries a LATE adjustment and no code, and one
     * carries none at all — so a check that merely asked "does this fee have
     * adjustments" would name the late one too. A first version of this
     * fixture had only the first and third, and that mutant survived.
     */
    const applied = quote({
      code: { verdict: "CODE_OK", usable: true },
      fees: [
        fee({
          adjustments: [
            { kind: "code", label: "EARLY10", amountMinor: -75000 },
          ],
        }),
        fee({
          name: "Late-charged fee",
          adjustments: [
            { kind: "late", label: "Late fee", amountMinor: 100000 },
          ],
        }),
        fee({ name: "Platform fee" }),
      ],
    })

    expect(codeMessageSaid(applied, "early10")).toEqual({
      said: "EARLY10 applied to Registration fee.",
      good: true,
    })

    expect(codeMessageSaid(applied, "early10")?.said).not.toContain(
      "Late-charged fee"
    )
  })

  it("joins several reduced fees with and", () => {
    const applied = quote({
      code: { verdict: "CODE_OK", usable: true },
      fees: [
        fee({ adjustments: [{ kind: "code", label: "E", amountMinor: -1 }] }),
        fee({
          name: "Platform fee",
          adjustments: [{ kind: "code", label: "E", amountMinor: -1 }],
        }),
      ],
    })

    expect(codeMessageSaid(applied, "EARLY10")?.said).toBe(
      "EARLY10 applied to Registration fee and Platform fee."
    )
  })

  /**
   * A LIVE CODE THAT REDUCED NOTHING HAS NOT FAILED. Telling a student it was
   * rejected would send them looking for a better one.
   */
  it("tells a live code that applies to nothing from a refused one", () => {
    const appliesToNothing = quote({
      code: { verdict: "CODE_OK", usable: true },
      fees: [fee()],
    })

    expect(codeMessageSaid(appliesToNothing, "EARLY10")).toEqual({
      said: "EARLY10 doesn't apply to any fee on this registration.",
      good: false,
    })
  })

  it("reports a code the server would not use", () => {
    const refused = quote({ code: { verdict: "CODE_EXPIRED", usable: false } })

    expect(codeMessageSaid(refused, "EARLY10")).toEqual({
      said: "EARLY10 wasn't applied.",
      good: false,
    })
  })

  /** And it shouts the code back in the case the student typed it in. */
  it("says the code in capitals whatever case it was typed in", () => {
    const refused = quote({ code: { verdict: "CODE_EXPIRED", usable: false } })

    expect(codeMessageSaid(refused, "early10")?.said).toContain("EARLY10")
  })
})
