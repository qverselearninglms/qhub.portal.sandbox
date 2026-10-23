import { describe, expect, it } from "vitest"

import type { ReceiptFee } from "@/modules/registration-form/public/after-submit"
import {
  PAY_MODAL_CLOSE,
  PAY_MODAL_CLOSE_TITLE,
  PAY_MODAL_HELP,
  PAY_MODAL_WAITING,
  payGoLabel,
  payModalSub,
  payModalTitle,
  payTarget,
} from "@/modules/registration-form/public/pay-modal"
import type { ReceiptPayee } from "@/modules/registration-form/public/payment-cards"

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

describe("which invoice a press would pay", () => {
  it("is the one unsettled invoice of a single-invoice group", () => {
    expect(payTarget(payee(), [fee()])).toEqual({
      invoiceNumber: "INV-0001",
      amountMinor: 750000,
    })
  })

  it("is the FIRST unsettled one of several, in the order the group names them", () => {
    /*
     * THE PAIR DIFFERS IN THE DIMENSION THE CODE READS. Both invoices are
     * real and both are in the group; the first is already PAID, so a
     * function that returned the group's first invoice rather than its first
     * UNSETTLED one would charge a fee twice.
     */
    const target = payTarget(
      payee({
        invoiceNumbers: ["INV-0001", "INV-0002"],
        total: "10000.00",
        totalMinor: 1000000,
      }),
      [
        fee({ status: "PAID" }),
        fee({ invoiceNumber: "INV-0002", amount: "2500.00" }),
      ]
    )

    expect(target).toEqual({ invoiceNumber: "INV-0002", amountMinor: 250000 })
  })

  it("skips a waived or cancelled fee, not only a paid one", () => {
    // InvoiceSettlement::SETTLED is PAID, WAIVED and CANCELLED. A waived fee
    // is owed by nobody, and offering to pay one would take money for a fee
    // the school forgave.
    for (const settled of ["PAID", "WAIVED", "CANCELLED"]) {
      const target = payTarget(
        payee({ invoiceNumbers: ["INV-0001", "INV-0002"] }),
        [
          fee({ status: settled }),
          fee({ invoiceNumber: "INV-0002", amount: "2500.00" }),
        ]
      )

      expect(target?.invoiceNumber).toBe("INV-0002")
    }
  })

  it("has nothing to pay once the group is settled", () => {
    expect(
      payTarget(payee({ settled: true }), [fee({ status: "PAID" })])
    ).toBeNull()
  })

  it("skips a number the fee list does not carry", () => {
    // A button that posted a number the server will not find is worse than no
    // button: the student presses it and reads a refusal.
    expect(
      payTarget(payee({ invoiceNumbers: ["INV-NOT-SERVED"] }), [fee()])
    ).toBeNull()
  })

  it("skips a fee with no amount to pay", () => {
    for (const amount of ["0.00", "", "not a number"]) {
      expect(payTarget(payee(), [fee({ amount })])).toBeNull()
    }
  })
})

describe("what the modal says", () => {
  it("names the figure this press charges", () => {
    expect(payModalTitle(1000000)).toBe("Pay ₦10,000")
  })

  it("names who the money goes to, both ways", () => {
    expect(payModalSub(payee(), "KASU")).toBe("To KASU directly")
    expect(payModalSub(payee({ destination: "QVERSE" }), "KASU")).toBe(
      "To Qverse Technologies for KASU"
    )
  })

  it("reads the wire's uppercase destination and not the canvas's lowercase", () => {
    // The canvas compares against its own lowercase store. A transcribed
    // comparison would send every payment down the Qverse branch and tell a
    // student their school's fees are collected by somebody else.
    expect(payModalSub(payee({ destination: "school" }), "KASU")).toBe(
      "To Qverse Technologies for KASU"
    )
  })

  it("still names a payee when the school has no short name", () => {
    expect(payModalSub(payee(), null)).toBe("To your school directly")
    expect(payModalSub(payee({ destination: "QVERSE" }), "  ")).toBe(
      "To Qverse Technologies"
    )
  })

  it("lower-cases the method whole, as the canvas does", () => {
    expect(payGoLabel(1000000, "BANK_TRANSFER")).toBe(
      "Pay ₦10,000 by bank transfer"
    )
    expect(payGoLabel(1000000, "GATEWAY")).toBe("Pay ₦10,000 by card")

    // "ussd" reads wrong and is the canvas's own `P.method.toLowerCase()`.
    // Lifted rather than corrected — it is Design's copy, and a client that
    // title-cased one of the three would be a second authority on all of
    // them. Open with Design.
    expect(payGoLabel(1000000, "USSD")).toBe("Pay ₦10,000 by ussd")
  })

  it("is the canvas's own characters, not the ones a keyboard reaches for", () => {
    expect(PAY_MODAL_HELP).toBe(
      "Through the school's payment gateway. Your receipt is emailed to you."
    )
    // An ASCII apostrophe, which is what the canvas has — not U+2019.
    expect(PAY_MODAL_HELP).toContain("school's")
    expect(PAY_MODAL_HELP).not.toContain("school’s")

    // One ellipsis character, not three full stops.
    expect(PAY_MODAL_WAITING).toBe("Waiting for your bank…")
    expect(PAY_MODAL_WAITING).not.toContain("...")

    expect(PAY_MODAL_CLOSE).toBe("✕")
    expect(PAY_MODAL_CLOSE_TITLE).toBe("Close")
  })
})
