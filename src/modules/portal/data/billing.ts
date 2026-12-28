import { errorMessage, errorStatus } from "@/lib/api-error"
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
import type {
  PayerInvoices,
  WireHeldPayment,
  WireInvoice,
} from "@/services/heldPaymentsApi"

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

/**
 * The helper the bundle 67 ruling hangs on the refund action (README:1450
 * -1453), in the card's own caption treatment.
 *
 * "Mark refunded" is a RECORD, not a transfer: nothing leaves QHub when it is
 * clicked. The sentence is the one thing on the card that says so, so it is
 * drawn wherever the action is and nowhere else — a queue with no rows in it
 * has no action to explain.
 */
export const HELD_REFUND_HELPER =
  "Refunds happen at your bank or gateway — this records it and notifies the payer."

/**
 * The mono cell for a hold whose received amount cannot be read, and the
 * control bundle 67 ruling 5 puts beside it (README:1461-1463).
 *
 * "never a guessed figure". The two-figure cell with a dash in one half reads
 * as one figure we hold and one we are still waiting for; what happened is
 * that Credo's answer was not an amount at all, and there is no received
 * figure to wait for. So the whole cell is replaced by the sentence, and the
 * gateway's own reference is carried in it because the gateway's record is
 * the one place the figure still exists.
 *
 * That overturns D-36(8), which rendered the unreadable half as "—" inside the
 * two-figure cell.
 */
export const HELD_UNREADABLE = "amount unreadable"

/**
 * The provider names this card DRAWS, keyed by the slug the wire carries.
 *
 * Design's own map, lifted: `PROVIDERS = { globalpay: "Global Pay" }` and
 * `LEGACY = { credo: "Credo" }`, read by `NAME = k => PROVIDERS[k] ||
 * LEGACY[k] || k` (qhub_handoff/b75/gateway.js:20-22). The split between
 * current and legacy is Design's and belongs to the gateway console, which
 * draws one as a selectable chip and the other as a verify-only row; this card
 * only needs the words, so it holds one map and no selectability.
 *
 * THE SLUG IS THE FALL-THROUGH, exactly as Design's NAME falls through to `k`.
 * The registry owns a six-provider vocabulary and this build has adapters for
 * two of them (PaymentGatewayRegistry), so a payment stamped `paystack` is a
 * row this map has no word for — and its own slug is a truthful label where a
 * guessed capitalisation is not. It also means a provider added to the backend
 * draws something readable before Design has named it, rather than drawing
 * nothing.
 */
const PROVIDER_NAMES: Record<string, string> = {
  globalpay: "Global Pay",
  credo: "Credo",
}

/**
 * "Open in Credo", "Open in Global Pay" — the control on a hold whose received
 * amount cannot be read, named after the gateway THAT PAYMENT was taken
 * through (Design B84).
 *
 * A TEMPLATE AND NOT A CONSTANT, which is the whole of the change. The label
 * used to be the fixed string `HELD_CREDO_LABEL = "Open in Credo"`, written
 * when Credo was the only gateway any payment had been taken through. Under B84
 * it is verify-only and Global Pay takes the new money, so both kinds of row
 * now sit in one queue: a Credo row still says "Open in Credo", because that is
 * where its transaction is, and a Global Pay row must not.
 *
 * FROM THE PAYMENT'S OWN STAMP, never the school's current provider. The wire
 * carries `gatewayProvider` off the row (PaymentService::heldPaymentShape),
 * which is the field that does not move when an operator re-points the school;
 * a label read off the pointer would rename every historic payment the day
 * Credo stopped being selectable.
 *
 * NULL FOR A ROW WITH NO PROVIDER TO NAME, and null rather than a sentence.
 * Design ruled a template whose one variable is the payment's provider, so a
 * row carrying no provider has no label this card is authorised to draw —
 * "Open in null" is wrong and anything else would be a sentence nobody ruled.
 * The row has no destination either (`gatewayDashboardUrl` withholds the link
 * without a stamp), so the control is withheld whole, which is what this card
 * already does to every control the far side will not honour.
 */
export function heldGatewayLabel(provider: string | null): string | null {
  const slug = provider?.trim() ?? ""

  if (slug === "") return null

  return `Open in ${PROVIDER_NAMES[slug] ?? slug}`
}

/**
 * The pill on a hold the gateway itself refunded (README:1481-1483,
 * bundle 67 ruling 11).
 *
 * "the admin row joins Held payments with a REFUNDED-BY-GATEWAY pill
 * (muted), record-only, no actions". Credo reports the payment refunded, or
 * queued for refund (PaymentService::heldLogLine), so the decision is no
 * longer this card's: the row is the registry's record of what the gateway
 * did, not a decision waiting on a person, and the pill is what says so. The
 * muted tone is the ruling's own word — a warn pill would ask for attention
 * this row does not want.
 *
 * That overturns D-34, which gave the admin row a "REFUNDED" warn pill.
 * Neither the string nor the tone survives it; the payer half of the same
 * ruling is the student app's, not this card's.
 */
export const HELD_GATEWAY_REFUND_PILL = "REFUNDED-BY-GATEWAY"

/**
 * "amount unreadable — gateway ref CRD-7719-0042", and the sentence alone
 * when the gateway named no reference.
 *
 * The ref clause is dropped rather than filled with the row's own PAY-
 * reference: ours is the string the payer is given and the one QHub's ledger
 * is keyed by, not a gateway ref, and a support query taken to Credo with it
 * finds nothing. A clause that points at the wrong system is worse than no
 * clause.
 */
