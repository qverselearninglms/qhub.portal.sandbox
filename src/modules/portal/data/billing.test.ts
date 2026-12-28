import { readFileSync } from "node:fs"
import path from "node:path"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  HELD_EMPTY,
  HELD_GATEWAY_REFUND_PILL,
  HELD_MATCH_EMPTY,
  HELD_MATCH_LABEL,
  HELD_MATCH_REFUSED,
  HELD_MATCH_UNREADABLE,
  HELD_REFUND_HELPER,
  HELD_SUB,
  HELD_TITLE,
  HELD_UNREADABLE,
  acceptConfirm,
  acceptedNotice,
  clearHeldClaim,
  gatewayDashboardUrl,
  heldGatewayLabel,
  formatCompact,
  formatDate,
  formatExact,
  formatFull,
  heldSinceLabel,
  matchCandidates,
  matchRefusal,
  matchTitle,
  pickerDismiss,
  refundConfirm,
  refundedNotice,
  toHeldCard,
  toHeldRow,
  toInvoice,
  toStats,
  type HeldRow,
} from "@/modules/portal/data/billing"
import type {
  WireInstitutionBilling,
  WireInstitutionInvoice,
} from "@/services/institutionBillingApi"
import type {
  PayerInvoices,
  WireHeldPayment,
  WireInvoice,
} from "@/services/heldPaymentsApi"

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
import { Billing, MatchPicker } from "@/modules/portal/components/Billing"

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
  // The canvas's row is one of the school's 4,182 past Credo payments
  // (qhub_handoff/b75/gateway.js:45), so the fixture is stamped `credo` — which
  // is also the only provider a dashboard address is held for, and therefore
  // the only one whose rows draw the link at all.
  gatewayProvider: "credo",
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

  it("names no figure at all when nobody can read what arrived", () => {
    // Bundle 67 ruling 5 (README:1461-1463) overturns D-36(8): the cell is
    // replaced whole rather than dashed in one half, because "₦45,000
    // expected · — received" reads as a figure we are still waiting for when
    // the truth is that Credo's answer was not an amount.
    const row = toHeldRow(heldWire({ receivedMinor: null }), NOW)

    expect(row.amounts).toBe("amount unreadable — gateway ref CRD-7719-0042")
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
    // D-36(7): those rows are offered "Mark refunded" alone, and the
    // endpoint answers 409 HOLD_NOT_ABOUT_THE_AMOUNT to anything else.
    expect(offered({ mismatch: ["currency"] })).toBe(false)
    expect(offered({ mismatch: ["businessRef"] })).toBe(false)
    expect(offered({ mismatch: ["gateway_refund"] })).toBe(false)
    expect(offered({ mismatch: ["amount", "currency"] })).toBe(false)
  })

  it("is offered on ruling 3's overpayment, which D-36(6) withheld it from", () => {
    // README:1455-1457 gives an accept body FOR an overpayment, so the
    // control is offered on those rows: both halves of the shape, and more
    // money than the bill.
    expect(
      offered({ mismatch: ["amount", "overpayment"], receivedMinor: 5_000_000 })
    ).toBe(true)
  })

  it("takes ruling 3's shape in either order the wire sends it", () => {
    // The endpoint sorts before it compares (overpaymentCreditMinor), so a
    // row is the same decision whichever order heldReason() recorded.
    expect(
      offered({ mismatch: ["overpayment", "amount"], receivedMinor: 5_000_000 })
    ).toBe(true)
  })

  it("is withheld from a bare overpayment, whatever the figures look like", () => {
    // The shape a MANUAL verify produces, where the "received" figure is one
    // an admin typed rather than one Credo reported. The endpoint refuses it
    // outright (overpaymentCreditMinor requires the exact pair, and a bare
    // one then meets INVOICE_SETTLED), so the card must not offer it: one
    // payments.manage holder could otherwise verify their own figure and
    // accept it into a credit on somebody else's account.
    expect(
      offered({ mismatch: ["overpayment"], receivedMinor: 5_000_000 })
    ).toBe(false)
  })

  it("is withheld from an overpayment held for something else as well", () => {
    // Ruling 4 (README:1458-1460) leaves a currency mismatch record-refund
    // only — "we hold no FX" — and the pair has to be exact, not a superset.
    expect(
      offered({
        mismatch: ["amount", "overpayment", "currency"],
        receivedMinor: 5_000_000,
      })
    ).toBe(false)
    expect(
      offered({
        mismatch: ["amount", "overpayment", "gateway_refund"],
        receivedMinor: 5_000_000,
      })
    ).toBe(false)
  })

  it("is withheld when more arrived on a fee that is not ruling 3's", () => {
    // An amount-only hold that overshoots is still RECEIVED_AMOUNT_EXCEEDS_FEE:
    // nothing recorded it as an overpayment, so there is no already-paid fee
    // for the extra to become a credit beside.
    expect(offered({ receivedMinor: 5_000_000 })).toBe(false)
  })

  it("is withheld from a double payment that overpays by nothing", () => {
    // Held for the overpayment because the fee was already paid, but exactly
    // what it bills arrived: there is no "extra ₦{n}", the endpoint refuses
    // it, and the ruled body would promise a credit of ₦0.
    expect(
      offered({ mismatch: ["amount", "overpayment"], receivedMinor: 4_500_000 })
    ).toBe(false)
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

  it("records the refund in the canvas's words", () => {
    // Institution Portal.dc.html:3250-3253 under README:1450-1454 — a record
    // of a refund the bursary made, and the fee that was already there
    // opening again. Exact equality: this is the sentence that stops an
    // operator believing QHub sent the money.
    expect(refundConfirm(row)).toEqual({
      title: "Mark PAY-12-2026-000418 refunded?",
      body: "Refunds happen at your bank or gateway — this records that ₦44,500 went back, notifies the payer with the reason, and the fee is open again. Only mark it after the bursary has refunded.",
      label: "Mark refunded",
    })
  })

  it("names this row's own received amount, not the fixture's", () => {
    const other = toHeldRow(heldWire({ receivedMinor: 4_000_000 }), NOW)

    expect(refundConfirm(other).body).toContain(
      "records that ₦40,000 went back"
    )
  })

  it("names this row's own shortfall in both places it appears", () => {
    // Body and button label are one figure: a confirm that said "₦500" over
    // a button that wrote off ₦5,000 would be the worst kind of true.
    const bigger = toHeldRow(heldWire({ receivedMinor: 4_000_000 }), NOW)
    const copy = acceptConfirm(bigger)

    expect(copy.body).toContain("The ₦5,000 shortfall is written off")
    expect(copy.label).toBe("Accept — write off ₦5,000")
  })

  it("accepts an overpayment in the ruling's words", () => {
    // README:1455-1457, character for character. Exact equality: this is the
    // sentence that tells a bursar the paid fee is not being touched, and a
    // paraphrase of it is a different promise.
    const over = toHeldRow(
      heldWire({
        mismatch: ["amount", "overpayment"],
        receivedMinor: 5_000_000,
      }),
      NOW
    )

    expect(acceptConfirm(over)).toEqual({
      title: "Accept PAY-12-2026-000418 as paid?",
      body: "This invoice is already paid. Accepting records the extra ₦5,000 as a credit on the account; refunding sends it back. Nothing about the paid fee changes.",
      label: "Accept as paid",
    })
  })

  it("names this row's own extra, and never the shortfall's figure", () => {
    // received − expected, not expected − received: `h.shortfall` is negative
    // on these rows and would print "₦-5,000" into the ruled sentence.
    const over = toHeldRow(
      heldWire({
        mismatch: ["amount", "overpayment"],
        receivedMinor: 4_512_500,
      }),
      NOW
    )

    expect(over.overpayment).toBe("₦125")
    expect(acceptConfirm(over).body).toContain("records the extra ₦125 as a")
  })

  it("keeps the write-off confirm for a shortfall untouched", () => {
    // The ruling adds an accept; it does not revise the one that shipped.
    expect(toHeldRow(heldWire(), NOW).overpayment).toBeNull()
    expect(acceptConfirm(toHeldRow(heldWire(), NOW)).label).toBe(
      "Accept — write off ₦500"
    )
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

  it("never reports a credit as ₦0 written off", () => {
    // recordOverpaymentCredit() answers writtenOffMinor 0 because nothing was
    // let off — the ruled promise is that nothing about the paid fee changed.
    // Fallen through to the drawn line, that reads as a decision that did
    // nothing, on the one surface recording what a bursar just did with real
    // money.
    const over = toHeldRow(
      heldWire({
        mismatch: ["amount", "overpayment"],
        receivedMinor: 5_000_000,
      }),
      NOW
    )

    expect(acceptedNotice(over, 0)).toBe(
      "PAY-12-2026-000418 accepted as paid — the extra recorded as a credit on the account · payer notified · logged"
    )
    expect(acceptedNotice(over, 0)).not.toContain("written off")
  })

  it("quotes no figure at all on a credit, the card's own least of all", () => {
    // `creditedMinor` is the server's and does not reach this function; the
    // card's subtraction is exactly what the write-off line above refuses to
    // name. So the line names the thing, and says the same words whatever
    // the extra was.
    const small = toHeldRow(
      heldWire({
        mismatch: ["amount", "overpayment"],
        receivedMinor: 4_512_500,
      }),
      NOW
    )
    const large = toHeldRow(
      heldWire({
        mismatch: ["amount", "overpayment"],
        receivedMinor: 9_000_000,
      }),
      NOW
    )

    expect(acceptedNotice(small, 0)).toBe(acceptedNotice(large, 0))
    expect(acceptedNotice(small, 0)).not.toContain("₦")
  })

  it("says the fee is open again, and names no fee", () => {
    expect(refundedNotice(row)).toBe(
      "PAY-12-2026-000418 marked refunded — the fee is open again · payer notified with the reason"
    )
  })

  /*
   * B222 §6 — the false case. This toast used to claim a reopened fee on every
   * refund, including the PAID, CANCELLED and WAIVED invoices D-36(7) sends
   * here, where reopenFee() touches nothing.
   */
  it("says which status a closed invoice kept, instead of claiming it reopened", () => {
    expect(
      refundedNotice(row, { feeReopened: false, invoiceStatus: "PAID" })
    ).toBe("PAY-12-2026-000418 marked refunded. The invoice stays paid.")
    expect(
      refundedNotice(row, { feeReopened: false, invoiceStatus: "CANCELLED" })
    ).toBe("PAY-12-2026-000418 marked refunded. The invoice stays cancelled.")
    expect(
      refundedNotice(row, { feeReopened: false, invoiceStatus: "WAIVED" })
    ).toBe("PAY-12-2026-000418 marked refunded. The invoice stays waived.")
  })

  /* "The reopening case keeps its existing toast" — B222 §6, in as many words. */
  it("keeps the old line when the fee really did reopen", () => {
    expect(
      refundedNotice(row, { feeReopened: true, invoiceStatus: "PENDING" })
    ).toBe(refundedNotice(row))
  })

  /*
   * THE OPERAND IS feeReopened, NOT THE STATUS. A PENDING invoice that somehow
   * did not reopen must still not be told it did — reading the status instead
   * would make this branch guess at the server's own verdict.
   */
  it("trusts feeReopened over the status it reports", () => {
    expect(
      refundedNotice(row, { feeReopened: false, invoiceStatus: "PENDING" })
    ).toContain("The invoice stays pending.")
  })

  /*
   * NO OUTCOME, NO VERDICT. The accommodation charge flow records a refund
   * through an endpoint that returns neither operand, so omitting it must
   * leave the sentence exactly as it was rather than defaulting to either
   * branch's claim.
   */
  it("is unchanged for a caller that has no answer to read", () => {
    expect(refundedNotice(row)).not.toContain("The invoice stays")
  })

  it("is the same line whatever the row's fee is called", () => {
    // README:1454 rules the line names no fee, so the fee type going is not a
    // sentence to repair: the toast never read it.
    const orphan = toHeldRow(heldWire({ fee: { name: null } }), NOW)

    expect(orphan.fee).toBe("—")
    expect(refundedNotice(orphan)).toBe(refundedNotice(row))
  })
})

describe("the refund action is a record, not a transfer", () => {
  // Resolved from this file, not from process.cwd(): a scan that only holds
  // when vitest happens to be invoked from the repo root is a scan that
  // quietly reads nothing when it is not.
  const read = (file: string) =>
    readFileSync(path.join(import.meta.dirname, file), "utf8")

  const SOURCES = [
    "billing.ts",
    "../components/Billing.tsx",
    "../../../services/heldPaymentsApi.ts",
  ]

  it("hangs the ruled helper on the action", () => {
    expect(HELD_REFUND_HELPER).toBe(
      "Refunds happen at your bank or gateway — this records it and notifies the payer."
    )
  })

  it("draws the helper wherever the action is drawn", () => {
    const withRows = renderToStaticMarkup(
      createElement(Billing, {
        stats: [],
        invoices: [],
        held: [toHeldRow(heldWire(), NOW)],
      })
    )

    expect(withRows).toContain("Mark refunded")
    expect(withRows).toContain(HELD_REFUND_HELPER)
  })

  it("draws it in the card's own caption treatment, not a new one", () => {
    // Nothing draws this line, so the only thing keeping it inside "no
    // invented spacing" is that it reuses a treatment the card already
    // ships whole. Pinned against the empty line's, which is that treatment.
    const empty = renderToStaticMarkup(
      createElement(Billing, { stats: [], invoices: [], held: [] })
    )
    const withRows = renderToStaticMarkup(
      createElement(Billing, {
        stats: [],
        invoices: [],
        held: [toHeldRow(heldWire(), NOW)],
      })
    )

    const caption = /<div style="([^"]*)">Nothing held/.exec(empty)?.[1]

    expect(caption).toBeDefined()
    expect(withRows).toContain(`<div style="${caption}">${HELD_REFUND_HELPER}`)
  })

  it("withholds it from a queue with no action in it", () => {
    // A helper explains a control. An empty queue has none, and a sentence
    // about refunds under "Nothing held" would be explaining nothing.
    const empty = renderToStaticMarkup(
      createElement(Billing, { stats: [], invoices: [], held: [] })
    )

    expect(empty).not.toContain(HELD_REFUND_HELPER)
  })

  it("promises no refund QHub makes and no second fee (README:1450-1454)", () => {
    // The struck copy, in code and in comment alike: bundle 67 ruling 2 is
    // "the fee is open again", never "a fresh fee is issued", and the
    // endpoint only ever opened the invoice that was already there. The
    // three files are the ones the brief names; a later mention of either
    // phrase on this surface would itself be the divergence.
    for (const file of SOURCES) {
      const source = read(file)

      expect(source).not.toContain("re-invoice")
      expect(source).not.toContain("fresh fee")
    }
  })
})

