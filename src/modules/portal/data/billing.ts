import type {
  WireInstitutionBilling,
  WireInstitutionInvoice,
} from "@/services/institutionBillingApi"

/**
 * The billing ledger, wire shape to the shape the canvas draws.
 *
 * Amounts arrive in minor units and are formatted here. The canvas writes
 * tiles compactly — "₦184.2M" — and rows in full — "₦184,206,000" — so both
 * forms exist and neither is used in the other's place.
 */

const SYMBOL: Record<string, string> = { NGN: "₦", USD: "$", GBP: "£" }

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
]

export type BillingStat = { label: string; value: string; delta: string }

export type BillingInvoice = {
  ref: string
  desc: string
  amount: string
  issued: string
  due: string
  status: "UNPAID" | "PAID" | "VOID"
}

function symbolFor(currency: string | null): string {
  return currency === null ? "" : (SYMBOL[currency] ?? `${currency} `)
}

/** "₦184,206,000" — every naira, as the ledger rows show it. */
export function formatFull(minor: number, currency: string | null): string {
  return `${symbolFor(currency)}${Math.round(minor / 100).toLocaleString()}`
}

/**
 * "₦184.2M" for the tiles, and the full figure below a million.
 *
 * The canvas shows only the millions form and a bare "₦0"; it never
 * abbreviates thousands, so neither does this — inventing a "K" form would be
 * a unit the design has not used.
 */
export function formatCompact(minor: number, currency: string | null): string {
  const major = Math.round(minor / 100)

  if (major >= 1_000_000) {
    return `${symbolFor(currency)}${(major / 1_000_000).toFixed(1)}M`
  }

  return formatFull(minor, currency)
}

/** "Aug 20", and "Oct 2, 2025" once the year is not this one. */
export function formatDate(iso: string | null, now = new Date()): string {
  if (iso === null) return "—"

  const at = new Date(`${iso}T00:00:00`)
  const stem = `${MONTHS[at.getMonth()]} ${at.getDate()}`

  return at.getFullYear() === now.getFullYear()
    ? stem
    : `${stem}, ${at.getFullYear()}`
}

/** "1 invoice" · "11 invoices" · "—" for none, as the canvas writes zero. */
function invoiceCount(n: number): string {
  if (n === 0) return "—"

  return n === 1 ? "1 invoice" : `${n} invoices`
}

export function toStats(b: WireInstitutionBilling): BillingStat[] {
  const { summary, rate } = b
  const ccy = summary.currency

  return [
    {
      label: "Outstanding",
      value: formatCompact(summary.outstandingMinor, ccy),
      delta: invoiceCount(summary.outstandingCount),
    },
    {
      // Zero overdue is worth its own tile: the absence is the reassurance.
      label: "Overdue",
      value: formatCompact(summary.overdueMinor, ccy),
      delta: invoiceCount(summary.overdueCount),
    },
    {
      label: "Paid this session",
      value: formatCompact(summary.paidMinor, ccy),
      delta: invoiceCount(summary.paidCount),
    },
    {
      label: "Negotiated rate",
      // Null when neither the subscription nor its plan sets one. A rate of
      // zero would read as free, which is a different claim from unknown.
      value:
        rate === null ? "—" : formatFull(rate.perStudentMinor, rate.currency),
      delta: rate === null ? "no rate set" : "per student · session",
    },
  ]
}

/**
 * The due column carries two different facts.
 *
 * An unpaid invoice shows when it falls due; a paid one shows when it was
 * settled, prefixed "Paid" — the canvas writes "Sep 19" against "Paid Oct 28"
 * in the same column, so the word is what tells them apart.
 */
function dueLabel(i: WireInstitutionInvoice, now?: Date): string {
  if (i.status === "PAID") {
    return i.paidAt === null
      ? "Paid"
      : `Paid ${formatDate(i.paidAt.slice(0, 10), now)}`
  }

  return formatDate(i.dueOn, now)
}

export function toInvoice(
  i: WireInstitutionInvoice,
  now?: Date
): BillingInvoice {
  return {
    ref: i.number,
    // An invoice with no description still has a number to quote at Support.
    desc: i.description ?? "—",
    amount: formatFull(i.totalMinor, i.currency),
    issued: formatDate(i.issuedOn, now),
    // A cancelled invoice has no due date to state — nothing is owed on it,
    // so a date would read as a deadline.
    due: i.status === "VOID" ? "—" : dueLabel(i, now),
    // The canvas draws UNPAID; the backend calls it ISSUED.
    status:
      i.status === "VOID" ? "VOID" : i.status === "ISSUED" ? "UNPAID" : "PAID",
  }
}