export function unreadableAmounts(gatewayReference: string | null): string {
  const ref = gatewayReference?.trim() ?? ""

  return ref === ""
    ? HELD_UNREADABLE
    : `${HELD_UNREADABLE} — gateway ref ${ref}`
}

/**
 * Where "Open in {provider}" goes, and null when there is nowhere to send it.
 *
 * ONE DASHBOARD ADDRESS IS HELD AND IT IS CREDO'S, which is why this is keyed
 * by the payment's own provider and withholds the link for every other one.
 * B84 puts Credo and Global Pay rows in one queue, and the address below is
 * Credo's dashboard: handing a Global Pay reference to it would send a bursar
 * to "payment not found" for a payment that exists, or — worse, since a
 * reference means nothing outside the system that issued it — to some Credo
 * merchant's unrelated transaction. That is the same reasoning the paragraphs
 * below already give for refusing to invent an address, applied to the second
 * provider: an unknown provider's link is withheld, and the row keeps the
 * record alone, which is what it offers today.
 *
 * REPORTED: a Global Pay dashboard address is owed and does not exist. When
 * one lands it is one more entry in DASHBOARD_TEMPLATES — a
 * NEXT_PUBLIC_GLOBALPAY_DASHBOARD_URL beside Credo's, or, better, the
 * per-tenant settings row the last paragraph here already asks for, which
 * would close the one-address-per-deployment limit for both providers at once.
 * Until then an unreadable Global Pay hold draws its reference in the cell and
 * no link, which is strictly what bundle 67 ruling 5 promises minus a
 * destination nobody has published.
 *
 * The ruling names the control, not an address, and QHub holds no Credo
 * dashboard address to fall back on: `credo_base_url` is the API host, per
 * tenant and per environment (live api.credocentral.com, sandbox
 * api.credodemo.com — the API's docs/credo-settings.md:17), and the dashboard
 * a bursary signs into is a different site again. So the destination is
 * operator configuration: NEXT_PUBLIC_CREDO_DASHBOARD_URL, the full address
 * of the dashboard's transaction view with {ref} standing where the gateway
 * reference goes.
 *
 * Unset, or set without {ref}, and the link is withheld rather than guessed.
 * An address we invented would 404 or land on somebody else's transaction,
 * and this card already refuses a control the far side will not honour
 * (`canAccept`); the row then offers the record alone, which is what it
 * offers today. The row's cell still names the gateway reference either way,
 * so the payment is findable by hand.
 *
 * OPERATOR NOTE, and the limit of this resolution. The value is one address
 * for the whole deployment, while Credo is configured per institution — a
 * row in each tenant's own `settings`, group `credo` (the API's
 * docs/credo-settings.md:4-7: nothing reads Credo configuration from .env).
 * One portal serves many tenants on wildcard DNS, and a live tenant and a
 * sandbox tenant do not share a dashboard, so a deployment whose tenants span
 * both must leave this unset rather than send half its bursaries to a
 * dashboard where the ref is not found — "payment not found" for a payment
 * that exists, on the one row whose amount is already unknown. Being
 * NEXT_PUBLIC_*, it is also inlined into the client bundle at BUILD time
 * (api-origin.ts says the same of its own): setting it on a running container
 * does nothing until the app is rebuilt, so it belongs in the build
 * environment, not the runtime one.
 *
 * The per-tenant answer is a `credo_dashboard_url` key in the tenant's
 * `settings` group `credo`, carried on the held-payment wire beside
 * `gatewayReference`; when it lands, this reads that field and the address
 * follows the tenant the row belongs to. Backend follow-up, filed at the
 * wave's close.
 */
/**
 * Each provider's dashboard-address template, by the slug the wire carries.
 *
 * ONE ENTRY, because one address is configured. Credo's is
 * NEXT_PUBLIC_CREDO_DASHBOARD_URL, read exactly as before; Global Pay has no
 * published dashboard address and therefore no entry, which is what makes
 * `gatewayDashboardUrl` withhold the link for its rows rather than send them
 * to Credo's.
 *
 * READ THROUGH A THUNK AND NOT AS A VALUE, which matters for a NEXT_PUBLIC_*
 * variable. `process.env.NEXT_PUBLIC_*` is substituted at BUILD time, so the
 * expression has to survive to the call: a map holding the resolved STRING
 * would be evaluated once at module load, which is also what the test suite
 * does — every case here that sets the variable per test (see billing.test.ts)
 * would read whatever was set when this module was first imported. The thunk
 * keeps the read where it was, inside the call.
 */
const DASHBOARD_TEMPLATES: Record<string, () => string | undefined> = {
  credo: () => process.env.NEXT_PUBLIC_CREDO_DASHBOARD_URL,
}

export function gatewayDashboardUrl(
  provider: string | null,
  gatewayReference: string | null
): string | null {
  // THE PROVIDER FIRST, BEFORE THE REFERENCE AND BEFORE ANY ADDRESS IS READ.
  // A reference means nothing outside the system that issued it, so the only
  // question that can be answered without one is which dashboard this payment
  // belongs to — and a row whose provider we hold no address for is withheld
  // whatever its reference says.
  const slug = provider?.trim() ?? ""
  const template = DASHBOARD_TEMPLATES[slug]?.()?.trim() ?? ""

  if (template === "" || !template.includes("{ref}")) return null

  const ref = gatewayReference?.trim() ?? ""

  if (ref === "") return null

  return template.replaceAll("{ref}", encodeURIComponent(ref))
}