describe("a hold whose amount nobody can read (README:1461-1463)", () => {
  const unreadable = (over: Partial<WireHeldPayment> = {}) =>
    toHeldRow(heldWire({ receivedMinor: null, ...over }), NOW)

  it("is the ruling's own words", () => {
    // README:1461-1463, character for character — the em dash included.
    expect(HELD_UNREADABLE).toBe("amount unreadable")
    // The label is a template since B84 and the provider is the payment's own
    // stamp, so the canvas's Credo row still reads the drawn words exactly.
    expect(unreadable().gatewayLabel).toBe("Open in Credo")
  })

  it("replaces the two-figure cell with the ruled sentence", () => {
    expect(unreadable().amounts).toBe(
      "amount unreadable — gateway ref CRD-7719-0042"
    )
  })

  it("leaves a readable row's two figures exactly where they were", () => {
    // The ruling replaces the cell in the unreadable case and nowhere else.
    expect(toHeldRow(heldWire(), NOW).amounts).toBe(
      "₦45,000 expected · ₦44,500 received"
    )
  })

  it("never guesses a figure", () => {
    const row = unreadable()

    expect(row.amounts).not.toContain("₦")
    expect(row.amounts).not.toContain("expected")
    expect(row.amounts).not.toContain("received")
  })

  it("drops the ref clause rather than naming OUR reference", () => {
    // PAY-12-2026-000418 is the string the payer is given and the key QHub's
    // own ledger is under. It is not a gateway ref, and a support query taken
    // to Credo with it finds nothing.
    const row = unreadable({ gatewayReference: null })

    expect(row.amounts).toBe("amount unreadable")
    expect(row.amounts).not.toContain(row.ref)
    expect(row.amounts).not.toContain("PAY-")
  })

  it("treats a blank gateway reference as none at all", () => {
    expect(unreadable({ gatewayReference: "   " }).amounts).toBe(
      "amount unreadable"
    )
  })

  it("keeps the shortfall a dash, because there is nothing to subtract", () => {
    expect(unreadable().shortfall).toBe("—")
  })

  it("still withholds Accept as paid", () => {
    expect(unreadable().canAccept).toBe(false)
  })

  it("names no dash in the record's confirm either", () => {
    // Ruling 5 gives this row the record, and the ruled body
    // (README:1450-1454) interpolates the received amount — which is the
    // literal "—" here, so the sentence shipped as "records that — went
    // back". The cell beside it no longer names a figure at all, so this is
    // the last place that could tell the operator what they are recording.
    const copy = refundConfirm(unreadable())

    expect(copy.body).toBe(
      "Refunds happen at your bank or gateway — this records that the payment went back, notifies the payer with the reason, and the fee is open again. Only mark it after the bursary has refunded."
    )
    expect(copy.body).not.toContain("that — went back")
    expect(copy.title).toBe("Mark PAY-12-2026-000418 refunded?")
    expect(copy.label).toBe("Mark refunded")
  })

  it("leaves a readable row's confirm naming its own figure", () => {
    // The substitution is this row's alone: every readable row keeps the
    // ruled sentence character for character.
    expect(refundConfirm(toHeldRow(heldWire(), NOW)).body).toContain(
      "records that ₦44,500 went back"
    )
  })
})

