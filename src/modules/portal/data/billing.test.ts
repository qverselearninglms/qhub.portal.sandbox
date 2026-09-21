import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  HELD_EMPTY,
  HELD_SUB,
  HELD_TITLE,
  acceptConfirm,
  acceptedNotice,
  clearHeldClaim,
  formatCompact,
  formatDate,
  formatExact,
  formatFull,
  heldSinceLabel,
  refundConfirm,
  refundedNotice,
  toHeldCard,
  toHeldRow,
  toInvoice,
  toStats,
} from "@/modules/portal/data/billing"
import type {
  WireInstitutionBilling,
  WireInstitutionInvoice,
} from "@/services/institutionBillingApi"
import type { WireHeldPayment } from "@/services/heldPaymentsApi"

const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get, post },
  createApiQueryOptions: <T>(options: T) => options,
  createApiMutationOptions: <T>(options: T) => options,
}))

import {
  heldPaymentsApi,
  heldPaymentsKeys,
  heldPaymentsQueryOptions,
  retryHeldRead,
} from "@/services/heldPaymentsApi"
import { Billing } from "@/modules/portal/components/Billing"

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

/* ------------------------------------------------------------------ *
 * Held payments (bundle 66)
 * ------------------------------------------------------------------ */

/** The canvas's own row, Institution Portal.dc.html:3170. */
const heldWire = (over: Partial<WireHeldPayment> = {}): WireHeldPayment => ({
  paymentId: 91,
  // Longer than the drawn "PAY-88412": production references are tenant-keyed.
  reference: "PAY-12-2026-000418",
  gatewayReference: "CRD-7719-0042",
  payer: { name: "Adaeze Okafor", identifier: "CSC/2026/0412" },
  fee: { name: "Acceptance fee" },
  session: { name: "2026/2027" },
  expectedMinor: 4_500_000,
  receivedMinor: 4_450_000,
  currency: "NGN",
  reportedCurrency: "NGN",
  mismatch: ["amount"],
  // 12:20 WAT on 2 September — two whole Lagos days before NOW.
  heldSince: "2026-09-02T11:20:00Z",
  ...over,
})

describe("the card's own copy", () => {
  it("is the canvas's, word for word", () => {
    expect(HELD_TITLE).toBe("Held payments")
    expect(HELD_SUB).toBe(
      "A payment whose amount doesn't match its fee is held for a person to decide — the payer is told it's under review, never a bare “pending”."
    )
    expect(HELD_EMPTY).toBe(
      "Nothing held — mismatched payments land here for a person to decide."
    )
  })

  it("keeps the curly quotes the sub-line is drawn with", () => {
    // Straight quotes here would be a different sentence from the drawn one.
    expect(HELD_SUB).toContain("“pending”")
  })
})

describe("toHeldRow", () => {
  it("reads as the canvas draws it", () => {
    const row = toHeldRow(heldWire(), NOW)

    expect(row.payer).toBe("Adaeze Okafor · CSC/2026/0412")
    expect(row.fee).toBe("Acceptance fee · 2026/2027")
    expect(row.amounts).toBe("₦45,000 expected · ₦44,500 received")
    expect(row.since).toBe("Held 2 days")
  })

  it("prints a tenant-keyed reference whole", () => {
    // The drawn sample is "PAY-88412"; what production mints is longer, and
    // the mono cell carries it rather than a truncation.
    expect(toHeldRow(heldWire(), NOW).ref).toBe("PAY-12-2026-000418")
  })

  it("names a payer with no number by their name alone", () => {
    const row = toHeldRow(
      heldWire({ payer: { name: "Adaeze Okafor", identifier: null } }),
      NOW
    )

    expect(row.payer).toBe("Adaeze Okafor")
  })

  it("falls back to the number when the institution holds no name", () => {
    const row = toHeldRow(
      heldWire({ payer: { name: "", identifier: "CSC/2026/0412" } }),
      NOW
    )

    expect(row.payer).toBe("CSC/2026/0412")
  })

  it("has nothing to say about a payer it knows neither way", () => {
    const row = toHeldRow(
      heldWire({ payer: { name: "  ", identifier: null } }),
      NOW
    )

    expect(row.payer).toBe("—")
  })

  it("drops the session when nothing names one", () => {
    // The shape D-36(2) gives the payer's own title: the fee alone.
    expect(toHeldRow(heldWire({ session: null }), NOW).fee).toBe(
      "Acceptance fee"
    )
  })

  it("writes an unreadable received amount as a dash, not a zero", () => {
    // D-36(8). "₦0 received" is a different claim from "nobody can read it".
    const row = toHeldRow(heldWire({ receivedMinor: null }), NOW)

    expect(row.amounts).toBe("₦45,000 expected · — received")
    expect(row.received).toBe("—")
    expect(row.shortfall).toBe("—")
  })

  it("shows what arrived in the currency it arrived in", () => {
    // A currency hold is only legible when both halves keep their own symbol.
    const row = toHeldRow(
      heldWire({
        reportedCurrency: "USD",
        receivedMinor: 3_000_00,
        mismatch: ["currency"],
      }),
      NOW
    )

    expect(row.amounts).toBe("₦45,000 expected · $3,000 received")
  })
})

