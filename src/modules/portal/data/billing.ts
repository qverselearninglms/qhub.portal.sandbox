import { errorStatus } from "@/lib/api-error"
import {
  daysFromToday,
  fmtDay,
  fmtDayYear,
  todayWat,
  watDay,
} from "@/modules/portal/data/calendar"
import type {
  WireInstitutionBilling,
  WireInstitutionInvoice,
} from "@/services/institutionBillingApi"
import type { WireHeldPayment } from "@/services/heldPaymentsApi"

/**
 * The billing ledger, wire shape to the shape the canvas draws.
 *
 * Amounts arrive in minor units and are formatted here. The canvas writes
 * tiles compactly — "₦184.2M" — and rows in full — "₦184,206,000" — so both
 * forms exist and neither is used in the other's place.
 *
 * Two ledgers meet on this page and neither formats the other's figures: the
 * invoices Qverse sends the institution, and — since bundle 66 — the student
 * payments held for a person to decide (Institution Portal.dc.html:1351-1369,
 * 3170-3181), which are the institution's own money and never Qverse's.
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
 * "₦44,999.75" — the exact figure, kobo and all, and whole naira unchanged.
 *
 * The held queue only. A hold exists BECAUSE what Credo reported is not what
 * the fee bills, and the server compares the two as exact strings with no
 * tolerance at all (PaymentService::heldReason, `$reported['amount'] !==
 * (string) $payment->amount`), so a twenty-five kobo mismatch is a first-class
 * member of this card. Rounded to whole naira it would draw two identical
 * figures beside the word "held", a "₦0" shortfall, and a button offering to
 * write off nothing — every number the person authorises the decision on,
 * wrong, while the money the server moves is right.
 *
 * The ledger below keeps formatFull: those are the whole-naira invoices
 * Qverse raises and the canvas draws them without a decimal. Here a whole
 * number of naira prints exactly as formatFull prints it, so every drawn
 * sample (₦45,000 · ₦44,500 · ₦500) is untouched.
 */