describe("Open in {provider} (Design B84)", () => {
  const CREDO = "https://app.credo.test/transactions?search={ref}"

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it("names the provider the payment was taken through", () => {
    // Design's ruling: the label is a template over the PAYMENT's own stamp,
    // so the two providers in the one queue read differently. The words come
    // from Design's own NAME map (qhub_handoff/b75/gateway.js:20-22).
    expect(heldGatewayLabel("credo")).toBe("Open in Credo")
    expect(heldGatewayLabel("globalpay")).toBe("Open in Global Pay")
  })

  it("falls through to the slug for a provider Design has not named", () => {
    // Design's NAME falls through to the key, and the registry's vocabulary is
    // wider than this build's adapters. A slug is truthful; a guessed
    // capitalisation is not.
    expect(heldGatewayLabel("paystack")).toBe("Open in paystack")
  })

  it("names nothing for a payment no gateway took", () => {
    // No stamp, no provider to name, and no sentence this card is authorised
    // to invent — so the control is withheld whole.
    expect(heldGatewayLabel(null)).toBeNull()
    expect(heldGatewayLabel("   ")).toBeNull()
  })

  it("survives an API that has not shipped the field yet", () => {
    // The portal and the API deploy separately, so a row may arrive with the
    // field simply absent. Both readers must treat that exactly as they treat
    // null — the control withheld, never a link to the wrong dashboard. Cast
    // because the wire type says required, which is what it will be.
    const absent = undefined as unknown as string | null

    expect(heldGatewayLabel(absent)).toBeNull()
    expect(gatewayDashboardUrl(absent, "CRD-7719-0042")).toBeNull()
  })

  it("sends the configured dashboard the gateway's own reference", () => {
    vi.stubEnv("NEXT_PUBLIC_CREDO_DASHBOARD_URL", CREDO)

    expect(gatewayDashboardUrl("credo", "CRD-7719-0042")).toBe(
      "https://app.credo.test/transactions?search=CRD-7719-0042"
    )
  })

  it("escapes a reference that would otherwise break the address", () => {
    vi.stubEnv("NEXT_PUBLIC_CREDO_DASHBOARD_URL", CREDO)

    expect(gatewayDashboardUrl("credo", "CRD 77/19&x")).toBe(
      "https://app.credo.test/transactions?search=CRD%2077%2F19%26x"
    )
  })

  it("never sends one provider's reference to another's dashboard", () => {
    // THE DISCRIMINATING CASE, and the one B84 adds: Credo's dashboard address
    // is configured and Global Pay's does not exist. A reference means nothing
    // outside the system that issued it, so handing a Global Pay reference to
    // Credo's dashboard is "payment not found" at best and somebody else's
    // transaction at worst. Remove the provider from the resolution and this
    // returns Credo's address for a Global Pay payment.
    vi.stubEnv("NEXT_PUBLIC_CREDO_DASHBOARD_URL", CREDO)

    expect(gatewayDashboardUrl("globalpay", "552305106709XXXX")).toBeNull()
    expect(gatewayDashboardUrl("paystack", "CRD-7719-0042")).toBeNull()
    expect(gatewayDashboardUrl(null, "CRD-7719-0042")).toBeNull()
  })

  it("is withheld, not guessed, when no dashboard address is configured", () => {
    // An address we invented would 404 or open somebody else's transaction.
    vi.stubEnv("NEXT_PUBLIC_CREDO_DASHBOARD_URL", undefined)

    expect(gatewayDashboardUrl("credo", "CRD-7719-0042")).toBeNull()
  })

  it("is withheld when the configured address names no {ref}", () => {
    vi.stubEnv(
      "NEXT_PUBLIC_CREDO_DASHBOARD_URL",
      "https://app.credo.test/transactions"
    )

    expect(gatewayDashboardUrl("credo", "CRD-7719-0042")).toBeNull()
  })

  it("has nothing to open when the gateway named no reference", () => {
    vi.stubEnv("NEXT_PUBLIC_CREDO_DASHBOARD_URL", CREDO)

    expect(gatewayDashboardUrl("credo", null)).toBeNull()
    expect(gatewayDashboardUrl("credo", "   ")).toBeNull()
  })

  it("is carried by the unreadable row alone, label and link together", () => {
    vi.stubEnv("NEXT_PUBLIC_CREDO_DASHBOARD_URL", CREDO)

    const row = toHeldRow(heldWire({ receivedMinor: null }), NOW)

    expect(row.gatewayUrl).toBe(
      "https://app.credo.test/transactions?search=CRD-7719-0042"
    )
    expect(row.gatewayLabel).toBe("Open in Credo")

    const readable = toHeldRow(heldWire(), NOW)

    expect(readable.gatewayUrl).toBeNull()
    expect(readable.gatewayLabel).toBeNull()
  })

  it("draws a Global Pay row its own name and no link", () => {
    // The row that proves the template is read rather than assumed: same
    // queue, same unreadable amount, a different provider — so a different
    // word, and no destination, because no Global Pay dashboard address
    // exists to send it to.
    vi.stubEnv("NEXT_PUBLIC_CREDO_DASHBOARD_URL", CREDO)

    const row = toHeldRow(
      heldWire({
        receivedMinor: null,
        gatewayProvider: "globalpay",
        gatewayReference: "552305106709XXXX",
      }),
      NOW
    )

    expect(row.gatewayLabel).toBe("Open in Global Pay")
    expect(row.gatewayUrl).toBeNull()
  })
})

