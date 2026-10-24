import { describe, expect, it } from "vitest"

import { InvoiceStatusSchema } from "@/modules/fee-management/schemas/common.schema"
import type { InvoiceStatus } from "@/modules/fee-management/types"

import {
  chipTone,
  drawnStatus,
  isOwed,
  nextDue,
  OWED,
  rows,
  summarise,
  type PayableInvoice,
} from "./payments.model"

/**
 * THE STUDENT PAYMENTS LIST, as data.
 *
 * Two things here are worth more than the rest: that every status the API can
 * send is accounted for, and that the figure drawn largest on the screen — what
 * a student believes they owe — is exact.
 */

function invoice(over: Partial<PayableInvoice> = {}): PayableInvoice {
  return {
    id: 1,
    invoiceNumber: "INV-0001",
    feeType: { name: "Tuition" },
    amount: "50000.00",
    amountPaid: "0.00",
    dueDate: "2026-11-07T00:00:00+01:00",
    status: "PENDING",
    session: { name: "2026/2027" },
    ...over,
  }
}

describe("the drawn chip", () => {
  it("renames the two statuses the canvas calls something else", () => {
    // THE TRAP. The canvas draws "DUE" and "PART-PAID"; the API sends PENDING
    // and PARTIALLY_PAID. Lifting the drawn strings as statuses produces two
    // chips that never render.
    expect(drawnStatus("PENDING")).toBe("DUE")
    expect(drawnStatus("PARTIALLY_PAID")).toBe("PART-PAID")
  })

  it("passes through the two that already agree", () => {
    expect(drawnStatus("PAID")).toBe("PAID")
    expect(drawnStatus("OVERDUE")).toBe("OVERDUE")
  })

  it("draws the two settled statuses B122 added", () => {
    // These answered null until B122 ruled on them, rather than carrying a
    // chip I had invented.
    expect(drawnStatus("WAIVED")).toBe("WAIVED")
    expect(drawnStatus("CANCELLED")).toBe("CANCELLED")
  })

  it("gives a waived bill the same good tone as a paid one", () => {
    // B122's ruling and its reason: "for the student it's a settled,
    // favourable outcome, a debt they no longer carry." A cautionary colour
    // against a forgiven debt reads as a problem.
    expect(chipTone("WAIVED")).toBe("good")
    expect(chipTone("WAIVED")).toBe(chipTone("PAID"))
  })

  it("mutes a cancelled bill, and does not mute the others", () => {
    // "because the invoice shouldn't have existed". The negative half stops a
    // mutant muting everything.
    expect(chipTone("CANCELLED")).toBe("mute")
    expect(chipTone("OVERDUE")).toBe("warn")
    expect(chipTone("DUE")).toBe("due")
    expect(chipTone("PART-PAID")).toBe("due")
  })

  it("accounts for every status the API can actually send", () => {
    // The guard that matters. A seventh status added to the schema arrives
    // here with no chip and no decision, and this fails rather than letting a
    // student meet a blank row. Driven off the SCHEMA, not a list copied from
    // it, so the two cannot drift.
    // Every status now has a chip, so there is nothing to excuse. A seventh
    // added to the schema arrives here with none and fails, rather than
    // letting a student meet a blank row.
    for (const status of InvoiceStatusSchema.options) {
      expect(drawnStatus(status), `${status} has no chip`).not.toBeNull()
    }
  })

  it("treats exactly the legacy list's three statuses as debts", () => {
    // Not re-decided here: my-fees-list.tsx already sorts on these three, and
    // a second answer in this file would be a second truth about what a
    // student owes.
    expect([...OWED].sort()).toEqual(["OVERDUE", "PARTIALLY_PAID", "PENDING"])

    expect(isOwed("PENDING")).toBe(true)
    expect(isOwed("PARTIALLY_PAID")).toBe(true)
    expect(isOwed("OVERDUE")).toBe(true)
    expect(isOwed("PAID")).toBe(false)
    expect(isOwed("CANCELLED")).toBe(false)
    expect(isOwed("WAIVED")).toBe(false)
  })
})

