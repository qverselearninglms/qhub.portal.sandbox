import { describe, expect, it } from "vitest"

import {
  formatCompact,
  formatDate,
  formatFull,
  toInvoice,
  toStats,
} from "@/modules/portal/data/billing"
import type {
  WireInstitutionBilling,
  WireInstitutionInvoice,
} from "@/services/institutionBillingApi"

// 4 September 2026, 10:00 WAT.
const NOW = new Date("2026-09-04T09:00:00Z")

const invoice = (
  over: Partial<WireInstitutionInvoice> = {}
): WireInstitutionInvoice => ({
  number: "INV-2027-001",
  description: "2026/2027 session · 184,206 students @ ₦1,000",
  currency: "NGN",
  totalMinor: 18_420_600_000,
  paidMinor: 0,
  status: "ISSUED",
  isOverdue: false,
  issuedOn: "2026-08-20",
  dueOn: "2026-09-19",
  paidAt: null,
  ...over,
})

describe("money", () => {
  it("writes rows in full, as the ledger does", () => {
    expect(formatFull(18_420_600_000, "NGN")).toBe("₦184,206,000")
  })

  it("abbreviates millions for the tiles, as the canvas does", () => {
    expect(formatCompact(18_420_600_000, "NGN")).toBe("₦184.2M")
  })

  it("does not invent a thousands form the design never uses", () => {
    // The canvas shows "₦184.2M" and a bare "₦0" and nothing between, so
    // below a million the full figure is written out rather than "₦550K".
    expect(formatCompact(55_000_000, "NGN")).toBe("₦550,000")
    expect(formatCompact(0, "NGN")).toBe("₦0")
  })

  it("falls back to the code for a currency with no symbol", () => {
    expect(formatFull(100_000, "XOF")).toBe("XOF 1,000")
  })
})

describe("formatDate", () => {
  it("omits the year within it, and names it outside — day first", () => {
    expect(formatDate("2026-08-20", NOW)).toBe("20 Aug")
    expect(formatDate("2025-10-02", NOW)).toBe("2 Oct 2025")
    expect(formatDate("2026-09-13", NOW)).toBe("13 Sep")
  })

  it("takes this year from Lagos, not the browser", () => {
    // 23:30Z on 31 December is already 1 January 2027 in Lagos, and still
    // 31 December 2026 in Los Angeles.
    const newYear = new Date("2026-12-31T23:30:00Z")

    expect(formatDate("2027-01-01", newYear)).toBe("1 Jan")
    expect(formatDate("2026-12-31", newYear)).toBe("31 Dec 2026")

    // 16:30Z on 31 December is still 2026 in Lagos — already 2027 in Tokyo.
    expect(formatDate("2026-12-31", new Date("2026-12-31T16:30:00Z"))).toBe(
      "31 Dec"
    )
  })

  it("has nothing to say about a missing date", () => {
    expect(formatDate(null, NOW)).toBe("—")
  })
})

describe("toStats", () => {
  const billing = (
    over: Partial<WireInstitutionBilling["summary"]> = {},
    rate: WireInstitutionBilling["rate"] = {
      perStudentMinor: 100_000,
      currency: "NGN",
    }
  ): WireInstitutionBilling => ({
    invoices: [],
    summary: {
      outstandingMinor: 18_420_600_000,
      outstandingCount: 1,
      overdueMinor: 0,
      overdueCount: 0,
      paidMinor: 17_891_100_000,
      paidCount: 1,
      currency: "NGN",
      ...over,
    },
    rate,
  })

  it("reads as the canvas draws it", () => {
    expect(toStats(billing())).toEqual([
      { label: "Outstanding", value: "₦184.2M", delta: "1 invoice" },
      { label: "Overdue", value: "₦0", delta: "—" },
      { label: "Paid this session", value: "₦178.9M", delta: "1 invoice" },
      {
        label: "Negotiated rate",
        value: "₦1,000",
        delta: "per student · session",
      },
    ])
  })

  it("pluralises a count above one", () => {
    expect(toStats(billing({ outstandingCount: 11 }))[0]?.delta).toBe(
      "11 invoices"
    )
  })

  it("says there is no rate rather than showing a free one", () => {
    // A rate of zero reads as free, which is a different claim from unknown.
    const stat = toStats(billing({}, null))[3]

    expect(stat?.value).toBe("—")
    expect(stat?.delta).toBe("no rate set")
  })
})

describe("toInvoice", () => {
  it("renames ISSUED to the canvas's UNPAID", () => {
    expect(toInvoice(invoice(), NOW).status).toBe("UNPAID")
  })

  it("shows the due date while unpaid", () => {
    expect(toInvoice(invoice(), NOW).due).toBe("19 Sep")
    expect(toInvoice(invoice(), NOW).issued).toBe("20 Aug")
  })

  it("shows when it was settled once paid, with the word that says so", () => {
    // The same column carries both facts; "Paid" is what tells them apart.
    const paid = toInvoice(
      invoice({
        status: "PAID",
        paidAt: "2025-10-28T09:12:00Z",
        dueOn: "2025-10-30",
      }),
      NOW
    )

    expect(paid.due).toBe("Paid 28 Oct 2025")
    expect(paid.status).toBe("PAID")
  })

  it("names the Lagos day a payment landed on", () => {
    // 23:30Z on 27 August is 28 August in Lagos — and still the 27th in UTC,
    // which the date used to be cut from.
    const paid = toInvoice(
      invoice({ status: "PAID", paidAt: "2026-08-27T23:30:00Z" }),
      NOW
    )

    expect(paid.due).toBe("Paid 28 Aug")
  })

  it("names the Lagos day for a paid instant sent with no zone", () => {
    // The raw DATETIME an older API sends, stored in UTC. Read as the
    // browser's local time it would say 27 Aug in Lagos and Tokyo.
    const paid = toInvoice(
      invoice({ status: "PAID", paidAt: "2026-08-27 23:30:00" }),
      NOW
    )

    expect(paid.due).toBe("Paid 28 Aug")
  })

  it("keeps a number quotable when there is no description", () => {
    const row = toInvoice(invoice({ description: null }), NOW)

    expect(row.ref).toBe("INV-2027-001")
    expect(row.desc).toBe("—")
  })
  it("shows a cancelled invoice as VOID, owed by nobody", () => {
    // It used to be withheld entirely, so an institution could not tell an
    // invoice had been withdrawn at all.
    const row = toInvoice(invoice({ status: "VOID" }))

    expect(row.status).toBe("VOID")
  })

  it("gives a cancelled invoice no due date", () => {
    // Nothing is owed on it, so a date there would read as a deadline.
    expect(toInvoice(invoice({ status: "VOID" })).due).toBe("—")
  })
})