describe("the unreadable row's controls", () => {
  const CREDO = "https://app.credo.test/transactions?search={ref}"

  const render = (held: HeldRow[]) =>
    renderToStaticMarkup(
      createElement(Billing, { stats: [], invoices: [], held })
    )

  const count = (html: string, pattern: RegExp) =>
    (html.match(pattern) ?? []).length

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it("are the record and Open in {provider}, and nothing else", () => {
    vi.stubEnv("NEXT_PUBLIC_CREDO_DASHBOARD_URL", CREDO)

    const empty = render([])
    const row = render([toHeldRow(heldWire({ receivedMinor: null }), NOW)])

    expect(row).toContain("amount unreadable — gateway ref CRD-7719-0042")
    expect(row).toContain("Mark refunded")
    expect(row).toContain("Open in Credo")
    expect(row).not.toContain("Accept as paid")

    // Exactly two: one button and one link more than the card draws with no
    // row in it at all.
    expect(count(row, /<button/g) - count(empty, /<button/g)).toBe(1)
    expect(count(row, /<a[ >]/g) - count(empty, /<a[ >]/g)).toBe(1)
  })

  it("opens the gateway's own record, away from the portal", () => {
    vi.stubEnv("NEXT_PUBLIC_CREDO_DASHBOARD_URL", CREDO)

    const row = render([toHeldRow(heldWire({ receivedMinor: null }), NOW)])

    expect(row).toContain(
      'href="https://app.credo.test/transactions?search=CRD-7719-0042"'
    )
    expect(row).toContain('target="_blank"')
    expect(row).toContain('rel="noreferrer"')
  })

  it("draws no link at all when no dashboard address is configured", () => {
    vi.stubEnv("NEXT_PUBLIC_CREDO_DASHBOARD_URL", undefined)

    const row = render([toHeldRow(heldWire({ receivedMinor: null }), NOW)])

    expect(row).toContain("amount unreadable — gateway ref CRD-7719-0042")
    expect(row).toContain("Mark refunded")
    expect(row).not.toContain("Open in Credo")
  })

  it("leaves a readable row both of the actions it is drawn with", () => {
    vi.stubEnv("NEXT_PUBLIC_CREDO_DASHBOARD_URL", CREDO)

    const row = render([toHeldRow(heldWire(), NOW)])

    expect(row).toContain("Accept as paid")
    expect(row).toContain("Mark refunded")
    expect(row).not.toContain("Open in Credo")
  })
})