/** One row of the Held payments card, every figure already formatted. */
export type HeldRow = {
  paymentId: number
  /** Mono, "PAY-88412" as drawn — a tenant-keyed PAY-{id}-YYYY-NNNNNN today. */
  ref: string
  /** "Adaeze Okafor · CSC/2026/0412". */
  payer: string
  /** "Acceptance fee · 2026/2027". */
  fee: string
  /**
   * "₦45,000 expected · ₦44,500 received", or, on a hold whose received
   * amount cannot be read, the cell that replaces it whole:
   * "amount unreadable — gateway ref CRD-7719-0042" (README:1461-1463).
   */
  amounts: string
  /** "Held 2 days". */
  since: string
  /** The three figures the confirms and the accept toast interpolate. */
  expected: string
  received: string
  shortfall: string
  /**
   * The extra bundle 67 ruling 3 records as a credit — "₦5,000" — and null on
   * every row whose accept is the write-off, and on every row with no accept.
   *
   * It is the discriminator as well as the figure, because the two are one
   * fact: a row has an extra to credit exactly when it is ruling 3's accept
   * (README:1455-1457, "Accepting records the extra ₦{n} as a credit on the
   * account"). `acceptConfirm` reads it for both.
   *
   * Computed by `ruledOverpaymentCredit` against the same three conditions
   * the endpoint re-reads under the invoice's row lock, so the card offers
   * the control only where the endpoint will honour it — see `canAccept`.
   */
  overpayment: string | null
  /**
   * The fee's name as stored.
   *
   * Written by `toHeldRow` and read by nothing: its one reader was the refund
   * toast, and README:1454 rules that line names no fee. The card's own noun
   * for the row is `fee` (feeLine), not this. It is left on the type only
   * because four other bundle 67 slices hold this file at the same time and
   * may be wiring a reader into it — if none has by the wave's close, delete
   * the field and its assignment rather than leaving dead row data typed.
   */
  feeName: string | null
  currency: string
  /** Echoed back on an accept, so the decision is taken against what was shown. */
  receivedMinor: number | null
  /**
   * Whether "Accept as paid" is offered at all.
   *
   * TWO ACCEPTS SINCE BUNDLE 67 RULING 3 (README:1455-1457), which gives an
   * overpayment a confirm body of its own — "This invoice is already paid.
   * Accepting records the extra ₦{n} as a credit on the account" — and so
   * offers the control on a row D-36(6) withheld it from. The ruling wins and
   * D-36(6) is overturned; `overpayment` above says which accept a row is.
   *
   * Offered only where the endpoint will honour it, or it is a dead control
   * (Product rule 1), and that is still the whole rule — what changed is
   * which rows the endpoint honours. acceptHeldPayment() refuses, 409:
   *
   *   - a hold that is not about the amount alone and is not ruling 3's pair
   *     (HOLD_NOT_ABOUT_THE_AMOUNT — currency, businessRef and gateway_refund
   *     rows, and any row whose reason was never recorded),
   *   - one whose received amount cannot be read (RECEIVED_AMOUNT_UNKNOWN —
   *     the row bundle 67 ruling 5 gives the unreadable-amount cell and "Open
   *     in Credo", README:1461-1463),
   *   - one that received nothing (NOTHING_ARRIVED — letting a whole fee go
   *     is a waive, which is a different permission and a different trail),
   *   - and one that received more than it bills on a fee that is NOT ruling
   *     3's already-paid one (RECEIVED_AMOUNT_EXCEEDS_FEE).
   *
   * Those rows keep "Mark refunded" alone, which is what D-36(7) offers them
   * under the bundle 67 wording (README:1450-1453).
   *
   * TWO CONDITIONS OF THE ENDPOINT'S THIS CANNOT MIRROR, and the card
   * deliberately over-offers rather than under-offers on both.
   *
   * FIRST, overpaymentCreditMinor() also requires the INVOICE to be PAID
   * (PaymentService.php:1423), and no field of the held wire carries an
   * invoice status (PaymentService::heldPaymentShape — every field of it).
   * wouldOverpay() marks "overpayment" on a CANCELLED or WAIVED invoice too,
   * and on an open one this payment would carry past its bill, so a row can
   * reach the shape below on a fee that is not paid — where the endpoint
   * answers INVOICE_SETTLED or HOLD_NOT_ABOUT_THE_AMOUNT, and where the ruled
   * body's first sentence, "This invoice is already paid.", is not true
   * either. Closing it is a field on the wire (`invoiceStatus`), which is
   * PaymentService.php's and heldPaymentsApi.ts's to add and neither is this
   * slice's file; filed at the wave's close.
   *
   * SECOND, and NOT closable that way, the credit is gated again in the
   * CALLER: acceptHeldPayment() reaches overpaymentCreditMinor() only when
   * reasonDescribesTheNewestAnswer() holds (PaymentService.php:1134) — the
   * reason the hold names and the figure that arrived must be shown to have
   * come from one verify, and it fails closed whenever the younger
   * PAYMENT_VERIFY audit row was never written, which happens by design
   * (AuditService::log() catches its own Throwable so an audit row never
   * costs the operation it describes). Such a row falls to INVOICE_SETTLED on
   * a paid fee, and nothing on the wire distinguishes it: it is a comparison
   * of two tables made at decide time, not a fact a list payload can carry
   * without going stale between the draw and the click. So `invoiceStatus`
   * NARROWS this over-offer; it does not end it.
   *
   * The alternative — withholding ruling 3's accept from every overpayment
   * until such a field lands — is the behaviour the ruling overturned.
   */
  canAccept: boolean
  /**
   * Whether "Match to invoice…" is offered (README:1458-1460, ruling 4).
   *
   * "Reference mismatch: one action, \"Match to invoice…\" (picker), plus
   * record-refund." That overturns D-36(7), which gave every non-amount
   * mismatch the record alone — and it is exactly one hold wide: a currency
   * mismatch keeps D-36(7) word for word, because "we hold no FX" and there
   * is no rate to convert one with, which is the same sentence of the same
   * ruling.
   *
   * THE EXACT SHAPE, ["businessRef"] and nothing beside it, never a list that
   * merely contains it. matchHeldPayment() tests `$mismatch !== ['businessRef']`
   * and answers 409 HOLD_NOT_ABOUT_THE_REFERENCE otherwise, by name, for
   * ["amount", "businessRef"], ["businessRef", "currency"] and
   * ["businessRef", "overpayment"] alike: money that is also not the amount
   * billed is not money this endpoint knows where to put, and a currency
   * beside the reference is the one decision ruling 4 leaves the record
   * alone. A `.includes("businessRef")` gate here would offer a control the
   * far side refuses — the same rule `canAccept` is written under, and the
   * same exact-shape test.
   */
  canMatch: boolean
  /**
   * Whether this row is a record rather than a decision (README:1481-1483).
   *
   * True for a hold the gateway refunded on its own, which the wire marks
   * "gateway_refund" (heldPaymentsApi.ts, PaymentService::heldLogLine).
   * Bundle 67 ruling 11 gives that row the muted REFUNDED-BY-GATEWAY pill and
   * NO actions: Credo reports the payment refunded, or queued for refund
   * (PaymentService::heldLogLine), so the decision is no longer this card's.
   * The ruling draws one state for both of the gateway's answers — a refund
   * done and a refund queued — so a queued refund the gateway later rejects
   * reads as a record here too, and nothing on this card reopens it.
   *
   * It suppresses both action buttons rather than leaning on `canAccept`,
   * which is false here anyway and for a narrower reason — a hold naming
   * "gateway_refund" satisfies neither shape `canAccept` admits, being
   * neither a lone "amount" nor ruling 3's ["amount", "overpayment"] pair, so
   * the accept was already withheld, but the record was not, and the ruling
   * withholds it.
   *
   * It does NOT suppress "Open in {provider}" (`gatewayUrl`). That link is a
   * read, not a decision — the card's own treatment already separates the two,
   * and a gateway refund whose amount the gateway did not report is the one
   * row where the gateway's record is the only place the figure exists
   * (ruling 5, README:1461-1463). "no actions" takes the two buttons.
   */
  recordOnly: boolean
  /**
   * Where this payment opens at its own gateway, and null where nothing opens.
   *
   * Only the unreadable row carries it: bundle 67 ruling 5 gives that row the
   * record and the "Open in {provider}" control and nothing else, and the
   * rulings beside it name each other row's controls without this one
   * (ruling 4). It is null on every readable row for that reason, and null on
   * an unreadable row whose gateway reference, PROVIDER, or dashboard address
   * is missing (`gatewayDashboardUrl`) — the provider being the clause B84
   * adds, since one dashboard address is held and it is not every provider's.
   */
  gatewayUrl: string | null
  /**
   * What that control is CALLED — "Open in Credo", "Open in Global Pay" —
   * named after the gateway this payment was taken through, and null where
   * there is no provider to name.
   *
   * A FIELD AND NOT A CONSTANT SINCE B84, which is Design's ruling: the label
   * names the provider the PAYMENT was taken through, from that payment's own
   * stamp, so an old Credo payment still says "Open in Credo" and a new one
   * says "Open in Global Pay". `heldGatewayLabel` builds it; the card draws it
   * rather than holding a string of its own.
   *
   * It moves with `gatewayUrl` and is null exactly where a provider cannot be
   * named — a subset of where the link is null, since an address can be
   * missing for a provider that IS named. The card tests the link, draws the
   * label, and never draws one without the other.
   */
  gatewayLabel: string | null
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

/**
 * The extra bundle 67 ruling 3 credits, formatted, or null where this hold is
 * not that accept (README:1455-1457).
 *
 * The three conditions are the endpoint's own, read off the same wire the
 * card draws from, so the button is withheld wherever the endpoint would
 * refuse for a reason the wire shows — PaymentService::
 * overpaymentCreditMinor(). Two of its refusals the wire does NOT show: its
 * fourth condition, the invoice being PAID, and its caller's separate gate
 * reasonDescribesTheNewestAnswer(). Both are read in `canAccept`, and on
 * both this card over-offers.
 *
 *   - The shape is EXACTLY ["amount", "overpayment"], sorted, and never a
 *     subset of it. Both halves matter. A currency, another payment's
 *     business reference or a gateway refund beside them is a different
 *     decision — ruling 4 (README:1458-1460) leaves a currency mismatch
 *     record-refund only, "we hold no FX". And a BARE ["overpayment"] is the
 *     shape only a MANUAL verify can produce, where the "received" figure is
 *     one an admin typed rather than one Credo reported; the endpoint refuses
 *     those outright, so a card that offered them would offer a control the
 *     far side answers 409 to.
 *   - The extra is readable. An unreadable answer is nobody's figure to
 *     credit, and the row ruling 5 draws (README:1461-1463) carries no figure
 *     at all.
 *   - And it is real: strictly more than the payment bills. A double payment
 *     that arrives for exactly what was billed is held for the overpayment
 *     without there being an extra, and the ruled body would promise a credit
 *     of ₦0.00 the ledger itself refuses (AccountCredit::booted()).
 */
function ruledOverpaymentCredit(h: WireHeldPayment): string | null {
  const shape = [...h.mismatch].sort()

  if (shape.length !== 2) return null

  if (shape[0] !== "amount" || shape[1] !== "overpayment") return null

  if (h.receivedMinor === null || h.receivedMinor <= h.expectedMinor) {
    return null
  }

  return formatExact(h.receivedMinor - h.expectedMinor, h.currency)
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
  const overpayment = ruledOverpaymentCredit(h)

  return {
    paymentId: h.paymentId,
    ref: h.reference,
    payer: payerLine(h.payer),
    fee: feeLine(h.fee, h.session?.name ?? null),
    amounts:
      h.receivedMinor === null
        ? unreadableAmounts(h.gatewayReference)
        : `${expected} expected · ${received} received`,
    since: heldSinceLabel(h.heldSince, now),
    expected,
    received,
    shortfall:
      h.receivedMinor === null
        ? "—"
        : formatExact(h.expectedMinor - h.receivedMinor, h.currency),
    overpayment,
    feeName: h.fee.name,
    currency: h.currency,
    receivedMinor: h.receivedMinor,
    // Either accept: the write-off this card shipped with, and, since bundle
    // 67 ruling 3 overturned D-36(6), the credit on an already-paid fee.
    canAccept:
      overpayment !== null ||
      (h.mismatch.length === 1 &&
        h.mismatch[0] === "amount" &&
        h.receivedMinor !== null &&
        h.receivedMinor > 0 &&
        h.receivedMinor <= h.expectedMinor),
    // Ruling 4's action, on the exact shape the endpoint honours and on no
    // superset of it — see `canMatch`.
    canMatch: h.mismatch.length === 1 && h.mismatch[0] === "businessRef",
    recordOnly: h.mismatch.includes("gateway_refund"),
    // Both halves of ruling 5's control, from the payment's OWN provider stamp
    // (Design B84) and never the school's current pointer — see
    // `heldGatewayLabel`. Only the unreadable row carries either.
    gatewayUrl:
      h.receivedMinor === null
        ? gatewayDashboardUrl(h.gatewayProvider, h.gatewayReference)
        : null,
    gatewayLabel:
      h.receivedMinor === null ? heldGatewayLabel(h.gatewayProvider) : null,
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

/**
 * Institution Portal.dc.html:3172-3175, verbatim — and, since bundle 67
 * ruling 3 (README:1455-1457), a second body for the second accept.
 *
 * "Overpayment confirm body: \"This invoice is already paid. Accepting
 * records the extra ₦{n} as a credit on the account; refunding sends it back.
 * Nothing about the paid fee changes.\"" The ruling gives an accept body FOR
 * an overpayment, so the accept is offered on those rows: that overturns
 * D-36(6), which read the endpoint's then-refusal as the design's intent.
 *
 * {n} is the extra, received − expected, in the card's own exact-money format
 * (`ruledOverpaymentCredit`) — which carries the naira sign the ruling writes,
 * so the sentence interpolates the formatted figure rather than prefixing a
 * second ₦, exactly as the shortfall body interpolates `h.shortfall`. A
 * payment billed in another currency prints that currency instead of writing
 * ₦ over money that is not naira.
 *
 * THE TITLE AND THE LABEL ARE REUSED, NOT AUTHORED. The ruling gives the body
 * alone, and the drawn label "Accept — write off {shortfall}" (IP:3248) is
 * written for a shortfall: on a row where nothing is written off it would be
 * false. So the next rung of the precedence ladder is taken and both come
 * from strings already drawn on this same surface — the confirm's own title
 * "Accept {ref} as paid?" (IP:3246), unchanged between the two accepts
 * because it asks the same question, and the row's button "Accept as paid"
 * (README:1444-1445), which is the words the operator clicked to get here.
 */
export function acceptConfirm(h: HeldRow): ConfirmCopy {
  if (h.overpayment !== null) {
    return {
      title: `Accept ${h.ref} as paid?`,
      body: `This invoice is already paid. Accepting records the extra ${h.overpayment} as a credit on the account; refunding sends it back. Nothing about the paid fee changes.`,
      label: "Accept as paid",
    }
  }

  return {
    title: `Accept ${h.ref} as paid?`,
    body: `The ${h.shortfall} shortfall is written off and the fee marks PAID. The payer is told their admission payment is confirmed. The write-off is logged with your name.`,
    label: `Accept — write off ${h.shortfall}`,
  }
}

/**
 * Institution Portal.dc.html:3250-3253, verbatim, under README:1450-1454.
 *
 * Bundle 67 ruling 1 turns the action into a RECORD: QHub moves no money, the
 * bursary does, at the bank or the gateway, and this writes down that it
 * happened. Ruling 2 settles what becomes of the bill: "the fee is open
 * again", and never a second one — which is also what the endpoint has always
 * done (PaymentService::reopenFee opens the invoice that was already there,
 * and answers false without touching it when that invoice is PAID, CANCELLED
 * or WAIVED: no debt to open).
 *
 * That overturns the copy this shipped under D-36(4), which promised a refund
 * QHub would make and a second bill it would issue; neither was true.
 *
 * One row cannot take the sentence whole. `h.received` is the literal "—"
 * where the received amount cannot be read (`toHeldRow`, receivedMinor ===
 * null), so the ruled body reads "records that — went back" on exactly the
 * row bundle 67 ruling 5 (README:1461-1463) hands this action to. That row is
 * not a corner — the ruling gives it the record and "Open in Credo" and
 * nothing else — and its amounts cell now names no figure either, so the
 * operator marking it refunded would meet a dash in the last place left that
 * could tell them what they are recording.
 *
 * Resolved on the last rung of the precedence ladder: withhold only what
 * would be false. The clause names the thing rather than a figure nobody can
 * read — "records that the payment went back" — and every other word of the
 * ruled sentence is untouched, on this row and on every readable one. A
 * one-noun substitution inside an otherwise verbatim body, flagged for Design
 * to confirm at the wave's close; interpolating "—" was not an option, and
 * neither was leaving this row's only account of itself to a dash.
 */
export function refundConfirm(h: HeldRow): ConfirmCopy {
  // "₦44,500", or the payment itself where no figure can be read.
  const refunded = h.receivedMinor === null ? "the payment" : h.received

  return {
    title: `Mark ${h.ref} refunded?`,
    body: `Refunds happen at your bank or gateway — this records that ${refunded} went back, notifies the payer with the reason, and the fee is open again. Only mark it after the bursary has refunded.`,
    label: "Mark refunded",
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
 *
 * RULING 3's ACCEPT LEAVES A DIFFERENT LINE, and it names no figure.
 * PaymentService::recordOverpaymentCredit() answers `writtenOffMinor: 0` with
 * the comment "Nothing was let off", because nothing was: the promise the
 * ruled confirm makes is that nothing about the paid fee changed, and a
 * write-off is a change to it. Left to fall through, the drawn line would
 * report "₦0 written off" for a decision that credited the payer thousands —
 * arithmetically true and, as the record of what a bursar just did with real
 * money, the worst kind of true.
 *
 * So the credit takes a line of its own. The ruling draws no bell line for
 * it (ruling 3 gives the confirm body; ruling 6's accepted sentence is the
 * PAYER's receipt, "Your {fee} payment is confirmed …", not this one), so it
 * is assembled on the precedence ladder's third rung from words already ruled
 * or shipped on this surface and nothing else: the drawn line's own opening
 * and its "· payer notified · logged" tail, around ruling 3's own clause
 * "the extra … as a credit on the account" (README:1455-1457).
 *
 * It quotes no amount, and that is deliberate rather than an omission. The
 * server's figure for a credit is `creditedMinor`, which reaches the portal
 * through HeldPaymentAccepted (heldPaymentsApi.ts) and the accept mutation
 * (portal/page.tsx) — neither of them this slice's file, and both held by
 * other slices of this wave. `h.overpayment` is to hand, but it is the card's
 * own subtraction, which is the one thing the paragraph above forbids a
 * receipt to name. Between an unquotable figure and a wrong one the line
 * names the thing instead, exactly as `refundConfirm` does on the row whose
 * amount cannot be read. Passing the server's figure through is a two-line
 * change in those two files once one slice owns them; filed at the wave's
 * close, with the line above Design's to confirm or replace.
 */
export function acceptedNotice(h: HeldRow, writtenOffMinor: number): string {
  if (h.overpayment !== null) {
    return `${h.ref} accepted as paid — the extra recorded as a credit on the account · payer notified · logged`
  }

  return `${h.ref} accepted as paid — ${formatExact(writtenOffMinor, h.currency)} written off · payer notified · logged`
}

/**
 * The bell line the record leaves (Institution Portal.dc.html:3253).
 *
 * The ruled line names no fee, so nothing is interpolated into it but the
 * row's own reference: under README:1450-1454 the bill that reopens is the
 * one that was already there, and naming it would re-state the second fee
 * ruling 2 struck out.
 *
 * DESIGN GAP, unresolved here: "the fee is open again" is flat, and the
 * endpoint's `feeReopened` is false for a PAID, CANCELLED or WAIVED invoice —
 * the rows D-36(7) sends to this action, and ruling 3's overpayment row is an
 * already-paid one. The same overstatement is in the confirm body above. The
 * answer is typed (`HeldPaymentRefunded`) but not read, because gating the
 * clause needs a line for the false case that no ruling draws.
 *
 * THAT LINE NOW EXISTS — B222 §6: "Marked refunded. The invoice stays
 * {paid / cancelled / waived}." So the answer IS read, through the `outcome`
 * argument below, which is the gate this paragraph asked for. The reopening
 * case keeps its existing sentence, as B222 says in as many words.
 */
export function refundedNotice(
  h: HeldRow,
  outcome?: { feeReopened: boolean; invoiceStatus: string }
): string {
  /*
    B222 §6's FALSE CASE. The flat "the fee is open again" was an overstatement
    this function's own docblock recorded and could not fix, because "gating
    the clause needs a line for the false case that no ruling draws". B222
    draws it.

    THE OPERANDS WERE ALREADY ON THE WIRE. `feeReopened` and the matched
    invoice's status both come back from the refund endpoint and are both
    typed (`HeldPaymentRefunded`); the caller was discarding the answer. So
    nothing is served for this — the gate is the read the docblock asked for.

    THE OUTCOME IS OPTIONAL, because the accommodation charge flow records a
    refund through a different endpoint that returns neither operand. Omitted,
    the sentence is exactly what it was, so that caller keeps its wording
    rather than being handed a verdict about an invoice nobody read.
  */
  if (outcome !== undefined && !outcome.feeReopened) {
    return `${h.ref} marked refunded. The invoice stays ${outcome.invoiceStatus.toLowerCase()}.`
  }

  return `${h.ref} marked refunded — the fee is open again · payer notified with the reason`
}

/* ------------------------------------------------------------------ *
 * Ruling 4's picker (README:1458-1460)
 * ------------------------------------------------------------------ */

/**
 * The row control, character for character from the ruling (README:1459).
 *
 * The ellipsis is ONE character, as the ruling writes it, and it is the
 * control's whole promise: this button opens a picker and decides nothing by
 * itself, where "Accept as paid" and "Mark refunded" beside it take their
 * decision on the next click.
 */
export const HELD_MATCH_LABEL = "Match to invoice…"

/**
 * "Match PAY-12-2026-000418 to an invoice?"
 *
 * The ruling names the control and draws no dialog, so the title is not
 * authored: it is the third rung of the precedence ladder, the shape this
 * surface already asks its two other decisions in — "Accept {ref} as paid?"
 * and "Mark {ref} refunded?" (Institution Portal.dc.html:3246, 3250) — with
 * the ruling's own noun for what is being chosen. Naming the reference is
 * what makes the dialog answerable: two holds can be open in the queue at
 * once and only the reference tells them apart.
 */
export function matchTitle(h: HeldRow): string {
  return `Match ${h.ref} to an invoice?`
}

/**
 * When the payer has no fee this payment settles.
 *
 * Nothing draws this line either. It is the same rung and the same em-dash
 * shape as the card's own empty state ("Nothing held — mismatched payments
 * land here for a person to decide."), and it points at the action ruling 4
 * leaves beside the picker on this very row, in that action's shipped words
 * ("Mark refunded", README:1450-1453). It says "exactly" because that is the
 * endpoint's rule and not a rounding: a fee expecting a kobo more or less is
 * refused (INVOICE_AMOUNT_DOES_NOT_MATCH), so a picker that offered the
 * nearest fee would be offering a 409.
 */
export const HELD_MATCH_EMPTY =
  "No open fee of this payer's expects exactly this payment — mark it refunded instead."

/**
 * The fallbacks, for a refusal that carried no words of its own.
 *
 * Both are the shape this page's other two decisions already fall back to
 * ("That payment could not be accepted.", "That refund could not be
 * recorded.", portal/page.tsx), because they are the same fact about the same
 * kind of answer. The server's own sentence is preferred over either wherever
 * there is one, and on this endpoint there almost always is: every refusal
 * matchHeldPayment() raises names what went wrong and which action can still
 * take the row.
 */
export const HELD_MATCH_REFUSED = "That payment could not be matched."

export const HELD_MATCH_UNREADABLE = "That payer's fees could not be read."

/**
 * What the picker says when the match is refused, in the server's own words.
 *
 * The dialog STAYS open on a refusal and says this where the click was, which
 * is the treatment the portal's confirms already ship (ConfirmBeat's
 * `failure`, README:1216): the operator is owed the answer where they acted,
 * and the fee they would pick instead is already under their hand. Several of
 * this endpoint's refusals are instructions — "Pick the fee this payment
 * settles in full" — and they are worth nothing in a bell behind a dialog.
 */
export function matchRefusal(error: unknown): string {
  return errorMessage(error, HELD_MATCH_REFUSED)
}

/**
 * The picker's way out, closed while the match is in flight.
 *
 * The dialog owns the refusal and the dialog is the ONLY channel for it: the
 * card's accept and refund hand their answer up to the page, where the bell
 * lives, and this decision cannot (portal/page.tsx belongs to five other
 * slices of this wave). So a dismissal taken in the gap between the click and
 * the answer would drop the endpoint's words altogether — no dialog, no bell,
 * no queue refresh, and no way for the operator to tell whether the money
 * moved BETWEEN two fees, which is what this one action does and the other
 * two do not.
 *
 * A function rather than a flag because the shell has three ways out and they
 * have to close together: Escape and the scrim are the Modal's own
 * `onClose`, and Cancel is a button; a guard on only the button leaves the
 * other two open. `busy` is `useMutation`'s `isPending`, so the dialog
 * reopens to dismissal the moment the request settles either way — a refusal
 * puts its sentence in the dialog and hands Cancel straight back.
 */
export function pickerDismiss(busy: boolean, onClose: () => void): () => void {
  return busy ? () => {} : onClose
}

/** One fee the picker offers, already formatted. */
export type MatchCandidate = {
  invoiceId: number
  /**
   * "INV-2026-000771" — the fee's own reference, and the ONLY thing in this
   * row that tells it apart from the next one.
   *
   * The other two fields cannot. `expects` is the same figure on every row by
   * construction — the filter below offers only fees expecting exactly this
   * payment — and `fee` is a fee type and a session, which one payer can hold
   * two of at once (a re-issued acceptance fee beside the original). Without
   * this the picker can draw two byte-identical buttons pointing at two
   * different invoices, both of which the endpoint honours, and the click
   * would move the money to whichever one the operator could not see.
   */
  invoiceNumber: string
  /** "Acceptance fee · 2026/2027" — the card's own fee cell. */
  fee: string
  /** "₦45,000 expected" — what that fee still expects in cash. */
  expects: string
}

/** A fee that bills nothing more, in the endpoint's own three words. */
const SETTLED = ["PAID", "CANCELLED", "WAIVED"]

/**
 * The decimal string the invoice routes answer money in ("45000.00"), in
 * minor units — null for anything that cannot be read as a figure.
 *
 * Rounded rather than truncated: 450.29 is 45029 kobo and not 45028, which is
 * what `Math.trunc(450.29 * 100)` answers in binary floating point.
 */
function invoiceMinor(major: string): number | null {
  const n = Number(major)

  return Number.isFinite(n) ? Math.round(n * 100) : null
}

/**
 * The payer's fees this payment may be matched to, in the order the route
 * answered them (newest first).
 *
 * Every condition here is matchHeldPayment()'s own, read off the same wire
 * the picker draws from, so a fee is offered only where the endpoint will
 * honour it — the rule `canAccept` is written under, on this card's third
 * decision:
 *
 *   - the payer's own fee, and nobody else's (INVOICE_NOT_THE_PAYERS). The
 *     route was asked for one payer's fees, and the row is checked against
 *     the owner anyway: a filter this decision rests on is not left to a
 *     query string,
 *   - a fee still owed, never a PAID, CANCELLED or WAIVED one
 *     (INVOICE_SETTLED),
 *   - a fee billed in the currency that arrived (INVOICE_CURRENCY_DIFFERS).
 *     "We hold no FX" is ruling 4's own sentence and the endpoint's rule on
 *     this path too: there is no rate here and no column to record one in,
 *   - and one this payment settles EXACTLY — what the fee still expects in
 *     cash, to the kobo (INVOICE_AMOUNT_DOES_NOT_MATCH). More would be held
 *     all over again the moment it landed and less would leave the fee
 *     part-paid, which is a decision about installments that ruling 4 does
 *     not give this action. IN CASH means what it says: a fee's write-off is
 *     subtracted before the comparison, exactly as billedInCashMinor() does
 *     it, because a fee let off ₦5,000 expects ₦5,000 less in cash and a
 *     filter that ignored the write-off would HIDE it from the picker — the
 *     direction that loses money, since the row would then fall to the empty
 *     state and send the operator to refund a payment the endpoint would
 *     have matched.
 *
 * A hold whose received amount cannot be read has no figure to measure any
 * fee against and offers nothing at all — though the control itself is
 * already withheld from that row, since an amount Credo did not report is an
 * "amount" mismatch beside the reference and `canMatch` admits neither.
 *
 * THE FEE THE PAYMENT IS ALREADY ON IS NOT FILTERED OUT. The endpoint decides
 * that one rather than refusing it, and it is the right answer to one of the
 * two ways a reference mismatch arises — a reference of ours carrying another
 * institution's key, where what does not match is the key and the fee the
 * payment was opened for is the fee the money is for. Hiding it would
 * withhold a valid decision.
 *
 * ONE DIFFERENCE FROM THE ENDPOINT REMAINS, and it is not a field: the
 * endpoint measures what a fee has been paid as the sum of its COMPLETED
 * payments (totalPaid()), where this reads the invoice's `amount_paid`
 * column. recalculateInvoiceStatus() writes that column from exactly that sum
 * on every completion, so the two agree except in the moment between another
 * payment completing and this list being read — and there the picker offers a
 * row the endpoint then refuses in its own words, which the dialog shows
 * where the click was. Over-offering in a race and never under-offering, for
 * the reason `canAccept` gives: withholding the whole of ruling 4's action
 * would be the behaviour the ruling overturned.
 */
export function matchCandidates(
  payer: PayerInvoices,
  h: HeldRow
): MatchCandidate[] {
  const received = h.receivedMinor

  if (received === null) return []

  return payer.invoices.flatMap((inv: WireInvoice) => {
    if (inv.userId !== payer.payerUserId) return []

    if (SETTLED.includes(inv.status)) return []

    // Case-insensitively, as the endpoint compares them
    // (strtoupper($to->currency) !== strtoupper($payment->currency)).
    if (inv.currency.toUpperCase() !== h.currency.toUpperCase()) return []

    const billed = invoiceMinor(inv.amount)
    const writtenOff = invoiceMinor(inv.amountWrittenOff)
    const paid = invoiceMinor(inv.amountPaid)

    if (billed === null || writtenOff === null || paid === null) return []

    // billedInCashMinor() less what has been paid: the endpoint's own figure,
    // to the kobo.
    const expectsMinor = billed - writtenOff - paid

    if (expectsMinor !== received) return []

    return [
      {
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        fee: feeLine(inv.feeType, inv.session?.name ?? null),
        // "expected" is the card's own word for what a fee bills
        // (`toHeldRow`'s amounts cell), in the currency THAT FEE is billed in
        // — which the filter above has already established is the one the
        // money arrived in, because a fee billed in another is refused by the
        // endpoint rather than converted: we hold no FX. Formatted from the
        // invoice's own field all the same, so that the figure and its symbol
        // come off one row and the line cannot state a currency the fee is
        // not billed in.
        expects: `${formatExact(expectsMinor, inv.currency)} expected`,
      },
    ]
  })
}