describe("the summary card", () => {
  it("draws outstanding, paid and total in the canvas's words", () => {
    const summary = summarise([
      invoice({
        id: 1,
        amount: "70000.00",
        amountPaid: "45000.00",
        status: "PARTIALLY_PAID",
      }),
      invoice({
        id: 2,
        amount: "50000.00",
        amountPaid: "0.00",
        status: "PENDING",
      }),
    ])

    expect(summary.owed).toBe("₦75,000.00")
    expect(summary.paidLine).toBe("₦45,000.00 paid")
    expect(summary.totalLine).toBe("of ₦120,000.00")
    expect(summary.session).toBe("2026/2027")
    expect(summary.allPaid).toBe(false)
  })

  it("adds two-decimal amounts exactly", () => {
    // THE REASON THE SUMS ARE IN KOBO. These three as floats give
    // 0.30000000000000004, and the figure drawn largest on this screen is
    // what a student believes they owe. Asserted as an exact string, not a
    // tolerance — a penny wrong is wrong.
    const summary = summarise([
      invoice({ id: 1, amount: "0.10", amountPaid: "0.00" }),
      invoice({ id: 2, amount: "0.20", amountPaid: "0.00" }),
      invoice({ id: 3, amount: "1000.57", amountPaid: "0.00" }),
    ])

    expect(summary.owed).toBe("₦1,000.87")
    expect(summary.totalLine).toBe("of ₦1,000.87")
  })

  it("leaves a withdrawn bill out of both sums", () => {
    // A waived invoice is not part of what is owed, and counting its payments
    // would credit a student for settling something nobody charges. The
    // discriminating fixture: the waived row is LARGER than the live one, so
    // including it would change every figure on the card.
    const summary = summarise([
      invoice({
        id: 1,
        amount: "50000.00",
        amountPaid: "10000.00",
        status: "PARTIALLY_PAID",
      }),
      invoice({
        id: 2,
        amount: "900000.00",
        amountPaid: "900000.00",
        status: "WAIVED",
      }),
      invoice({
        id: 3,
        amount: "800000.00",
        amountPaid: "0.00",
        status: "CANCELLED",
      }),
    ])

    expect(summary.owed).toBe("₦40,000.00")
    expect(summary.paidLine).toBe("₦10,000.00 paid")
    expect(summary.totalLine).toBe("of ₦50,000.00")
  })

  it("says everything is settled when nothing is left", () => {
    const summary = summarise([
      invoice({ amount: "50000.00", amountPaid: "50000.00", status: "PAID" }),
    ])

    expect(summary.allPaid).toBe(true)
    expect(summary.owed).toBe("₦0.00")
  })

  it("never shows a negative outstanding figure", () => {
    // An overpayment is the bursary's to resolve — the student app's own copy
    // says a payment that does not match its fee is held for them. A card
    // reading "-₦2,000.00" would tell a student the school owes them money.
    const summary = summarise([
      invoice({ amount: "50000.00", amountPaid: "52000.00", status: "PAID" }),
    ])

    expect(summary.owed).toBe("₦0.00")
    expect(summary.allPaid).toBe(true)
  })

  it("has nothing to total when there are no invoices", () => {
    const summary = summarise([])

    expect(summary.owed).toBe("₦0.00")
    expect(summary.session).toBeNull()
    expect(summary.allPaid).toBe(true)
  })

  it("heads the card with a session even when the first bill names none", () => {
    const summary = summarise([
      invoice({ id: 1, session: null }),
      invoice({ id: 2, session: { name: "2026/2027" } }),
    ])

    expect(summary.session).toBe("2026/2027")
  })
})