export function formatExact(minor: number, currency: string | null): string {
  return `${symbolFor(currency)}${(minor / 100).toLocaleString(undefined, {
    minimumFractionDigits: minor % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`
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

/* ------------------------------------------------------------------ *
 * Held payments (bundle 66)
 * ------------------------------------------------------------------ */

/**
 * The card's own copy, drawn at Institution Portal.dc.html:1353-1357.
 *
 * Exported rather than inlined in the component so the strings are one thing
 * with a test on them: this is the surface that tells a payer's registry a
 * payment is a decision and not a failure, and a drifted word here is a
 * different promise.
 */
export const HELD_TITLE = "Held payments"

export const HELD_SUB =
  "A payment whose amount doesn't match its fee is held for a person to decide — the payer is told it's under review, never a bare “pending”."

export const HELD_EMPTY =
  "Nothing held — mismatched payments land here for a person to decide."

/** One row of the Held payments card, every figure already formatted. */
export type HeldRow = {
  paymentId: number
  /** Mono, "PAY-88412" as drawn — a tenant-keyed PAY-{id}-YYYY-NNNNNN today. */
  ref: string
  /** "Adaeze Okafor · CSC/2026/0412". */
  payer: string
  /** "Acceptance fee · 2026/2027". */
  fee: string
  /** "₦45,000 expected · ₦44,500 received". */
  amounts: string
  /** "Held 2 days". */
  since: string
  /** The three figures the two confirms and the accept toast interpolate. */
  expected: string
  received: string
  shortfall: string
  /** The fee's name as stored, for the refund toast ("fresh Acceptance fee issued"). */
  feeName: string | null
  currency: string
  /** Echoed back on an accept, so the decision is taken against what was shown. */
  receivedMinor: number | null
  /**
   * Whether "Accept as paid" is offered at all (D-36(7)).
   *
   * Only where the endpoint will honour it, or it is a dead control (Product
   * rule 1). acceptHeldPayment() refuses, 409, a hold that is not about the
   * amount alone (HOLD_NOT_ABOUT_THE_AMOUNT — every overpayment, currency,
   * businessRef and gateway_refund row, and any row whose reason was never
   * recorded), one whose received amount cannot be read
   * (RECEIVED_AMOUNT_UNKNOWN — the D-36(8) "—" row), one that received
   * nothing (NOTHING_ARRIVED — letting a whole fee go is a waive, which is a
   * different permission and a different trail), and one that received more
   * than it bills (RECEIVED_AMOUNT_EXCEEDS_FEE). Those rows keep "Refund &
   * re-invoice", which is what D-36(7) offers them.
   */
  canAccept: boolean
}

/** The confirm a decision takes one beat for (Institution Portal.dc.html:419-430). */
export type ConfirmCopy = { title: string; body: string; label: string }

/**
 * "Adaeze Okafor · CSC/2026/0412" — how the registry knows the payer.
 *
 * The identifier is their matric number, else the number they applied under.
 * A payer with neither is named alone rather than beside an invented one, and
 * one the institution holds no name for is the identifier alone.
 */
function payerLine(payer: WireHeldPayment["payer"]): string {
  const name = payer.name.trim()

  if (name === "") return payer.identifier ?? "—"

  return payer.identifier === null ? name : `${name} · ${payer.identifier}`
}

/**
 * "Acceptance fee · 2026/2027", and the fee alone when nothing names a
 * session — the shape D-36(2) gives the payer's own title.
 *
 * The cell is the fee: a row whose fee type has been deleted from under it
 * shows "—" rather than a session standing in for a name it is not.
 */
function feeLine(fee: WireHeldPayment["fee"], session: string | null): string {
  if (fee.name === null) return "—"

  return session === null ? fee.name : `${fee.name} · ${session}`
}

/**
 * "Held 2 days", counted in whole Lagos calendar days.
 *
 * A hold taken today says "today" rather than "0 days", which is the rule the
 * portal's other day count already ships (closingDateNote, discussions.ts).
 * A hold with no readable instant has nothing to count and says so.
 */
export function heldSinceLabel(iso: string | null, now = new Date()): string {
  if (iso === null) return "—"

  const day = watDay(iso)

  if (day === "") return "—"

  const days = -daysFromToday(day, now)

  if (days <= 0) return "Held today"

  return `Held ${days} day${days === 1 ? "" : "s"}`
}

export function toHeldRow(h: WireHeldPayment, now?: Date): HeldRow {
  // What arrived is only legible in the currency it arrived in: Credo
  // reporting NGN against a fee billed in USD is one of the things a hold is
  // for, and formatting both halves with the billed symbol would hide it.
  const receivedCurrency = h.reportedCurrency ?? h.currency
  const expected = formatExact(h.expectedMinor, h.currency)
  const received =
    h.receivedMinor === null
      ? "—"
      : formatExact(h.receivedMinor, receivedCurrency)

  return {
    paymentId: h.paymentId,
    ref: h.reference,
    payer: payerLine(h.payer),
    fee: feeLine(h.fee, h.session?.name ?? null),
    amounts: `${expected} expected · ${received} received`,
    since: heldSinceLabel(h.heldSince, now),
    expected,
    received,
    shortfall:
      h.receivedMinor === null
        ? "—"
        : formatExact(h.expectedMinor - h.receivedMinor, h.currency),
    feeName: h.fee.name,
    currency: h.currency,
    receivedMinor: h.receivedMinor,
    canAccept:
      h.mismatch.length === 1 &&
      h.mismatch[0] === "amount" &&
      h.receivedMinor !== null &&
      h.receivedMinor > 0 &&
      h.receivedMinor <= h.expectedMinor,
  }
}

/**
 * What the card draws, from the query behind it — three answers, not two.
 *
 * A 403 is "not for you": the list is gated on payments.manage and an admin
 * shell is granted to STAFF, HOD, DEAN and DIRECTOR too, so most accounts
 * that reach Billing are refused it. The card is withheld whole
 * (`rows: null`), because "Nothing held" is a claim about the queue and a
 * refusal is not one (HeldPaymentController::requirePaymentsManager, whose
 * own note asks this card to read a 403 as "not for you" and not as an
 * error).
 *
 * A read that FAILED — a 500, a timeout, a dropped connection — supports that
 * claim no better. Withholding the card would tell a bursar with money in the
 * queue that there is nothing there, by omission; so the card is drawn, with
 * its title and no rows, and `failed` keeps the empty line off it. The page
 * puts the server's own words in the bell.
 *
 * A first read still in flight is not an empty queue either, and not yet a
 * refusal: nothing is drawn until the answer is in, so an account that may
 * not read this queue never sees the card appear and withdraw.
 */
export type HeldCard = { rows: HeldRow[] | null; failed: boolean }

export function toHeldCard(
  query: {
    isPending: boolean
    isError: boolean
    error: unknown
    data?: WireHeldPayment[]
  },
  now?: Date
): HeldCard {
  if (errorStatus(query.error) === 403) return { rows: null, failed: false }

  if (query.isError) return { rows: [], failed: true }

  if (query.isPending) return { rows: null, failed: false }

  return {
    rows: (query.data ?? []).map((h) => toHeldRow(h, now)),
    failed: false,
  }
}

/**
 * Which row is still with the server once one of them comes back.
 *
 * The card mutes the buttons of the row whose decision is out, and holds one
 * payment id to do it. Two decisions can be in flight at once — the confirm
 * closes on click, so nothing stops a second row being clicked while the
 * first is out — and a settle that cleared the claim outright would un-mute
 * whichever row now holds it: the first row's buttons come back while the
 * first is still out, or the second's do when the first returns. Either row
 * is then re-submittable with nothing on screen saying it is already gone,
 * and the second answer is a 409 (PAYMENT_NOT_HELD) the operator never asked
 * for.
 *
 * So a settle clears only its own claim.
 */
export function clearHeldClaim(
  claimed: number | null,
  settling: number
): number | null {
  return claimed === settling ? null : claimed
}

/** Institution Portal.dc.html:3172-3175, verbatim. */
export function acceptConfirm(h: HeldRow): ConfirmCopy {
  return {
    title: `Accept ${h.ref} as paid?`,
    body: `The ${h.shortfall} shortfall is written off and the fee marks PAID. The payer is told their admission payment is confirmed. The write-off is logged with your name.`,
    label: `Accept — write off ${h.shortfall}`,
  }
}

/** Institution Portal.dc.html:3176-3179, verbatim. */
export function refundConfirm(h: HeldRow): ConfirmCopy {
  return {
    title: `Refund ${h.ref} and re-invoice?`,
    body: `${h.received} goes back to the payer and a fresh fee for the full ${h.expected} is issued. They are told why: the amount received didn't match the fee.`,
    label: "Refund & re-invoice",
  }
}

/**
 * The bell line an accept leaves (canvas notify(), Institution Portal.dc.html
 * :3175).
 *
 * The figure is the server's `writtenOffMinor` and not the card's arithmetic:
 * the write-off was computed and recorded under the invoice's row lock, and a
 * receipt that quoted the card's own subtraction could name a number the
 * ledger does not hold.
 */
export function acceptedNotice(h: HeldRow, writtenOffMinor: number): string {
  return `${h.ref} accepted as paid — ${formatExact(writtenOffMinor, h.currency)} written off · payer notified · logged`
}

/**
 * The bell line a refund leaves (Institution Portal.dc.html:3179).
 *
 * The canvas writes "fresh Acceptance fee issued", the fee name capitalised
 * as stored. A row whose fee type has gone takes the noun the card's own
 * sub-line already uses for it, because "fresh issued" is not a sentence.
 */
export function refundedNotice(h: HeldRow): string {
  return `${h.ref} refunded — fresh ${h.feeName ?? "fee"} issued · payer notified with the reason`
}