describe("heldSinceLabel", () => {
  it("counts whole Lagos days", () => {
    expect(heldSinceLabel("2026-09-02T11:20:00Z", NOW)).toBe("Held 2 days")
    expect(heldSinceLabel("2026-09-03T11:20:00Z", NOW)).toBe("Held 1 day")
  })

  it("says today rather than nought days", () => {
    // The rule the portal's other day count already ships (closingDateNote).
    expect(heldSinceLabel("2026-09-04T08:00:00Z", NOW)).toBe("Held today")
  })

  it("counts from Lagos, not from the browser", () => {
    // 23:30Z on 3 September is already 4 September in Lagos: held today, not
    // held one day.
    expect(heldSinceLabel("2026-09-03T23:30:00Z", NOW)).toBe("Held today")
  })

  it("has nothing to count when the instant is missing or unreadable", () => {
    expect(heldSinceLabel(null, NOW)).toBe("—")
    expect(heldSinceLabel("not-a-time", NOW)).toBe("—")
  })
})

describe("whether Accept as paid is offered", () => {
  const offered = (over: Partial<WireHeldPayment>) =>
    toHeldRow(heldWire(over), NOW).canAccept

  it("is offered on an amount-only shortfall", () => {
    expect(offered({})).toBe(true)
  })

  it("is withheld from a hold that is not about the amount", () => {
    // D-36(7): those rows are offered "Refund & re-invoice" alone, and the
    // endpoint answers 409 HOLD_NOT_ABOUT_THE_AMOUNT to anything else.
    expect(offered({ mismatch: ["currency"] })).toBe(false)
    expect(offered({ mismatch: ["businessRef"] })).toBe(false)
    expect(offered({ mismatch: ["gateway_refund"] })).toBe(false)
    expect(offered({ mismatch: ["amount", "currency"] })).toBe(false)
  })

  it("is withheld from an overpayment", () => {
    // Both halves of it: the reason recorded, and more money than the bill.
    expect(
      offered({ mismatch: ["amount", "overpayment"], receivedMinor: 5_000_000 })
    ).toBe(false)
    expect(offered({ receivedMinor: 5_000_000 })).toBe(false)
  })

  it("is withheld from a hold whose reason was never recorded", () => {
    expect(offered({ mismatch: [] })).toBe(false)
  })

  it("is withheld when nobody can read what arrived", () => {
    expect(offered({ receivedMinor: null })).toBe(false)
  })

  it("is withheld when nothing arrived", () => {
    // Letting a whole fee go is a waive: a different permission and a
    // different trail (NOTHING_ARRIVED).
    expect(offered({ receivedMinor: 0 })).toBe(false)
  })
})

describe("the two confirms", () => {
  const row = toHeldRow(heldWire(), NOW)

  it("accepts in the canvas's words", () => {
    expect(acceptConfirm(row)).toEqual({
      title: "Accept PAY-12-2026-000418 as paid?",
      body: "The ₦500 shortfall is written off and the fee marks PAID. The payer is told their admission payment is confirmed. The write-off is logged with your name.",
      label: "Accept — write off ₦500",
    })
  })

  it("refunds in the canvas's words", () => {
    expect(refundConfirm(row)).toEqual({
      title: "Refund PAY-12-2026-000418 and re-invoice?",
      body: "₦44,500 goes back to the payer and a fresh fee for the full ₦45,000 is issued. They are told why: the amount received didn't match the fee.",
      label: "Refund & re-invoice",
    })
  })

  it("names this row's own shortfall in both places it appears", () => {
    // Body and button label are one figure: a confirm that said "₦500" over
    // a button that wrote off ₦5,000 would be the worst kind of true.
    const bigger = toHeldRow(heldWire({ receivedMinor: 4_000_000 }), NOW)
    const copy = acceptConfirm(bigger)

    expect(copy.body).toContain("The ₦5,000 shortfall is written off")
    expect(copy.label).toBe("Accept — write off ₦5,000")
  })
})