describe("ruling 3's overpayment row (README:1455-1457)", () => {
  const overpaid = (over: Partial<WireHeldPayment> = {}) =>
    toHeldRow(
      heldWire({
        mismatch: ["amount", "overpayment"],
        receivedMinor: 5_000_000,
        ...over,
      }),
      NOW
    )

  const render = (held: HeldRow[]) =>
    renderToStaticMarkup(
      createElement(Billing, { stats: [], invoices: [], held })
    )

  it("is drawn with both actions, the accept included", () => {
    // D-36(6) gave this row "Mark refunded" alone. The ruling gives it an
    // accept body, so it gets the accept.
    const row = render([overpaid()])

    expect(row).toContain("Accept as paid")
    expect(row).toContain("Mark refunded")
  })

  it("keeps the drawn button words, which do not name a write-off", () => {
    // The row's button is "Accept as paid" on both kinds of hold
    // (README:1444-1445); only the confirm behind it differs. The drawn
    // "Accept — write off {shortfall}" is the CONFIRM's label, and it never
    // reaches an overpayment row.
    const row = render([overpaid()])

    expect(row).not.toContain("write off")
  })

  it("still draws its amounts cell as the card draws every other row's", () => {
    // More received than expected is not an unreadable amount: ruling 5's
    // cell is for a row with no figure at all.
    expect(overpaid().amounts).toBe("₦45,000 expected · ₦50,000 received")
    expect(overpaid().gatewayUrl).toBeNull()
  })

  it("withholds the accept again once the gateway refunds it", () => {
    // Ruling 11 leaves a record-only row no actions, and the shape is no
    // longer the exact pair either.
    const row = render([
      overpaid({ mismatch: ["amount", "overpayment", "gateway_refund"] }),
    ])

    expect(row).not.toContain("Accept as paid")
    expect(row).not.toContain("Mark refunded")
  })
})