describe("the rows", () => {
  it("puts debts first, soonest due, and settled rows newest first", () => {
    // THE TWO GROUPS SORT IN OPPOSITE DIRECTIONS (B122), so one fixture pins
    // both: debts ascending by date, settled descending. A single ascending
    // sort across the lot would bury this term's receipts under first-year
    // ones.
    const listed = rows([
      invoice({ id: 4, status: "PAID", dueDate: "2026-01-01T00:00:00+01:00" }),
      invoice({
        id: 2,
        status: "PENDING",
        dueDate: "2026-12-01T00:00:00+01:00",
      }),
      invoice({
        id: 5,
        status: "WAIVED",
        dueDate: "2026-06-01T00:00:00+01:00",
      }),
      invoice({
        id: 3,
        status: "OVERDUE",
        dueDate: "2026-03-01T00:00:00+01:00",
      }),
    ])

    expect(listed.map((r) => r.id)).toEqual([3, 2, 5, 4])
  })

  it("reports a part payment in the canvas's sentence", () => {
    const [row] = rows([
      invoice({
        amount: "50000.00",
        amountPaid: "20000.00",
        status: "PARTIALLY_PAID",
      }),
    ])

    expect(row.partLine).toBe("₦20,000.00 of ₦50,000.00 paid")
    expect(row.status).toBe("PART-PAID")
  })

  it("reports no part payment on a row that is settled or untouched", () => {
    // A fully paid row already says PAID, and a row with nothing paid has no
    // part to report. Both would otherwise draw a redundant or absurd line.
    const [settled] = rows([
      invoice({ amount: "500.00", amountPaid: "500.00", status: "PAID" }),
    ])
    const [untouched] = rows([
      invoice({ amount: "500.00", amountPaid: "0.00", status: "PENDING" }),
    ])

    expect(settled.partLine).toBeNull()
    expect(untouched.partLine).toBeNull()
  })

  it("names the fee and the invoice number", () => {
    const [row] = rows([
      invoice({
        feeType: { name: "Registration" },
        invoiceNumber: "INV-2026-0042",
      }),
    ])

    expect(row.name).toBe("Registration")
    expect(row.sub).toBe("INV-2026-0042")
    expect(row.amount).toBe("₦50,000.00")
  })
})

describe("pay next due", () => {
  it("picks the soonest-due debt", () => {
    const next = nextDue([
      invoice({
        id: 1,
        status: "PENDING",
        dueDate: "2026-12-01T00:00:00+01:00",
      }),
      invoice({
        id: 2,
        status: "OVERDUE",
        dueDate: "2026-03-01T00:00:00+01:00",
      }),
    ])

    expect(next?.id).toBe(2)
  })

  it("ignores a bill that is not a debt, however soon it falls", () => {
    // The discriminating case: the paid and the waived rows are due EARLIEST,
    // so a selection that sorted by date before filtering would return one.
    const next = nextDue([
      invoice({ id: 1, status: "PAID", dueDate: "2026-01-01T00:00:00+01:00" }),
      invoice({
        id: 2,
        status: "WAIVED",
        dueDate: "2026-01-02T00:00:00+01:00",
      }),
      invoice({
        id: 3,
        status: "PENDING",
        dueDate: "2026-12-01T00:00:00+01:00",
      }),
    ])

    expect(next?.id).toBe(3)
  })

  it("has nothing to pay when nothing is owed", () => {
    expect(nextDue([invoice({ status: "PAID" })])).toBeNull()
    expect(nextDue([])).toBeNull()
  })
})

describe("the status vocabulary", () => {
  it("is the API's own, so a renamed status cannot pass unnoticed", () => {
    // Pins the wire contract. Every one of these arrives from the server and
    // nothing in our own code would notice if one were spelled differently.
    const expected: InvoiceStatus[] = [
      "PENDING",
      "PARTIALLY_PAID",
      "PAID",
      "OVERDUE",
      "CANCELLED",
      "WAIVED",
    ]

    expect([...InvoiceStatusSchema.options]).toEqual(expected)
  })
})