describe("the receipts", () => {
  const row = toHeldRow(heldWire(), NOW)

  it("quotes the server's write-off, not the card's arithmetic", () => {
    // The write-off was computed under the invoice's row lock. A receipt
    // naming the card's own subtraction could name a figure the ledger has
    // never held — here, the amount changed between the draw and the accept.
    expect(acceptedNotice(row, 50_000)).toBe(
      "PAY-12-2026-000418 accepted as paid — ₦500 written off · payer notified · logged"
    )
    expect(acceptedNotice(row, 120_000)).toContain("₦1,200 written off")
  })

  it("names the fresh fee as it is stored", () => {
    expect(refundedNotice(row)).toBe(
      "PAY-12-2026-000418 refunded — fresh Acceptance fee issued · payer notified with the reason"
    )
  })

  it("keeps the sentence whole when the fee type has gone", () => {
    const orphan = toHeldRow(heldWire({ fee: { name: null } }), NOW)

    expect(orphan.fee).toBe("—")
    expect(refundedNotice(orphan)).toBe(
      "PAY-12-2026-000418 refunded — fresh fee issued · payer notified with the reason"
    )
  })
})

describe("the held queue's requests", () => {
  beforeEach(() => {
    get.mockReset()
    post.mockReset()
  })

  it("invalidating the list hits the key the list is cached under", () => {
    // The page invalidates heldPaymentsKeys.all after a decision. A key that
    // drifted from the query's own would no-op in silence, and the row just
    // decided would sit there until the tab was reloaded.
    expect(heldPaymentsQueryOptions.list().queryKey).toBe(heldPaymentsKeys.all)
  })

  it("reads the queue from the staff route, authenticated", async () => {
    get.mockResolvedValue({ data: [heldWire()] })

    await expect(heldPaymentsApi.list()).resolves.toEqual([heldWire()])
    expect(get).toHaveBeenCalledWith("/fees/payments/held", {
      access_token: true,
    })
  })

  it("answers an empty envelope with an empty queue", async () => {
    get.mockResolvedValue({})

    await expect(heldPaymentsApi.list()).resolves.toEqual([])
  })

  it("echoes the amount the confirm named back to the accept", async () => {
    // The whole point of the echo: the write-off is taken against the figure
    // the person saw, and a row that moved since is refused rather than
    // written off at whatever it now says.
    post.mockResolvedValue({ paymentId: 91, writtenOffMinor: 50_000 })

    await heldPaymentsApi.accept(91, 4_450_000)

    expect(post).toHaveBeenCalledWith(
      "/fees/payments/91/accept",
      { expectedReceivedMinor: 4_450_000 },
      { access_token: true }
    )
  })

  it("records a refund against the payment", async () => {
    post.mockResolvedValue({})

    await heldPaymentsApi.refund(91)

    expect(post).toHaveBeenCalledWith(
      "/fees/payments/91/refund",
      {},
      { access_token: true }
    )
  })
})

/* ------------------------------------------------------------------ *
 * Kobo (the mismatch the queue exists for)
 * ------------------------------------------------------------------ */

describe("formatExact", () => {
  it("prints a whole number of naira exactly as the ledger rows do", () => {
    // Every drawn sample is whole naira, so the card's figures are unchanged
    // by the kobo-aware formatter.
    expect(formatExact(4_500_000, "NGN")).toBe(formatFull(4_500_000, "NGN"))
    expect(formatExact(50_000, "NGN")).toBe("₦500")
    expect(formatExact(0, "NGN")).toBe("₦0")
  })

  it("keeps the kobo when there are any", () => {
    expect(formatExact(4_499_975, "NGN")).toBe("₦44,999.75")
    expect(formatExact(25, "NGN")).toBe("₦0.25")
    expect(formatExact(50, "NGN")).toBe("₦0.50")
    expect(formatExact(100_050, "USD")).toBe("$1,000.50")
  })
})

describe("a sub-naira mismatch", () => {
  // The hold exists BECAUSE the reported amount is not the fee's, and the
  // server compares them as exact strings with no tolerance at all
  // (PaymentService::heldReason). Rounded to whole naira, the one figure the
  // operator is deciding on disappears.
  const row = toHeldRow(heldWire({ receivedMinor: 4_499_975 }), NOW)

  it("is still visible in the amounts cell", () => {
    expect(row.amounts).toBe("₦45,000 expected · ₦44,999.75 received")
  })

  it("is the shortfall, not zero", () => {
    expect(row.shortfall).toBe("₦0.25")
  })

  it("is what the confirm and its button promise", () => {
    const copy = acceptConfirm(row)

    expect(copy.body).toContain("The ₦0.25 shortfall is written off")
    expect(copy.label).toBe("Accept — write off ₦0.25")
  })

  it("is what the receipt says was written off", () => {
    expect(acceptedNotice(row, 25)).toBe(
      "PAY-12-2026-000418 accepted as paid — ₦0.25 written off · payer notified · logged"
    )
  })

  it("is not rounded up either", () => {
    // 50 kobo rounds away from zero: a button promising "₦1" over ₦0.50
    // written off is the same defect pointing the other way.
    const half = toHeldRow(heldWire({ receivedMinor: 4_499_950 }), NOW)

    expect(half.shortfall).toBe("₦0.50")
    expect(acceptConfirm(half).label).toBe("Accept — write off ₦0.50")
  })

  it("never inflates the fee the refund promises", () => {
    const over = toHeldRow(heldWire({ expectedMinor: 4_500_050 }), NOW)

    expect(over.expected).toBe("₦45,000.50")
    expect(refundConfirm(over).body).toContain("the full ₦45,000.50 is issued")
  })
})