describe("a refund the gateway made itself (README:1481-1483)", () => {
  const CREDO = "https://app.credo.test/transactions?search={ref}"

  const gatewayRefund = (over: Partial<WireHeldPayment> = {}) =>
    toHeldRow(heldWire({ mismatch: ["gateway_refund"], ...over }), NOW)

  const render = (held: HeldRow[]) =>
    renderToStaticMarkup(
      createElement(Billing, { stats: [], invoices: [], held })
    )

  const count = (html: string, pattern: RegExp) =>
    (html.match(pattern) ?? []).length

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it("is a record, not a decision", () => {
    expect(gatewayRefund().recordOnly).toBe(true)
  })

  it("is a record however else the hold was also reasoned", () => {
    // The wire carries a list: a payment can be refunded AND have arrived in
    // the wrong amount. One "gateway_refund" in it is enough — Credo reports
    // the payment refunded, or queued for refund, either way, so the decision
    // is no longer this card's.
    expect(
      gatewayRefund({ mismatch: ["amount", "gateway_refund"] }).recordOnly
    ).toBe(true)
  })

  it("leaves every other hold a decision", () => {
    expect(toHeldRow(heldWire(), NOW).recordOnly).toBe(false)
    expect(
      toHeldRow(heldWire({ mismatch: ["currency"] }), NOW).recordOnly
    ).toBe(false)
    expect(
      toHeldRow(heldWire({ mismatch: ["businessRef"] }), NOW).recordOnly
    ).toBe(false)
    expect(toHeldRow(heldWire({ mismatch: [] }), NOW).recordOnly).toBe(false)
  })

  it("never offers the accept either, whatever else is on the hold", () => {
    // Belt and braces on the ruling: `canAccept` cannot be true beside
    // "gateway_refund" — the list is either longer than one or names
    // something other than "amount" — but the row must not depend on that
    // arithmetic holding, so assert it.
    expect(gatewayRefund().canAccept).toBe(false)
    expect(
      gatewayRefund({ mismatch: ["amount", "gateway_refund"] }).canAccept
    ).toBe(false)
  })

  it("draws the muted REFUNDED-BY-GATEWAY pill", () => {
    const row = render([gatewayRefund()])

    expect(row).toContain("REFUNDED-BY-GATEWAY")

    // The ledger below's own muted status chip, not a second geometry for
    // this one row: --txt4 on --panel, mono, the same 999px radius.
    const pill = /<span[^>]*>REFUNDED-BY-GATEWAY<\/span>/.exec(row)?.[0] ?? ""

    expect(pill).toContain("portal-mono")
    expect(pill).toContain("color:var(--txt4)")
    expect(pill).toContain("background:var(--panel)")
    expect(pill).toContain("border-radius:999px")
    // Muted, per the ruling — not the warn tone D-34 gave it.
    expect(pill).not.toContain("var(--warn)")
  })

  it("offers no action at all", () => {
    const empty = render([])
    const row = render([gatewayRefund()])

    expect(row).not.toContain("Accept as paid")
    expect(row).not.toContain("Mark refunded")

    // Not one control more than the card draws with no row in it at all.
    expect(count(row, /<button/g) - count(empty, /<button/g)).toBe(0)
  })

  it("keeps Open in {provider} when the gateway reported no amount", () => {
    // Ruling 5 (README:1461-1463) and ruling 11 overlap on one row: a refund
    // the gateway made itself whose received amount it never reported. The
    // link is a read, not a decision, and this is the one row where the
    // gateway's record is the only place the figure still exists — so both
    // buttons go and the link stays. Pinned because it is the one call this
    // slice took on its own.
    vi.stubEnv("NEXT_PUBLIC_CREDO_DASHBOARD_URL", CREDO)

    const empty = render([])
    const row = render([gatewayRefund({ receivedMinor: null })])

    expect(row).toContain(HELD_GATEWAY_REFUND_PILL)
    expect(row).toContain("Open in Credo")
    expect(row).not.toContain("Accept as paid")
    expect(row).not.toContain("Mark refunded")

    // No button over an empty queue, and exactly one link more.
    expect(count(row, /<button/g) - count(empty, /<button/g)).toBe(0)
    expect(count(row, /<a[ >]/g) - count(empty, /<a[ >]/g)).toBe(1)
  })

  it("drops the helper when every row in the queue is a record", () => {
    // The caption explains "Mark refunded". A queue with no such button in
    // it has nothing for the sentence to explain.
    const row = render([gatewayRefund()])

    expect(row).not.toContain(HELD_REFUND_HELPER)
  })

  it("keeps the helper while one row still carries the action", () => {
    const rows = render([gatewayRefund(), toHeldRow(heldWire(), NOW)])

    expect(rows).toContain(HELD_REFUND_HELPER)
  })

  it("leaves an amount mismatch both of its actions", () => {
    const row = render([toHeldRow(heldWire(), NOW)])

    expect(row).toContain("Accept as paid")
    expect(row).toContain("Mark refunded")
    expect(row).not.toContain("REFUNDED-BY-GATEWAY")
  })

  it("is the pill the ruling names, character for character", () => {
    // D-34's "REFUNDED" warn pill is overturned: neither that string nor
    // that tone survives ruling 11.
    expect(HELD_GATEWAY_REFUND_PILL).toBe("REFUNDED-BY-GATEWAY")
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

  it("never rounds the sum the record says went back", () => {
    // The bursary sent back what arrived, to the kobo. A record rounding it
    // to whole naira is a receipt for a different amount.
    expect(refundConfirm(row).body).toContain(
      "records that ₦44,999.75 went back"
    )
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

/* ------------------------------------------------------------------ *
 * Ruling 4: a hold for the reference (README:1458-1460)
 * ------------------------------------------------------------------ */

describe("ruling 4's reference row (README:1458-1460)", () => {
  const reference = (over: Partial<WireHeldPayment> = {}) =>
    toHeldRow(
      heldWire({
        mismatch: ["businessRef"],
        // A hold for the reference alone is a hold on money that IS the bill:
        // an amount that differed would be in the reason beside it, and
        // matchHeldPayment() refuses the pair it is not
        // (RECEIVED_AMOUNT_NOT_THE_BILL).
        receivedMinor: 4_500_000,
        ...over,
      }),
      NOW
    )

  const render = (held: HeldRow[]) =>
    renderToStaticMarkup(
      createElement(Billing, { stats: [], invoices: [], held })
    )

  const count = (html: string, pattern: RegExp) =>
    (html.match(pattern) ?? []).length

  it("labels the control in the ruling's own characters", () => {
    expect(HELD_MATCH_LABEL).toBe("Match to invoice…")
  })

  it("writes the ellipsis as ONE character, never three dots", () => {
    // The ruling writes "…". Three periods is a different string, and the
    // one thing the card's own scan of its copy would not catch by eye.
    expect(HELD_MATCH_LABEL).not.toContain("...")
    expect(HELD_MATCH_LABEL.endsWith("…")).toBe(true)
    expect([...HELD_MATCH_LABEL]).toHaveLength("Match to invoice".length + 1)
  })

  it("draws exactly two controls: the match and the record", () => {
    // "one action, "Match to invoice…" (picker), plus record-refund".
    const row = render([reference()])

    expect(row).toContain(HELD_MATCH_LABEL)
    expect(row).toContain("Mark refunded")
    expect(row).not.toContain("Accept as paid")

    expect(count(row, /<button/g) - count(render([]), /<button/g)).toBe(2)
  })

  it("leaves a currency hold the record alone — we hold no FX", () => {
    // The other half of the same ruling, and the half D-36(7) keeps word for
    // word: no accept AND no match, because there is no rate here to convert
    // one currency to another with.
    const row = render([reference({ mismatch: ["currency"] })])

    expect(row).toContain("Mark refunded")
    expect(row).not.toContain(HELD_MATCH_LABEL)
    expect(row).not.toContain("Accept as paid")

    expect(count(row, /<button/g) - count(render([]), /<button/g)).toBe(1)
  })

  it("leaves an amount hold both of the actions it already had", () => {
    const row = render([toHeldRow(heldWire(), NOW)])

    expect(row).toContain("Accept as paid")
    expect(row).toContain("Mark refunded")
    expect(row).not.toContain(HELD_MATCH_LABEL)

    expect(count(row, /<button/g) - count(render([]), /<button/g)).toBe(2)
  })

  it("is offered on the EXACT shape and on no superset of it", () => {
    // matchHeldPayment() tests `$mismatch !== ['businessRef']` and answers
    // 409 HOLD_NOT_ABOUT_THE_REFERENCE otherwise — for these three by name
    // (HeldPaymentsMatchTest::holdsThatAreNotReferenceHolds). A
    // `.includes("businessRef")` gate here would offer all three.
    expect(reference().canMatch).toBe(true)

    for (const mismatch of [
      ["amount", "businessRef"],
      ["businessRef", "currency"],
      ["businessRef", "overpayment"],
    ]) {
      const row = reference({ mismatch })

      expect(row.canMatch).toBe(false)
      expect(render([row])).not.toContain(HELD_MATCH_LABEL)
    }
  })

  it("is withheld once the gateway has refunded it", () => {
    // Ruling 11 leaves a record-only row no actions at all, this one
    // included — and the shape is no longer the exact one either.
    const row = render([
      reference({ mismatch: ["businessRef", "gateway_refund"] }),
    ])

    expect(row).not.toContain(HELD_MATCH_LABEL)
    expect(row).not.toContain("Mark refunded")
    expect(row).toContain(HELD_GATEWAY_REFUND_PILL)
  })

  it("asks its question the way this surface asks its other two", () => {
    expect(matchTitle(reference())).toBe(
      "Match PAY-12-2026-000418 to an invoice?"
    )
  })
})

describe("the fees ruling 4's picker offers", () => {
  const row = toHeldRow(
    heldWire({ mismatch: ["businessRef"], receivedMinor: 4_500_000 }),
    NOW
  )

  const invoiceWire = (over: Partial<WireInvoice> = {}): WireInvoice => ({
    id: 771,
    invoiceNumber: "INV-2026-000771",
    userId: 42,
    feeType: { name: "Acceptance fee" },
    amount: "45000.00",
    currency: "NGN",
    amountPaid: "0.00",
    amountWrittenOff: "0.00",
    status: "PENDING",
    session: { name: "2026/2027" },
    ...over,
  })

  const payer = (invoices: WireInvoice[]): PayerInvoices => ({
    payerUserId: 42,
    invoices,
  })

  it("offers a fee this payment settles in full, in the card's own words", () => {
    expect(matchCandidates(payer([invoiceWire()]), row)).toEqual([
      {
        invoiceId: 771,
        invoiceNumber: "INV-2026-000771",
        fee: "Acceptance fee · 2026/2027",
        expects: "₦45,000 expected",
      },
    ])
  })

  it("never offers a fee billed in another currency", () => {
    // INVOICE_CURRENCY_DIFFERS. "We hold no FX" is ruling 4's own sentence
    // and the endpoint's rule on this path too, so a fee whose remainder
    // happens to be the same NUMBER of minor units in another currency is
    // not the same money and is not offered.
    expect(
      matchCandidates(payer([invoiceWire({ currency: "USD" })]), row)
    ).toEqual([])
  })

  it("matches a fee's currency the way the endpoint compares it", () => {
    // strtoupper($to->currency) !== strtoupper($payment->currency): the case
    // a row is stored in is not a reason to withhold a fee the endpoint
    // would honour.
    expect(
      matchCandidates(payer([invoiceWire({ currency: "ngn" })]), row)
    ).toHaveLength(1)
  })

  it("offers a fee whose write-off leaves it expecting exactly this", () => {
    // The direction that LOSES money if it is wrong. matchHeldPayment()
    // measures amount − amount_written_off − amount_paid
    // (billedInCashMinor): a ₦50,000 fee with ₦5,000 written off expects
    // ₦45,000 in cash, which is exactly what arrived. A filter that ignored
    // the write-off would hide this row, leave the picker empty and send the
    // operator to refund a payment the endpoint would have matched.
    expect(
      matchCandidates(
        payer([
          invoiceWire({ amount: "50000.00", amountWrittenOff: "5000.00" }),
        ]),
        row
      )
    ).toEqual([
      {
        invoiceId: 771,
        invoiceNumber: "INV-2026-000771",
        fee: "Acceptance fee · 2026/2027",
        // The figure is what the fee expects IN CASH, not what it bills.
        expects: "₦45,000 expected",
      },
    ])
  })

  it("never offers a fee a write-off has already brought below this", () => {
    // The same subtraction the other way: ₦45,000 billed with ₦5,000 let off
    // expects ₦40,000, so this payment is ₦5,000 too much for it and the
    // endpoint refuses it (INVOICE_AMOUNT_DOES_NOT_MATCH).
    expect(
      matchCandidates(
        payer([invoiceWire({ amountWrittenOff: "5000.00" })]),
        row
      )
    ).toEqual([])
  })

  it("never offers another payer's fee", () => {
    // INVOICE_NOT_THE_PAYERS. The route was asked for one payer's fees and
    // the row is checked against the owner anyway: matching this money to a
    // stranger's fee would pay theirs and leave this payer owing their own.
    expect(matchCandidates(payer([invoiceWire({ userId: 43 })]), row)).toEqual(
      []
    )
  })

  it("never offers a fee that bills nothing more", () => {
    // INVOICE_SETTLED: there is nothing on it for this money to settle.
    for (const status of ["PAID", "CANCELLED", "WAIVED"]) {
      expect(matchCandidates(payer([invoiceWire({ status })]), row)).toEqual([])
    }
  })

  it("offers a part-paid fee whose remainder this payment is exactly", () => {
    expect(
      matchCandidates(
        payer([
          invoiceWire({
            status: "PARTIALLY_PAID",
            amount: "60000.00",
            amountPaid: "15000.00",
          }),
        ]),
        row
      )
    ).toHaveLength(1)
  })

  it("never offers a fee expecting more or less, to the kobo", () => {
    // INVOICE_AMOUNT_DOES_NOT_MATCH. More would be held all over again the
    // moment it landed; less would leave the fee part-paid, which is a
    // decision about installments ruling 4 does not give this action.
    expect(
      matchCandidates(payer([invoiceWire({ amount: "45000.01" })]), row)
    ).toEqual([])
    expect(
      matchCandidates(payer([invoiceWire({ amount: "44999.99" })]), row)
    ).toEqual([])
    expect(
      matchCandidates(payer([invoiceWire({ amountPaid: "0.01" })]), row)
    ).toEqual([])
  })

  it("keeps the fee the payment is already on", () => {
    // matchHeldPayment() DECIDES that one rather than refusing it — it is
    // the right answer to a reference of ours carrying another
    // institution's key — so hiding it would withhold a valid decision.
    // Two fees of this payer's both settled in full by this payment are
    // both offered, whichever one the payment came off.
    const both = matchCandidates(
      payer([
        invoiceWire(),
        invoiceWire({ id: 772, invoiceNumber: "INV-2026-000772" }),
      ]),
      row
    )

    expect(both.map((c) => c.invoiceId)).toEqual([771, 772])

    // And the two are told apart. The fee name, the session and the figure
    // are the same on both by construction — one payer can hold two fees of
    // a type in a session, and the filter offers only fees expecting exactly
    // this payment — so the reference is the whole of what distinguishes the
    // fee the payment is already on from the one it should move to.
    expect(both.map((c) => c.invoiceNumber)).toEqual([
      "INV-2026-000771",
      "INV-2026-000772",
    ])
  })

  it("offers nothing at all for an amount nobody can read", () => {
    // There is no figure to measure a fee against. The control is already
    // withheld from that row — an unreadable amount is an "amount" mismatch
    // beside the reference — and the filter refuses it a second time.
    expect(
      matchCandidates(
        payer([invoiceWire()]),
        toHeldRow(
          heldWire({ mismatch: ["businessRef"], receivedMinor: null }),
          NOW
        )
      )
    ).toEqual([])
  })

  it("says so plainly when the payer has no fee this payment settles", () => {
    expect(HELD_MATCH_EMPTY).toBe(
      "No open fee of this payer's expects exactly this payment — mark it refunded instead."
    )
  })
})

describe("the picker ruling 4 draws", () => {
  // Seeded rather than fetched: the dialog's own read is three requests deep
  // and what is under test here is what it DRAWS once they have answered.
  const drawn = (data: PayerInvoices | undefined, row: HeldRow) => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })

    if (data !== undefined) {
      client.setQueryData(heldPaymentsKeys.payerInvoices(row.paymentId), data)
    }

    return renderToStaticMarkup(
      createElement(
        QueryClientProvider,
        { client },
        createElement(MatchPicker, { row, onClose: () => {} })
      )
    )
  }

  const row = toHeldRow(
    heldWire({ mismatch: ["businessRef"], receivedMinor: 4_500_000 }),
    NOW
  )

  const fee = (over: Partial<WireInvoice> = {}): WireInvoice => ({
    id: 771,
    invoiceNumber: "INV-2026-000771",
    userId: 42,
    feeType: { name: "Acceptance fee" },
    amount: "45000.00",
    currency: "NGN",
    amountPaid: "0.00",
    amountWrittenOff: "0.00",
    status: "PENDING",
    session: { name: "2026/2027" },
    ...over,
  })

  const fees: PayerInvoices = { payerUserId: 42, invoices: [fee()] }

  it("asks which fee, naming the payment it is asking about", () => {
    const html = drawn(fees, row)

    expect(html).toContain("Match PAY-12-2026-000418 to an invoice?")
    expect(html).toContain("Cancel")
  })

  it("draws each fee as the card draws its own rows", () => {
    // Nothing draws this dialog, so every value in it is taken from
    // something already drawn on this surface — here the held row's fee cell
    // and its mono figure.
    const html = drawn(fees, row)

    expect(html).toContain("Acceptance fee · 2026/2027")
    expect(html).toContain("₦45,000 expected")
    expect(html).toContain("portal-mono")
    expect(html).toContain("INV-2026-000771")
  })

  it("draws two fees of a kind as two rows that can be told apart", () => {
    // The collision this picker is one click away from: one payer, two
    // acceptance fees in one session, both expecting exactly this payment —
    // one of them frequently the fee the payment is ALREADY on, which the
    // filter deliberately keeps. The endpoint honours whichever is clicked,
    // so two rows drawing the same markup would be a money-moving choice
    // offered as two indistinguishable buttons.
    const html = drawn(
      {
        payerUserId: 42,
        invoices: [fee(), fee({ id: 772, invoiceNumber: "INV-2026-000772" })],
      },
      row
    )

    expect(html).toContain("INV-2026-000771")
    expect(html).toContain("INV-2026-000772")

    // And the rows are not otherwise distinguishable: the fee line and the
    // figure are drawn twice, once each, so the reference is carrying the
    // whole of the difference.
    expect(html.split("Acceptance fee · 2026/2027")).toHaveLength(3)
    expect(html.split("₦45,000 expected")).toHaveLength(3)
  })

  it("offers no fee it cannot offer, and says so", () => {
    const html = drawn({ payerUserId: 42, invoices: [] }, row)

    // React escapes the apostrophe in the markup; the sentence is otherwise
    // the constant, character for character.
    expect(html).toContain(HELD_MATCH_EMPTY.replaceAll("'", "&#x27;"))
    expect(html).not.toContain("expected")
  })

  it("says nothing about the payer's fees until they are read", () => {
    // An unread list is not an empty one, which is the same three-answer
    // rule the card behind it draws under.
    const html = drawn(undefined, row)

    expect(html).toContain("Loading…")
    expect(html).not.toContain(HELD_MATCH_EMPTY.replaceAll("'", "&#x27;"))
  })

  it("cannot be dismissed while the match is in flight", () => {
    // The refusal is this dialog's own state and this dialog is the only
    // channel for it — there is no bell behind it (portal/page.tsx belongs
    // to five other slices of this wave). A dismissal taken between the
    // click and the answer would drop the endpoint's words on the one
    // decision that moves money BETWEEN fees, leaving the operator unable to
    // tell whether it moved. All three of the shell's ways out run through
    // this one handler: Escape, the scrim (Modal's `onClose`) and Cancel.
    const closed = vi.fn()

    pickerDismiss(true, closed)()

    expect(closed).not.toHaveBeenCalled()
  })

  it("hands the way out straight back once the match settles", () => {
    // Either way it settles: a refusal puts its sentence in the dialog and
    // Cancel is live again, so the gate is never a trap.
    const closed = vi.fn()

    pickerDismiss(false, closed)()

    expect(closed).toHaveBeenCalledTimes(1)
  })
})

describe("the picker's request and its refusals", () => {
  beforeEach(() => {
    get.mockReset()
    post.mockReset()
  })

  it("sends the chosen fee's id and nothing else", async () => {
    post.mockResolvedValue({ paymentId: 91, toInvoiceId: 771 })

    await heldPaymentsApi.match(91, 771)

    expect(post).toHaveBeenCalledWith(
      "/fees/payments/91/match",
      { invoiceId: 771 },
      { access_token: true }
    )
  })

  it("finds the payer through the payment, because the queue names no key", async () => {
    // heldPaymentShape answers the payer's NAME and the number they are
    // known by, and no id of any kind; /fees/invoices filters by userId or
    // studentId and by nothing a name could be matched against. Three
    // reads, in this order, is what the shipped routes allow.
    get.mockResolvedValueOnce({ data: { invoiceId: 700 } })
    get.mockResolvedValueOnce({ data: { userId: 42 } })
    get.mockResolvedValueOnce({ data: [] })

    await expect(heldPaymentsApi.payerInvoices(91)).resolves.toEqual({
      payerUserId: 42,
      invoices: [],
    })

    expect(get.mock.calls.map((c: unknown[]) => c[0])).toEqual([
      "/fees/payments/91",
      "/fees/invoices/700",
      "/fees/invoices",
    ])
    expect(get.mock.calls[2][1]).toEqual({
      access_token: true,
      params: { userId: 42, limit: 100 },
    })
  })

  it("is not invalidated by a decision on another row", () => {
    // The picker's read is three requests deep and is open on ONE row. Under
    // the queue's own key, every accept and every refund on the card behind
    // it would refetch all three.
    expect(heldPaymentsKeys.payerInvoices(91)[0]).toBe("fees")
    expect(heldPaymentsKeys.payerInvoices(91)).not.toEqual(
      expect.arrayContaining(["held"])
    )
  })

  it("says the server's own words when the match is refused", async () => {
    // 409 PAYMENT_NOT_HELD — somebody decided this row first. The endpoint's
    // sentence says what happened and what to do, and the generic fallback
    // says neither.
    const conflict = {
      status: 409,
      message: "Conflict",
      data: {
        message:
          "This payment is not held for a decision any more — somebody has already decided it, or a later answer settled it. Open Held payments again to see where it stands.",
        error: { code: "PAYMENT_NOT_HELD" },
      },
    }

    post.mockRejectedValue(conflict)

    await expect(heldPaymentsApi.match(91, 771)).rejects.toBe(conflict)

    expect(matchRefusal(conflict)).toBe(conflict.data.message)
    expect(matchRefusal(conflict)).not.toBe(HELD_MATCH_REFUSED)
  })

  it("leaves the refused row exactly where it was", () => {
    // Nothing local removes a row: the card's rows are the server's list and
    // only the server's (toHeldCard). A refusal keeps the dialog open and
    // says why; the row is still in the queue behind it, still decidable.
    const wire = heldWire({ mismatch: ["businessRef"] })
    const card = toHeldCard(
      { isPending: false, isError: false, error: null, data: [wire] },
      NOW
    )

    expect(card.rows).toHaveLength(1)
    expect(card.rows?.[0].canMatch).toBe(true)
  })

  it("falls back only where the server gave no words of its own", () => {
    // A refusal that reached the server and said nothing — apiClient puts the
    // status text on `.message`, and "Conflict" is not an answer to show
    // anybody (api-error.ts). One that never reached it speaks for itself.
    expect(
      matchRefusal({ status: 500, message: "Server error (500)", data: {} })
    ).toBe(HELD_MATCH_REFUSED)
    expect(matchRefusal(new Error("Network Error"))).toBe("Network Error")
    expect(HELD_MATCH_REFUSED).toBe("That payment could not be matched.")
    expect(HELD_MATCH_UNREADABLE).toBe("That payer's fees could not be read.")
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
