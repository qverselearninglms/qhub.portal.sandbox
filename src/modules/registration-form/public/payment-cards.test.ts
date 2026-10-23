import { describe, expect, it } from "vitest"

import type { ReceiptFee } from "@/modules/registration-form/public/after-submit"
import {
  type ReceiptPayee,
  everythingOwed,
  paymentCards,
  paymentTitle,
} from "@/modules/registration-form/public/payment-cards"

/**
 * THE PAYMENTS A STUDENT IS ASKED TO MAKE — S9B.9.
 *
 * The grouping is the server's: `FeePayeeGrouping` calls itself "a backend
 * fact and not a drawing" and serves each group's ordinal so a client can
 * draw "Payment 1 of 2" without recounting. These tests are about the words
 * and the money, not the grouping.
 */

const fee = (over: Partial<ReceiptFee> = {}): ReceiptFee => ({
  invoiceNumber: "INV-0001",
  name: "Registration fee",
  amount: "7500.00",
  dueDate: "2026-11-15",
  stage: "form",
  destination: "SCHOOL",
  status: "UNPAID",
  ...over,
})

const payee = (over: Partial<ReceiptPayee> = {}): ReceiptPayee => ({
  destination: "SCHOOL",
  position: 1,
  of: 1,
  invoiceNumbers: ["INV-0001"],
  total: "7500.00",
  totalMinor: 750000,
  settled: false,
  ...over,
})

describe("the card's heading", () => {
  /**
   * THE DESTINATION IS UPPERCASE. `FeeOwnership::DEST_SCHOOL` is `'SCHOOL'`;
   * the canvas tests `g.d === "school"` in lower case, which is its own
   * store's spelling. A comparison lifted verbatim would send every payment
   * down the Qverse branch and tell students their school's fees are
   * collected by somebody else.
   *
   * THIS PAIR IS THE GUARD: the same group under the two spellings must not
   * read alike.
   */
  it("reads the server's uppercase destination", () => {
    expect(paymentTitle(payee({ destination: "SCHOOL" }), "KASU")).toBe(
      "Paid to KASU directly"
    )

    expect(paymentTitle(payee({ destination: "school" }), "KASU")).not.toBe(
      "Paid to KASU directly"
    )
  })

  it("names Qverse for anything the school does not collect", () => {
    expect(paymentTitle(payee({ destination: "QVERSE" }), "KASU")).toBe(
      "Paid to Qverse Technologies for KASU"
    )
  })

  /** The ordinal is drawn only when there is more than one payment. */
  it("counts the payments only when there are several", () => {
    expect(paymentTitle(payee({ position: 1, of: 2 }), "KASU")).toBe(
      "Payment 1 of 2 · Paid to KASU directly"
    )
    expect(
      paymentTitle(payee({ position: 2, of: 2, destination: "QVERSE" }), "KASU")
    ).toBe("Payment 2 of 2 · Paid to Qverse Technologies for KASU")
    expect(paymentTitle(payee({ position: 1, of: 1 }), "KASU")).not.toContain(
      "Payment 1 of 1"
    )
  })

  /** The ordinal is READ, not counted — the server's own instruction. */
  it("trusts the server's ordinal rather than the list's order", () => {
    expect(paymentTitle(payee({ position: 2, of: 3 }), "KASU")).toContain(
      "Payment 2 of 3"
    )
  })

  it("names no school it has not got", () => {
    expect(paymentTitle(payee(), null)).toBe("Paid to your school directly")
    expect(paymentTitle(payee({ destination: "QVERSE" }), "  ")).toBe(
      "Paid to Qverse Technologies"
    )
  })
})