/* ------------------------------------------------------------------ *
 * What the card draws, from the query behind it
 * ------------------------------------------------------------------ */

const query = (over: {
  isPending?: boolean
  isError?: boolean
  error?: unknown
  data?: WireHeldPayment[]
}) => ({
  isPending: false,
  isError: false,
  error: null,
  ...over,
})

describe("toHeldCard", () => {
  it("draws the queue when the read answered", () => {
    const card = toHeldCard(query({ data: [heldWire()] }), NOW)

    expect(card.failed).toBe(false)
    expect(card.rows?.map((r) => r.ref)).toEqual(["PAY-12-2026-000418"])
  })

  it("withholds the card from an account that may not read the queue", () => {
    // 403 is "not for you" — the list is gated on payments.manage and STAFF,
    // HOD, DEAN and DIRECTOR all reach this view without it. "Nothing held"
    // is a claim about the queue that a refusal does not support.
    const card = toHeldCard(
      query({ isError: true, error: { status: 403 } }),
      NOW
    )

    expect(card.rows).toBeNull()
    expect(card.failed).toBe(false)
  })

  it("keeps the card when the read FAILED, and says nothing about the queue", () => {
    // A 500, a timeout or a dropped connection supports that claim no better
    // than a 403 does. Withholding the card would tell a bursar with money in
    // the queue that there is none, by omission.
    for (const status of [500, 502, null]) {
      const card = toHeldCard(query({ isError: true, error: { status } }), NOW)

      expect(card.rows).toEqual([])
      expect(card.failed).toBe(true)
    }
  })

  it("draws nothing at all until the first read answers", () => {
    // Not an empty queue, and not yet a refusal: an account that may not read
    // this queue never sees the amber card appear and withdraw.
    const card = toHeldCard(query({ isPending: true }), NOW)

    expect(card.rows).toBeNull()
    expect(card.failed).toBe(false)
  })
})

describe("the card's empty line", () => {
  const draw = (props: Record<string, unknown>) =>
    renderToStaticMarkup(
      createElement(Billing, {
        stats: [],
        invoices: [],
        held: [],
        ...props,
      } as never)
    )

  it("says the queue is empty when the queue is empty", () => {
    expect(draw({})).toContain(HELD_EMPTY)
  })

  it("says nothing about the queue when the read failed", () => {
    const html = draw({ heldFailed: true })

    expect(html).toContain(HELD_TITLE)
    expect(html).not.toContain(HELD_EMPTY)
  })

  it("is not drawn at all when the queue may not be read", () => {
    const html = draw({ held: null })

    expect(html).not.toContain(HELD_TITLE)
    expect(html).not.toContain(HELD_EMPTY)
  })
})

describe("retrying the held read", () => {
  it("takes a refusal for an answer on the first try", () => {
    // Most accounts that reach Billing are refused this queue. Under the
    // app-wide default (retry: 3) each of them would spend four round-trips
    // on an answer the first request already gave.
    expect(retryHeldRead(0, { status: 403 })).toBe(false)
  })

  it("asks once more when the read failed", () => {
    expect(retryHeldRead(0, { status: 500 })).toBe(true)
    expect(retryHeldRead(1, { status: 500 })).toBe(false)
    expect(retryHeldRead(0, new Error("network"))).toBe(true)
  })

  it("is the policy the query actually carries", () => {
    expect(heldPaymentsQueryOptions.list().retry).toBe(retryHeldRead)
  })
})

describe("clearHeldClaim", () => {
  it("clears the claim that is settling", () => {
    expect(clearHeldClaim(91, 91)).toBeNull()
  })

  it("leaves a second row's claim alone", () => {
    // Row A settling must not un-mute row B, which is still out; and row B
    // being claimed must not un-mute row A. Either way round, the row whose
    // decision is still with the server keeps its controls muted.
    expect(clearHeldClaim(92, 91)).toBe(92)
    expect(clearHeldClaim(null, 91)).toBeNull()
  })
})
