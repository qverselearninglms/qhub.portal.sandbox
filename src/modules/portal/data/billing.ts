import {
  fmtDay,
  fmtDayYear,
  todayWat,
  watDay,
} from "@/modules/portal/data/calendar"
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

/**
 * "20 Aug", and "2 Oct 2025" once the year is not Lagos's current one.
 *
 * Day first everywhere, with the year last and no comma (README bundles 60
 * and 63). The day is a calendar date, not an instant, so it is formatted from
 * its own parts and no zone moves it.
 */
export function formatDate(iso: string | null, now = new Date()): string {
  if (iso === null) return "—"

  const stem = fmtDay(iso)

  if (stem === "") return "—"

  return iso.slice(0, 4) === todayWat(now).slice(0, 4) ? stem : fmtDayYear(iso)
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
 * settled, prefixed "Paid" — the canvas writes "19 Sep" against "Paid 28 Oct"
 * in the same column (IP39:3128-3129), so the word is what tells them apart.
 */
function dueLabel(i: WireInstitutionInvoice, now?: Date): string {
  if (i.status === "PAID") {
    // Settled at an instant, named by the Lagos day it fell on.
    return i.paidAt === null
      ? "Paid"
      : `Paid ${formatDate(watDay(i.paidAt), now)}`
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