describe("the cards", () => {
  it("draws a line for each invoice the group names", () => {
    const cards = paymentCards(
      [payee({ invoiceNumbers: ["INV-0001", "INV-0002"], total: "10000.00" })],
      [
        fee(),
        fee({
          invoiceNumber: "INV-0002",
          name: "Access fee",
          amount: "2500.00",
        }),
      ],
      "KASU"
    )

    expect(cards[0].lines).toEqual([
      {
        name: "Registration fee",
        reference: "INV-0001",
        due: "2026-11-15",
        amount: "₦7,500",
      },
      {
        name: "Access fee",
        reference: "INV-0002",
        due: "2026-11-15",
        amount: "₦2,500",
      },
    ])
    expect(cards[0].total).toBe("Total ₦10,000")
  })

  /**
   * THE AMOUNTS ARE NAIRA. This payload is in major units and the estate's
   * other formatters take kobo — ₦7,500 drawn as ₦75 is the failure this
   * pins.
   */
  it("draws the amounts in naira, not kobo", () => {
    const cards = paymentCards([payee()], [fee()], "KASU")

    expect(cards[0].lines[0].amount).toBe("₦7,500")
    expect(cards[0].total).toBe("Total ₦7,500")
  })

  /** An invoice number the fee list does not carry is skipped, not blank. */
  it("skips a line it has no fee for", () => {
    const cards = paymentCards(
      [payee({ invoiceNumbers: ["INV-0001", "INV-MISSING"] })],
      [fee()],
      "KASU"
    )

    expect(cards[0].lines).toHaveLength(1)
    expect(cards[0].lines[0].reference).toBe("INV-0001")
  })

  it("marks a settled group paid, and offers nothing to pay", () => {
    const cards = paymentCards([payee({ settled: true })], [fee()], "KASU")

    expect(cards[0]).toMatchObject({
      settled: true,
      status: "PAID",
      tone: "var(--good)",
      background: "var(--good-bg)",
      payLabel: null,
    })
  })

  it("names the figure on the button of an unsettled group", () => {
    const cards = paymentCards([payee()], [fee()], "KASU")

    expect(cards[0]).toMatchObject({
      settled: false,
      status: "UNPAID",
      tone: "var(--warn)",
      background: "var(--warn-bg)",
      payLabel: "Pay ₦7,500",
    })
  })

  /**
   * A BUTTON SAYING "Pay " IS WORSE THAN NO BUTTON. A total this client
   * cannot read yields no button at all; the student can still reach the
   * registry.
   */
  it("offers no button for a total it cannot read", () => {
    const cards = paymentCards([payee({ total: "" })], [fee()], "KASU")

    expect(cards[0].payLabel).toBeNull()
    expect(cards[0].total).toBe("")
  })

  it("draws one card per payee, in the order given", () => {
    const cards = paymentCards(
      [
        payee({ position: 1, of: 2 }),
        payee({
          position: 2,
          of: 2,
          destination: "QVERSE",
          invoiceNumbers: ["INV-0002"],
          total: "2500.00",
          totalMinor: 250000,
        }),
      ],
      [fee(), fee({ invoiceNumber: "INV-0002", amount: "2500.00" })],
      "KASU"
    )

    expect(cards).toHaveLength(2)
    expect(cards[0].title).toContain("Payment 1 of 2")
    expect(cards[1].title).toContain("Qverse Technologies")
  })

  it("draws nothing for a registration that owes nothing", () => {
    expect(paymentCards([], [], "KASU")).toEqual([])
  })
})

describe("what the registration comes to altogether", () => {
  /**
   * SUMMED FROM `totalMinor`, the one figure on this wire in kobo. Adding
   * decimal strings and rounding at the end is the arithmetic that loses a
   * kobo a line.
   */
  it("adds the payments up", () => {
    expect(
      everythingOwed([
        payee({ totalMinor: 750000 }),
        payee({ totalMinor: 250000 }),
      ])
    ).toBe("₦10,000")
  })

  it("adds the minor figures, not the major strings", () => {
    expect(
      everythingOwed([
        payee({ total: "nonsense", totalMinor: 750050 }),
        payee({ total: "nonsense", totalMinor: 750050 }),
      ])
    ).toBe("₦15,001")
  })

  it("comes to nothing when nothing is owed", () => {
    expect(everythingOwed([])).toBe("₦0")
  })
})
