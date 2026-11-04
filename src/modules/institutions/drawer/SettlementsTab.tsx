"use client"

import { Fragment, useState, type ReactNode } from "react"

import { errorMessage } from "@/lib/api-error"
import { SettlementTermsCard } from "@/modules/institutions/drawer/SettlementTermsCard"
import { usePlatformPermissions } from "@/lib/auth/platform-permissions"
import { RECOVERY_LINES } from "@/lib/auth/recovery"
import {
  MONTHS_SHORT,
  addDays,
  clockWat,
  dayWat,
  dayYearWat,
  fmtDayYear,
  isoDay,
  todayWat,
} from "@/lib/datetime"
import {
  useEstateRevenue,
  useIssueStatement,
  useRecordRemittance,
  useRecordStatementRefund,
  useStatementCsv,
  useStatementDocument,
  useWithdrawStatement,
  useTenantStatement,
  useTenantStatements,
} from "@/modules/platform-settlements/hooks/use-platform-settlements"
import { settlementRefusal } from "@/modules/platform-settlements/refusal"
import {
  incompleteSchools,
  mergeRetriedSchools,
  outstandingTally,
  schoolAnswered,
  unreachableSchools,
} from "@/modules/platform-settlements/revenue"
import type {
  EstateOutstanding,
  EstateRevenue,
  EstateRevenueBySource,
  EstateRevenueMonth,
  EstateRevenueTotals,
  IncompleteRevenueSchool,
  SettlementLine,
  SettlementStatement,
  OutstandingInvoiceRow,
  OutstandingInvoiceStatus,
  UnreachableRevenueSchool,
} from "@/modules/platform-settlements/types"
import { SettlementsAdjustments } from "@/modules/institutions/drawer/SettlementsAdjustments"
import { DrawerPaneHeader } from "@/modules/institutions/drawer/DrawerPaneHeader"
import {
  SETTLEMENTS_PANE_OPEN_FULL_SCREEN,
  SETTLEMENTS_PANE_PURPOSE,
  SETTLEMENTS_PANE_TITLE,
  settlementsRouteFor,
} from "@/modules/platform-settlements/signpost"
import {
  MissingPermissionBanner,
  missingPermission,
} from "@/modules/platform-shared/MissingPermissionBanner"

/**
 * The drawer's Settlements tab.
 *
 * First slice: the Qverse revenue KPI row and the two missing-school strips
 * (Settlements.dc.html:113-141 markup, :327-340 logic; RULINGS_B105 §A2, §C1,
 * §D4).
 *
 * Second slice: the three breakdown cards — "Qverse revenue by source"
 * (:131-135 markup, :346-348/:352 logic), the by-school table and the
 * by-month bars, which the canvas draws as two sections of ONE card
 * (:136-145 markup, :350/:353-361/:372 logic). §C3 orders and bounds the
 * first two, §C5 empties the third and §C1 signs all three.
 *
 * Third slice: "Outstanding to Qverse" (:147-152 markup, :373-376 logic) —
 * §B4's seven columns over two lines with its three status chips, §D2's
 * composed payer (B105.1 §4), §C2's truncation footer and the canvas's own
 * empty line.
 *
 * Fourth slice: §B3's period control (:116-121 markup, :336-339/:341/:362-363
 * logic) and §C4's retry states (:122 markup, :353/:370 logic), including the
 * MERGE the first slice drew the Retry button for and deliberately left
 * unwired — B102 §4, `mergeRetriedSchools()` in the data layer.
 *
 * NOT here, and deliberately: the CSV export (§D3, B105.1 §3). Its seam is
 * marked below.
 *
 * The read is ESTATE-WIDE. `GET /platform/settlements/revenue` takes no
 * tenant — its `schools[]` is a retry parameter and not a filter
 * (schemas/index.ts) — so the figures in this tab are every school's, not
 * this institution's. That is what the canvas draws ("All schools", :122) and
 * it is reported as a gap rather than narrowed here by misusing `schools[]`.
 */

/**
 * The grant the two revenue routes check.
 *
 * Named as a constant for the same reason FeeRevenueCard names `billing.read`
 * one tab over: the banner's sentence is one sentence, and echoing whichever
 * permission the API happened to refuse with would make it a different
 * sentence per deploy. The platform console holds no local grant registry —
 * `src/lib/permissions` is the tenant portal's resource/action system — so a
 * grant is a plain string checked against the session's list.
 */
const READ_PERMISSION = "settlements.read"

/** A span of whole months, as both revenue routes take it: `YYYY-MM`. */
export type MonthRange = { from: string; to: string }

/**
 * The session, which is §B3's default period.
 *
 * The canvas's own rule: the session year is this year from September
 * onwards and last year before it, and a session runs September to August
 * (`sesY`/`RNG.session`, Settlements.dc.html:336).
 *
 * Read off the LAGOS day rather than the browser's own getters, like every
 * other date the console reads: an operator in another zone must not get a
 * different session out of the same instant.
 */
export function sessionPeriod(now: Date = new Date()): MonthRange {
  const today = todayWat(now)
  const year = Number(today.slice(0, 4))
  const month = Number(today.slice(5, 7))
  const sessionYear = month >= 9 ? year : year - 1

  return { from: `${sessionYear}-09`, to: `${sessionYear + 1}-08` }
}

/* ------------------------------------------------ 0 · §B3's period control */

/**
 * §B3's five options, in the drawn order, with the canvas's labels
 * (`pers`, Settlements.dc.html:363). The keys are the canvas's too, so the
 * two can be read against each other.
 */
export const REVENUE_PERIODS = [
  ["month", "This month"],
  ["last", "Last month"],
  ["session", "This session"],
  ["lastsession", "Last session"],
  ["custom", "Custom"],
] as const

export type RevenuePeriodKey = (typeof REVENUE_PERIODS)[number][0]

/** §B3: "The default is **This session**." The canvas's `S.rvPer || "session"`. */
export const DEFAULT_PERIOD: RevenuePeriodKey = "session"

/** The Lagos month, `YYYY-MM` — never the browser's own `getMonth()`. */
export function thisMonth(now: Date = new Date()): string {
  return todayWat(now).slice(0, 7)
}

/**
 * A `YYYY-MM` month `n` months on, or back for a negative `n`.
 *
 * Counted in whole months from year zero rather than handed to `Date`, so
 * December rolls into January without a thirteenth month and without a
 * local-zone getter anywhere near it.
 */
export function addMonths(period: string, n: number): string {
  const months =
    Number(period.slice(0, 4)) * 12 + Number(period.slice(5, 7)) - 1 + n

  return `${Math.floor(months / 12)}-${String((months % 12) + 1).padStart(2, "0")}`
}

/** The session before this one (`RNG.lastsession`, :336): the same span, a year back. */
export function lastSessionPeriod(now: Date = new Date()): MonthRange {
  const session = sessionPeriod(now)

  return { from: addMonths(session.from, -12), to: addMonths(session.to, -12) }
}

/**
 * How many whole months a range covers, counting BOTH ends — the canvas's
 * `cMonths` (:337), which is what its 24 is measured against. One month to
 * itself is 1, not 0, and a backwards range is 0 or less.
 */
export function monthSpan(from: string, to: string): number {
  return (
    (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 +
    (Number(to.slice(5, 7)) - Number(from.slice(5, 7))) +
    1
  )
}

/** §B3's refusal, word for word, under the pickers. */
const RANGE_TOO_LONG =
  "Choose 24 months or fewer — longer reports are too slow to read live."

/**
 * The canvas's second refusal (:338). §B3 names only the 24-month one, but a
 * from–to pair can also be given backwards and the canvas has words for it,
 * so it is lifted rather than invented or left silent.
 */
const RANGE_BACKWARDS = "The end month must be after the start month."

/** Whichever refusal a custom range earns, or "" when it is good. */
export function customRangeError(from: string, to: string): string {
  const span = monthSpan(from, to)

  if (span > 24) return RANGE_TOO_LONG
  if (span < 1) return RANGE_BACKWARDS

  return ""
}

/**
 * What the two month pickers start on (`cf`/`ct`, :337): the session's own
 * September, through the month we are in.
 */
export function defaultCustomRange(now: Date = new Date()): MonthRange {
  return { from: sessionPeriod(now).from, to: thisMonth(now) }
}

/**
 * The months a chosen option asks for.
 *
 * A REFUSED custom range falls back to the session, which is the canvas's
 * own `rng` (:339): `PD === "custom" ? (perErr ? RNG.session : […]) : RNG[PD]`.
 *
 * That makes the 24-month bound a CLIENT-side refusal as well as a
 * server-side one, and it is the canvas's decision rather than this slice's:
 * the control simply never asks for the span it has just refused, so
 * REVENUE_RANGE_TOO_LONG cannot come back to this surface. The server still
 * owns the rule — it is the only side that can enforce it, and the CSV route
 * and any later caller still meet it — but this control does not walk into
 * it. Reported.
 */
export function periodRange(
  key: RevenuePeriodKey,
  custom: MonthRange,
  now: Date = new Date()
): MonthRange {
  switch (key) {
    case "month": {
      const month = thisMonth(now)

      return { from: month, to: month }
    }
    case "last": {
      const month = addMonths(thisMonth(now), -1)

      return { from: month, to: month }
    }
    case "lastsession":
      return lastSessionPeriod(now)
    case "custom":
      return customRangeError(custom.from, custom.to) === ""
        ? custom
        : sessionPeriod(now)
    case "session":
      return sessionPeriod(now)
  }
}

/** How many decimals this money counts in, asked of Intl, never hardcoded. */
function fractionDigits(): number {
  try {
    return (
      new Intl.NumberFormat("en", {
        style: "currency",
        currency: "NGN",
      }).resolvedOptions().maximumFractionDigits ?? 2
    )
  } catch {
    return 2
  }
}

/**
 * Signed integer kobo to the canvas's naira figure: grouped, no decimals
 * (`naira`, gateway.js:16).
 *
 * §C1's negative treatment lives here rather than at each call site: a
 * negative figure reads "−₦150,000" with U+2212 MINUS SIGN before the ₦, not
 * Intl's own "-₦150,000" with a hyphen and not a bracketed accounting form.
 * The colour half of §C1 is `moneyTone()`; there is no background fill.
 *
 * The payload carries no currency field — both revenue routes answer in naira
 * only — so NGN is named here rather than read off a figure that does not
 * carry it.
 */
export function naira(minor: number): string {
  const figure = new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.abs(minor) / 10 ** fractionDigits())

  return minor < 0 ? `−${figure}` : figure
}

/**
 * THE 100x BOUNDARY, in one function — B100.3 §1.
 *
 * The drawn box is WHOLE NAIRA (`value.replace(/[^0-9]/g, "")`,
 * Settlements.dc.html:318 — no decimal point is even reachable) and the API
 * field is `amountMinor` IN KOBO, which its own FormRequest spells out:
 * "`amountMinor` AND NOT `amount` … The drawn control shows naira; the
 * client converts."
 *
 * THE FAILURE IS SILENT, which is why this is a named function with its own
 * tests rather than a `* 100` at the call site: the server validates only
 * `integer|min:1`, so ₦5,000 sent unconverted is accepted as ₦50.00 and the
 * operator is told it worked.
 *
 * The scale is `fractionDigits()` — the same source `naira()` divides by —
 * so the two directions cannot drift apart.
 */
export function koboFromNaira(typed: string): number {
  const digits = refundDigits(typed)

  return digits === "" ? 0 : Number(digits) * 10 ** fractionDigits()
}

/** What the drawn box accepts: digits, and nothing else (:318). */
export function refundDigits(typed: string): string {
  return typed.replace(/[^0-9]/g, "")
}

/**
 * What the box opens holding — THE SCHOOL'S SHARE (`String(l.amt)`, :316).
 *
 * NOT the payment received, which the line beside it shows instead
 * (`received {N(cap)}`, :317). On a split-revenue payment those are two
 * different figures, and the canvas deliberately uses one for each: the
 * school's share is what a school is being refunded out of, and the
 * received amount is the ceiling the server enforces.
 */
export function refundPrefill(schoolShareMinor: number): string {
  return String(Math.round(schoolShareMinor / 10 ** fractionDigits()))
}

/**
 * The panel's subject line (:100, :317) — "{payer} · {fee} · {ref} · {SHORT}
 * received {₦paid}".
 *
 * `received` IS `paidMinor`, the full payment, because that is the figure
 * the server caps against.
 */
export function refundSubject(
  line: {
    payerName: string | null
    feeName: string | null
    paymentReference: string
    paidMinor: number
  },
  shortName: string
): string {
  return [
    line.payerName ?? "Unknown payer",
    feeCell({ feeName: line.feeName }),
    line.paymentReference,
    `${shortName} received ${naira(line.paidMinor)}`,
  ].join(" · ")
}

/**
 * The two refusals the CLIENT can know, in the canvas's own order and words
 * (:320). Empty string when there is nothing to say.
 *
 * ONLY TWO OF THE CANVAS'S FOUR. The other two — already refunded, and the
 * issuer's four-eyes bar — are facts this surface does not hold: a refund
 * recorded onto a LATER month never appears among the lines being read, and
 * the read carries `issuedByName` but no actor id, so comparing them here
 * would be wrong on a name collision. Both arrive from the server with a
 * sentence composed for the operator, and the module's rule is to render
 * those verbatim rather than guess at them early.
 */
export function refundGuard(typed: string, capMinor: number): string {
  const kobo = koboFromNaira(typed)

  if (kobo <= 0) return "Enter the amount refunded."

  if (kobo > capMinor) {
    return `A refund can't be more than was received for this payment (${naira(capMinor)}).`
  }

  return ""
}

/**
 * Whether this line offers "Record refund" (:316).
 *
 * TWO CONDITIONS, AND THE SECOND IS THE RULING'S, NOT THE CANVAS'S. The
 * canvas writes `!l.refund && !viewOnly`, but `viewOnly()` here is
 * "neither issue nor remit" — so an operator holding `settlements.issue`
 * alone would be offered a control the route answers 403 to. B101 §F1 gates
 * Record refund on `settlements.remit` per-button, and that is what this
 * follows.
 *
 * A REFUND LINE NEVER OFFERS IT: it is the reversal, not the payment.
 */
export function canRecordRefund(
  line: { refund?: boolean },
  can: (permission: string) => boolean
): boolean {
  return line.refund !== true && can("settlements.remit")
}

/** §C1's colour: neg for a negative figure, the body colour otherwise. */
export function moneyTone(minor: number): string {
  return minor < 0 ? "var(--neg)" : "var(--txt)"
}

/**
 * "excludes 2 schools · " — the prefix every KPI sub-line gains while any
 * school is missing (`downAll`, Settlements.dc.html:347).
 *
 * Counts BOTH kinds of missing together, because the figures exclude both.
 * The two kinds are only ever separated where an operator is being told what
 * to do about them, which is the two strips.
 */
export function excludesPrefix(missing: number): string {
  if (missing === 0) return ""

  return `excludes ${missing} school${missing > 1 ? "s" : ""} · `
}

/** One tile of the KPI row. */
export type RevenueKpi = {
  label: string
  value: string
  sub: string
  tone: string
}

/**
 * The five tiles, in the canvas's order (`out.rv.kpis`,
 * Settlements.dc.html:347).
 *
 * Four are drawn there; "Remitted to schools" is §D4's fifth and the canvas
 * carries it too, in fourth place, with §D4's sub-line word for word. Its
 * `hint-placeholder-count="4"` (:127) is stale against its own logic.
 *
 * Every figure is read from the response rather than recomputed:
 * `qverseRevenueFromSource()` exists for reconciling the headline against the
 * breakdown, and that is the by-source card's job, not this row's.
 */
export function revenueKpis(
  totals: EstateRevenueTotals,
  bySource: EstateRevenueBySource,
  outstanding: EstateOutstanding,
  missing: number
): RevenueKpi[] {
  const prefix = excludesPrefix(missing)

  // `count` is every open invoice in the estate; `rows` is capped at 100. The
  // sub-line is counting invoices, not rows, so it reads the count — under
  // the name `outstandingTally()` gives it, which cannot be read as the other.
  const { openInvoices } = outstandingTally(outstanding)

  const tiles: Array<{ label: string; minor: number; sub: string }> = [
    {
      label: "Qverse revenue",
      minor: totals.qverseRevenueMinor,
      sub: `Before ${naira(bySource.gatewayOnQverseOwnMinor)} gateway fees on Qverse's own and split-share payments`,
    },
    {
      label: "Owed to schools",
      minor: totals.owedToSchoolMinor,
      sub: "not yet remitted",
    },
    {
      label: "Outstanding to Qverse",
      minor: outstanding.totalMinor,
      // The canvas writes the plural unconditionally (`qOut.length + " unpaid
      // invoices"`, :347) and no singular is drawn anywhere, so one open
      // invoice reads "1 unpaid invoices". Copied as drawn; reported.
      sub: `${openInvoices} unpaid invoices`,
    },
    {
      label: "Remitted to schools",
      minor: totals.remittedMinor,
      sub: "statements for months in the period, marked remitted",
    },
    {
      label: "Discounts & waivers given",
      minor: totals.discountsGivenMinor,
      sub: "applied in the period",
    },
  ]

  return tiles.map((tile) => ({
    label: tile.label,
    value: naira(tile.minor),
    tone: moneyTone(tile.minor),
    sub: prefix + tile.sub,
  }))
}

/**
 * §A2's first strip, word for word: the schools whose database did not open.
 *
 * Takes `UnreachableRevenueSchool[]` and not the union, so a caller cannot
 * hand it the other kind and offer a Retry that can only fail.
 */
export function unreachableSentence(
  schools: UnreachableRevenueSchool[]
): string {
  const n = schools.length
  const list = schools.map((school) => school.shortName).join(", ")

  return `${n} school${n > 1 ? "s" : ""} didn't respond — figures exclude ${n > 1 ? "them" : "it"}: ${list}.`
}

/**
 * §A2's button. "Retry counts unreachable schools only."
 *
 * §C4's in-flight state is the same button, not a second one: "the button
 * reads 'Retrying {n}…' and is disabled" (`retryLabel`,
 * Settlements.dc.html:370). The count is the same count — the schools being
 * asked about — and the ELLIPSIS is U+2026, as drawn.
 */
export function retryLabel(unreachable: number, inFlight = false): string {
  return inFlight ? `Retrying ${unreachable}…` : `Retry ${unreachable}`
}

/**
 * The read time — B106 §D1 and §D2.
 *
 * THIS SHIPPED THE OTHER WAY ROUND. B105 §C4 ruled "always date and time …
 * anything older than an hour reads 'Read {n} h ago'", which puts the clock
 * on a FRESH read and a relative span on an OLD one — the opposite of the
 * usual convention, and lifted literally with that noted. B106 §D1 answers:
 * "Your reading is right; the ruling was backwards." Under an hour is
 * relative, an hour or more is absolute.
 *
 * Which is also the useful way round. A read taken minutes ago is being
 * judged for freshness, where "12 min ago" answers directly; one taken
 * yesterday is being placed in time, where a date does and "19 h ago" makes
 * a person do arithmetic.
 *
 * " · " THROUGHOUT and a lowercase "read" (§D2). The comma was §C4's and
 * the capital was too; both were flagged at the lift and both are now the
 * house forms. The only caller puts this after "Didn't respond · ", so the
 * lowercase reads as one sentence rather than two.
 *
 * MINUTES ARE FLOORED AT ONE. §D1 gives "read 12 min ago" and says nothing
 * about the first sixty seconds; "0 min ago" is not a thing anybody writes,
 * and rounding up invents no word that is not already in the ruling.
 *
 * An hour is counted from the moment, not from the clock face, so 13:59 read
 * at 15:00 is "1 h ago" and not two. A `readAt` that cannot be read produces
 * "" rather than a guessed moment, and the caller drops the clause.
 */
export function readTime(readAt: string, now: Date = new Date()): string {
  const at = new Date(readAt).getTime()

  if (Number.isNaN(at)) return ""

  const minutes = Math.floor((now.getTime() - at) / 60_000)

  if (minutes < 60) return `read ${Math.max(1, minutes)} min ago`

  const day = dayWat(readAt)

  return day === "" ? "" : `read ${day} · ${clockWat(readAt)}`
}

/**
 * §C4's third state, on a school that was retried and did not respond
 * again: "Didn't respond · last tried {HH:mm}".
 *
 * The moment is the SCHOOL'S OWN `readAt` and not one timestamp for the
 * whole retry: the retry re-stamped it when it tried that school, which is
 * exactly what B102 §4 means by keeping each school's own read time. The
 * canvas has one `S.retriedAt` for all of them (:353) because it retries a
 * fixture.
 */
export function lastTried(readAt: string): string {
  const clock = clockWat(readAt)

  return clock === "" ? "" : `last tried ${clock}`
}

/**
 * Which schools a retry is about, and whether it is still out.
 *
 * `slugs` is the set the LAST retry asked for, and it outlives the request:
 * a school still in it after the merge is a school that failed again, which
 * is what tells §C4's "Didn't respond · last tried {HH:mm}" from the plain
 * read time. The canvas keeps the same two facts as `S.retrying` and
 * `S.retriedAt` (:353).
 */
export type RetryView = { slugs: string[]; inFlight: boolean }

const NO_RETRY: RetryView = { slugs: [], inFlight: false }

/**
 * §A2's second strip, word for word: the schools that answered and could not
 * be priced. Neutral, and never retried — the missing fact does not arrive by
 * asking again.
 */
export function incompleteSentence(schools: IncompleteRevenueSchool[]): string {
  const n = schools.length
  const list = schools.map((school) => school.shortName).join(", ")

  return `${n} school${n > 1 ? "s" : ""} can't be calculated — a payment's gateway fee payer isn't recorded: ${list}. Fix it in that school's Payments, then reload.`
}

/** §A2's link beside that strip. Empty when there is no school to name. */
export function incompleteLink(schools: IncompleteRevenueSchool[]): string {
  if (schools.length === 0) return ""

  return `Open ${schools[0].shortName}'s Payments`
}

/**
 * §A2's all-missing sentence — three of them, by which kinds are missing.
 *
 * It replaces the cards rather than sitting above them: with no school
 * answered there are no figures to put in a KPI, and `totals`, `bySource`,
 * `months` and `outstanding` all arrive null rather than zero for exactly
 * that reason.
 */
export function allMissingSentence(
  unreachable: number,
  incomplete: number
): string {
  if (unreachable > 0 && incomplete > 0) {
    return `Revenue can't be shown — ${unreachable} didn't respond and ${incomplete} couldn't be calculated.`
  }

  if (incomplete > 0) {
    return "Revenue can't be shown — no school's figures could be calculated."
  }

  return "Revenue can't be shown — no school responded."
}

/* ------------------------------------------- 1 · Qverse revenue by source */

/**
 * The period the by-source subtitle names: "1 Sep 2026 – 31 Aug 2027".
 *
 * The canvas composes it as the first day of the range and the last day of
 * it, in the product's dated form, joined by an EN DASH — `perName`,
 * Settlements.dc.html:341, whose `fmt()` (:235) is the same "11 Sep 2025"
 * that `fmtDayYear()` already writes here.
 *
 * It is exported because §B3's segmented control needs exactly this sentence
 * above the KPI row when it is built, and two copies of it would drift.
 *
 * The two months arrive from the ANSWER rather than the props: `from`/`to`
 * are what this tab asked for, `data.from`/`data.to` are what the figures are
 * actually for.
 */
export function periodName(from: string, to: string): string {
  const parts = to.split("-")
  const year = Number(parts[0])
  const month = Number(parts[1])

  // The month after `to`, so its day before is `to`'s last — December rolls
  // the year rather than asking for a thirteenth month.
  const afterTo = month === 12 ? isoDay(year + 1, 0, 1) : isoDay(year, month, 1)

  return `${fmtDayYear(`${from}-01`)} – ${fmtDayYear(addDays(afterTo, -1))}`
}

/** The card's subtitle, word for word (Settlements.dc.html:133). */
export function bySourceSubtitle(from: string, to: string): string {
  return `All schools · ${periodName(from, to)} · collected, by payment date`
}

/** One row of the by-source card. */
export type SourceRow = {
  label: string
  value: string
  tone: string
  /** The bar's colour: §C1's neg for a negative row, the accent otherwise. */
  bar: string
  /** |value| as a share of the largest |value|, as a CSS width. */
  width: string
  sub: string
  /** §C3's rule above the pinned block, so the three are never read as fees. */
  divider: boolean
}

/** The first of the three pinned rows, and the one the divider sits above. */
const COMMISSION_LABEL = "Collection commission"

/** How many schools the by-school table shows before "Show all" (§C3). */
const SCHOOLS_SHOWN = 10

/**
 * The by-source rows, in §C3's order.
 *
 * Fee rows sort by |value| descending; the three named rows are PINNED last,
 * in the canvas's own order, under a divider — "so they're never cut". The
 * sort is on the magnitude because a large refund month is as much a part of
 * where the money came from as a large collection.
 *
 * Those three are not rows on the wire. `commissionMinor`,
 * `gatewayAbsorbedMinor` and `gatewayOnQverseOwnMinor` arrive as three plain
 * numbers on `bySource` — the API composes no copy — so their labels and
 * sub-lines are the canvas's (Settlements.dc.html:347). Both gateway rows
 * render NEGATIVE against a positive magnitude: the server reports what the
 * fee WAS, the card reports what it did to the revenue. The third is a
 * DISCLOSURE outside the reconciliation identity, which is what "not
 * deducted above" tells an operator — `qverseRevenueFromSource()` says why.
 *
 * The bar scale excludes the disclosure row (`!x.own`, Settlements.dc.html:
 * 348): the fee Qverse pays on its own money is not drawn from the same pool
 * as the rest, and letting it set the scale would flatten every real row. Its
 * own bar is therefore clamped at the full width rather than overflowing.
 *
 * Fee labels come from the answer, with `feeLabel()` adding the canvas's
 * split suffix — see its note on why that matters here. The
 * canvas composes a " (Qverse share)" suffix for split payments because it
 * holds raw invoices; this read is already grouped server-side and carries
 * `revenueOwner` beside the name, so nothing is appended here.
 */
/**
 * A fee row's label, with the canvas's own suffix for a split.
 *
 * The canvas appends " (Qverse share)" when it rewrites a split invoice
 * down to Qverse's slice (`Settlements.dc.html`, the `qPaid` map). This
 * read is grouped server-side instead, and the server deliberately does
 * NOT compose that copy — it emits `feeName` and `revenueOwner` as two
 * facts and leaves the sentence to the surface.
 *
 * Which makes the suffix load-bearing here rather than decorative: the
 * server keys its groups on (feeName, revenueOwner), so one fee owned
 * outright and the same fee owned jointly are two rows. Without the
 * suffix they draw as two identically-labelled lines with different
 * money, and the card gives a reader no way to tell which is which.
 */
function feeLabel(fee: { feeName: string; revenueOwner: string }): string {
  return fee.revenueOwner === "SPLIT"
    ? `${fee.feeName} (Qverse share)`
    : fee.feeName
}

export function bySourceRows(bySource: EstateRevenueBySource): SourceRow[] {
  const fees = bySource.fees.map((fee) => ({
    label: feeLabel(fee),
    minor: fee.minor,
    // The canvas writes the plural unconditionally (:347), as it does for the
    // KPI's "unpaid invoices", so one payment reads "1 payments". Copied as
    // drawn; reported.
    sub: `${fee.payments} payments`,
  }))

  const pinned = [
    {
      label: COMMISSION_LABEL,
      minor: bySource.commissionMinor,
      sub: "on school fees collected",
    },
    {
      label: "Gateway fees absorbed",
      minor: -bySource.gatewayAbsorbedMinor,
      sub: "where Qverse bears the gateway fee",
    },
  ]
  const disclosure = {
    label: "Gateway fees on Qverse's own payments",
    minor: -bySource.gatewayOnQverseOwnMinor,
    sub: "not deducted above",
  }

  const scale = Math.max(
    1,
    ...[...fees, ...pinned].map((row) => Math.abs(row.minor))
  )

  const sorted = [...fees].sort((a, b) => Math.abs(b.minor) - Math.abs(a.minor))

  return [...sorted, ...pinned, disclosure].map((row, index) => ({
    label: row.label,
    value: naira(row.minor),
    tone: moneyTone(row.minor),
    bar: row.minor < 0 ? "var(--neg)" : "var(--accent)",
    width: `${Math.min(100, Math.round((Math.abs(row.minor) / scale) * 100))}%`,
    sub: row.sub,
    // The canvas spots the top of the pinned block by its label (:352); the
    // index says the same thing and cannot be confused by a fee that happens
    // to be called "Collection commission".
    divider: index === sorted.length && index > 0,
  }))
}

/* --------------------------------------------------- 2 · the by-school table */

/** One row of the by-school table. A school that did not answer has `down`. */
export type SchoolRow = {
  slug: string
  name: string
  revenue: string
  revenueTone: string
  owed: string
  remitted: string
  /** §A2's two kinds of missing, as a sub-line. Empty when it answered. */
  down: string
}

/** What a figure nobody could compute reads (Settlements.dc.html:353). */
const NO_FIGURE = "—"

/**
 * §C4's sub-line on a school whose database did not open.
 *
 * Only the UNREACHABLE rows take it. A school that can't be calculated is
 * never in a retry — the canvas puts its sentence ahead of the retry states
 * in the same chain (:353) for that reason — so it keeps the sentence §A2
 * gave it whatever a retry is doing.
 *
 * A `readAt` nobody can read drops the clause rather than guessing a
 * moment, and the row falls back to the half §A2 states on its own.
 */
function unreachableDown(
  school: UnreachableRevenueSchool,
  retry: RetryView,
  now: Date
): string {
  const inRetry = retry.slugs.includes(school.slug)

  if (inRetry && retry.inFlight) return "Retrying…"

  const when = inRetry ? lastTried(school.readAt) : readTime(school.readAt, now)

  return when === "" ? "Didn't respond" : `Didn't respond · ${when}`
}

/**
 * The by-school rows: the schools that did not answer first, then the ones
 * that did, by Qverse revenue descending (§C3).
 *
 * The two kinds of missing are taken from `unreachableSchools()` and
 * `incompleteSchools()` rather than re-derived off `status` here, for the
 * same reason the strips take them: one of them is retryable and the other
 * never will be, and a filter written twice is a filter that can drift.
 *
 * The sort reads `qverseRevenueMinor` — the number. The canvas sorts by
 * parsing the figure it has already formatted (:358), which cannot see its
 * own U+2212 and ranks every negative school as positive.
 */
export function schoolRows(
  revenue: EstateRevenue,
  retry: RetryView = NO_RETRY,
  now: Date = new Date()
): SchoolRow[] {
  const missing: SchoolRow[] = [
    ...unreachableSchools(revenue).map((school) => ({
      school,
      // §C4's three states for an unreachable row, in the canvas's own
      // order (:353): "Retrying…" while the retry is out, "Didn't respond ·
      // last tried {HH:mm}" once it has come back without this school, and
      // otherwise the read time §C4 rules. The canvas writes "read {date},
      // {HH:mm}" with the year; §C4 re-rules that token as "Read 14 Oct,
      // 14:22" and is the later word, so the format is the ruling's and the
      // "Didn't respond · " in front of it is the canvas's.
      down: unreachableDown(school, retry, now),
    })),
    ...incompleteSchools(revenue).map((school) => ({
      school,
      down: "Can't be calculated · a payment's gateway fee payer isn't recorded",
    })),
  ].map(({ school, down }) => ({
    slug: school.slug,
    name: school.name,
    revenue: NO_FIGURE,
    revenueTone: "var(--txt)",
    owed: NO_FIGURE,
    remitted: NO_FIGURE,
    down,
  }))

  const answered = revenue.schools
    .filter(schoolAnswered)
    .sort((a, b) => b.qverseRevenueMinor - a.qverseRevenueMinor)
    .map((school) => ({
      slug: school.slug,
      name: school.name,
      revenue: naira(school.qverseRevenueMinor),
      revenueTone: moneyTone(school.qverseRevenueMinor),
      owed: naira(school.owedToSchoolMinor),
      remitted: naira(school.remittedMinor),
      down: "",
    }))

  return [...missing, ...answered]
}

/**
 * What the table actually draws: the search applied, then §C3's cut at ten.
 *
 * The search matches the school's name, the column it is drawn beside
 * (Settlements.dc.html:358), and it filters the missing schools too — a
 * search that silently kept three rows an operator did not ask for would be
 * reporting on a different estate than the one they typed.
 */
export function shownSchoolRows(
  rows: SchoolRow[],
  query: string,
  showAll: boolean
): SchoolRow[] {
  const needle = query.toLowerCase()
  const matching =
    needle === ""
      ? rows
      : rows.filter((row) => row.name.toLowerCase().includes(needle))

  return showAll ? matching : matching.slice(0, SCHOOLS_SHOWN)
}

/**
 * Whether the table is bounded at all.
 *
 * §C3 puts the search and the "Show all" on the same condition — more than
 * ten schools — and it counts the ESTATE, not the rows currently matching: a
 * search that narrowed the list to three must not take its own box away.
 */
export function schoolTableBounded(revenue: EstateRevenue): boolean {
  return revenue.schools.length > SCHOOLS_SHOWN
}

/** §C3's affordance under the table (Settlements.dc.html:360). */
export function showAllLabel(total: number, showAll: boolean): string {
  return showAll ? `Show top ${SCHOOLS_SHOWN}` : `Show all ${total} schools`
}

/* ---------------------------------------------------- 3 · the by-month bars */

/** One month's bar. */
export type MonthBar = {
  period: string
  label: string
  value: string
  tone: string
  bar: string
  width: string
  /** §C1: a negative month's bar grows LEFT, so it is anchored right. */
  negative: boolean
}

/** "Oct 2026" — the canvas's `ymL(k).slice(0, 3) + " " + k.slice(0, 4)` (:372). */
export function monthLabel(period: string): string {
  const parts = period.split("-")
  const month = MONTHS_SHORT[Number(parts[1]) - 1]

  return month === undefined ? "" : `${month} ${parts[0]}`
}

/**
 * The by-month bars, newest first — the order the server already put them in
 * (`months`, schemas/index.ts), so nothing is re-sorted here.
 *
 * The scale is the largest |value|, not the largest value: the canvas's `mm`
 * (:350) takes the plain maximum, which on an all-negative series is the
 * guard 1 and sends every bar off the end. §C1 says these bars carry
 * negatives, so the scale is the by-source card's own abs-aware one (:348).
 */
export function monthBars(months: EstateRevenueMonth[]): MonthBar[] {
  const scale = Math.max(
    1,
    ...months.map((month) => Math.abs(month.collectedMinor))
  )

  return months.map((month) => ({
    period: month.period,
    label: monthLabel(month.period),
    value: naira(month.collectedMinor),
    tone: moneyTone(month.collectedMinor),
    bar: month.collectedMinor < 0 ? "var(--neg)" : "var(--accent)",
    width: `${Math.min(100, Math.round((Math.abs(month.collectedMinor) / scale) * 100))}%`,
    negative: month.collectedMinor < 0,
  }))
}

/* ------------------------------------------ 4 · outstanding to Qverse */

/**
 * One row of the outstanding card: §B4's seven columns, drawn over TWO
 * LINES. Line 1 is the student, the fee and the balance; line 2 is the
 * school, the reference, the status chip and the due date.
 */
export type OutstandingRow = {
  /** The invoice number — line 2's reference, and the row's identity. */
  ref: string
  /** §D2's composed payer, line 1's single student slot. */
  student: string
  fee: string
  amount: string
  /** §C1's colour on the balance. `naira()` already carries its U+2212. */
  amountTone: string
  /** The SHORT name, which is what the canvas puts on line 2 (`school:
   * s.draft.short`, Settlements.dc.html:334). */
  school: string
  /** The chip's LABEL — the ruling's word, not the wire's status. */
  status: string
  statusTone: string
  statusBackground: string
  /** "due 31 May 2026". Empty when the invoice carries no readable day. */
  due: string
}

/**
 * §B4's three chips, keyed by the status the API actually sends.
 *
 * "PART-PAID" is drawn copy and not a spelling of the enum: the wire's three
 * statuses are PENDING, PARTIALLY_PAID and OVERDUE
 * (OUTSTANDING_INVOICE_STATUSES, schemas/index.ts), and the ruling relabels
 * the middle one. The two colours are §B4's — neg for OVERDUE, warn for
 * PART-PAID, neutral for PENDING — and the backgrounds behind them are the
 * canvas's `stBg` (:375), which the ruling does not name.
 *
 * Written as a record over the wire's own union rather than a chain with a
 * fallback, so no fourth label is ever invented here: a status added to the
 * schema fails THIS typecheck, where the undesigned chip is visible, instead
 * of silently taking a default nobody drew.
 */
const STATUS_CHIPS: Record<
  OutstandingInvoiceStatus,
  { label: string; tone: string; background: string }
> = {
  OVERDUE: {
    label: "OVERDUE",
    tone: "var(--neg)",
    background: "var(--neg-bg)",
  },
  PARTIALLY_PAID: {
    label: "PART-PAID",
    tone: "var(--warn)",
    background: "var(--warn-bg)",
  },
  PENDING: {
    label: "PENDING",
    tone: "var(--txt3)",
    background: "var(--panel)",
  },
}

/**
 * §D2 in its COMPOSED form: "Name not recorded · {matric}", and with no
 * matric either, "Name not recorded · {invoice ref}".
 *
 * B105.1 §4 splits the ruling by the artefact's shape, and this card is a
 * one-column artefact: line 1 carries the student in a single slot, so the
 * matric has nowhere else to go. The statement CSV and the export's
 * outstanding block read bare "Name not recorded" instead, because each of
 * those has a Matric column of its own.
 *
 * Nothing in the codebase writes this sentence yet — neither the statement
 * document nor either CSV is built — so it is written here and exported,
 * rather than copied again by whichever of those lands next.
 */
export function payerName(row: {
  studentName: string | null
  matricNumber: string | null
  invoiceNumber: string
}): string {
  if (row.studentName !== null && row.studentName !== "") {
    return row.studentName
  }

  // The canvas reads both slots for truth, not for null (`i.matric || i.ref`,
  // :375): a name or a matric recorded as "" is as unrecorded as one that
  // arrived null, and would otherwise draw a sentence ending in a space.
  const matric =
    row.matricNumber === null || row.matricNumber === ""
      ? row.invoiceNumber
      : row.matricNumber

  return `Name not recorded · ${matric}`
}

/**
 * Line 2's due date: the canvas's "due " and the product's dated form
 * (`"due " + fmt(dueT(i))`, :375, whose `fmt()` is `fmtDayYear()` here).
 *
 * `dueDate` is nullable on the wire and the canvas's own fallback chain
 * (`i.dueAt || Date.parse(i.due) || i.createdAt || now0`) ends at TODAY,
 * which would print a due date the invoice does not have. An invoice with no
 * readable day therefore draws no due text at all, and the missing state is
 * reported as a gap rather than filled with the current date.
 */
export function dueLabel(dueDate: string | null): string {
  const day = dueDate === null ? "" : fmtDayYear(dueDate)

  return day === "" ? "" : `due ${day}`
}

/**
 * The rows the card draws, in the order the answer gives them.
 *
 * §C2's sort — most overdue first, then by due date — is the rule for WHICH
 * invoices the capped read carries, and that selection is the server's: the
 * payload is already cut to 100 before it reaches here, so re-sorting it
 * client-side could only reshuffle the hundred the server picked and could
 * never recover one it left out. Same reading as the by-month bars, which
 * keep the server's order too. The data layer documents no ordering
 * guarantee for `rows`; that is reported.
 */
export function outstandingRows(
  outstanding: EstateOutstanding
): OutstandingRow[] {
  return outstanding.rows.map((row: OutstandingInvoiceRow) => {
    const chip = STATUS_CHIPS[row.status]

    return {
      ref: row.invoiceNumber,
      student: payerName(row),
      fee: row.feeName,
      amount: naira(row.outstandingMinor),
      amountTone: moneyTone(row.outstandingMinor),
      school: row.schoolShortName,
      status: chip.label,
      statusTone: chip.tone,
      statusBackground: chip.background,
      due: dueLabel(row.dueDate),
    }
  })
}

/**
 * §C2's footer, and empty when the list is not capped.
 *
 * Both numbers and the condition come from `outstandingTally()`: `rowsShown`
 * is what this card drew, `openInvoices` is `count`, every open invoice in
 * the estate, and `capped` already knows that the CSV's `everyRow` read is
 * not capped however many rows it carries. The canvas writes its own
 * constant 100 into the sentence (:376); a read that answered with fewer
 * would make that a false claim about this card.
 *
 * The canvas's two flags are mutually exclusive — `outEmpty` is
 * `!qOut.length` and `capOn` is `srt.length > CAP` (:376) — so a card drawing
 * the empty line draws no footer under it. `capped` is still the tally's and
 * is not recomputed here; this only declines to say "showing the 0 most
 * overdue" over a list that has already said there is nothing to show.
 */
export function truncationFooter(outstanding: EstateOutstanding): string {
  const { rowsShown, openInvoices, capped } = outstandingTally(outstanding)

  if (!capped || rowsShown === 0) return ""

  return `Showing the ${rowsShown} most overdue of ${openInvoices} open invoices · the CSV has all of them.`
}

/** The two month pickers' drawing (:118), less the `outline:none` the
 * console's focus ring may not be defeated by (drawer/focus-ring.test.ts). */
const MONTH_PICKER = {
  background: "var(--card)",
  border: "1px solid var(--line-strong)",
  borderRadius: 9,
  padding: "6px 8px",
  fontSize: 12.5,
  color: "var(--txt)",
} as const

/**
 * Every month label the canvas writes in full — `ymL` (Settlements.dc.html),
 * which spells the month out where the by-month bars slice it to three.
 */
const MONTHS_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const

/** "October 2026" — `ymL(p)`, the month list's own label (:275). */
export function periodLabel(period: string): string {
  const parts = period.split("-")
  const month = MONTHS_LONG[Number(parts[1]) - 1]

  return month === undefined ? "" : `${month} ${parts[0]}`
}

/**
 * A month row's figure: "₦1,240,000 to KASU" (:275).
 *
 * The short name is the school's, resolved once on the console payload
 * (`shortName`, TenantController::present) rather than derived here — the
 * by-school revenue table in this same drawer quotes the same name, and two
 * derivations would let one drawer disagree with itself.
 */
export function periodNet(netMinor: number, shortName: string): string {
  return `${naira(netMinor)} to ${shortName}`
}

/** The pill's two colours, keyed by the label the server composed. */
export type StatusTone = { color: string; background: string }

const QUIET: StatusTone = { color: "var(--txt3)", background: "var(--panel)" }
const WAITING: StatusTone = {
  color: "var(--warn)",
  background: "var(--warn-bg)",
}
const DONE: StatusTone = {
  color: "var(--accent)",
  background: "var(--accent-soft)",
}

/**
 * The canvas's `stStat` chain (:266), keyed rather than nested.
 *
 * THE SERVER COMPOSES THE WORDS, not this surface. `statusLabel` arrives
 * already decided — it is a reading of the net for three of the six states,
 * and `RemittanceStatement::displayStatus` exists precisely so the list, the
 * card, the CSV and the PDF cannot each derive it differently. All this map
 * owns is the colour.
 *
 * VOID IS HERE AND THE CANVAS HAS NO BRANCH FOR IT. The server can compose
 * it (`displayStatus` returns VOID for a withdrawn row) and the canvas
 * cannot, because it deletes a withdrawn statement from its own map — the
 * gap §5b leaves, which the model's docblock records as being with Design.
 * The model also argues a month's label is read from its STANDING statement,
 * so VOID should never reach a row here; it is mapped to the quiet tone
 * rather than left to the fallback so that the day it does appear it is not
 * silently dressed as something else.
 *
 * AN UNKNOWN LABEL TAKES THE QUIET TONE rather than throwing or defaulting
 * to a loud one. A server that adds a state should not turn a list amber.
 */
const STATUS_TONES: ReadonlyArray<readonly [string, StatusTone]> = [
  ["DRAFT", QUIET],
  ["CLOSED · NETS TO ZERO", QUIET],
  ["CLOSED · NOTHING TO REMIT", QUIET],
  ["BALANCE CARRIED FORWARD", WAITING],
  ["ISSUED · TO PAY", WAITING],
  ["REMITTED", DONE],
  ["VOID", QUIET],
]

export function statusTone(statusLabel: string): StatusTone {
  return STATUS_TONES.find(([label]) => label === statusLabel)?.[1] ?? QUIET
}

/** The month before `period`, as `StatementMonth::previous` computes it. */
export function previousPeriod(period: string): string {
  const [year, month] = period.split("-").map(Number)

  if (!Number.isFinite(year) || !Number.isFinite(month)) return ""

  return month === 1
    ? `${year! - 1}-12`
    : `${year}-${String(month! - 1).padStart(2, "0")}`
}

/**
 * The pane's sub-line (:293).
 *
 * `Remit to {account} · Gateway fee borne by {X} · commission set per fee`,
 * with " · terms fixed at issue" once the month is pinned.
 *
 * THE BEARER IS COMPARED IN LOWERCASE and that is not an oversight. R3 says
 * the server serves enums UPPERCASE, which is true of `revenueOwner`
 * (FeeOwnership::OWNER_SPLIT = 'SPLIT') and FALSE of this one:
 * `FeeGatewayFee::BEARER_SCHOOL = 'school'`. One response carries both
 * casings, so a blanket uppercase sweep over this file would break exactly
 * this line.
 */
export function statementSubtitle(
  statement: {
    remitTo: string | null
    gatewayFeeBearer: string
    pinned: boolean
  },
  shortName: string
): string {
  const account =
    statement.remitTo === null || statement.remitTo === ""
      ? "Remit to — not chosen"
      : `Remit to ${statement.remitTo}`

  const bearer = statement.gatewayFeeBearer === "school" ? shortName : "Qverse"

  return (
    `${account} · Gateway fee borne by ${bearer} · commission set per fee` +
    (statement.pinned ? " · terms fixed at issue" : "")
  )
}

export type SummaryTile = { label: string; value: string; tone: string }

/**
 * The pane's summary tiles — four, or five when something was carried in
 * (:294). Order is the canvas's and is not a reading of the figures.
 *
 * THE TWO DEDUCTION TILES ARE NEGATED, NOT PREFIXED. The canvas writes
 * `"−" + N(F.gw)`, which works only while the figure is positive: `naira()`
 * here signs its own output, so a prefix would print `−−₦5,000` on a month
 * whose refunds exceeded its collections — and the schema says in terms that
 * `commissionMinor` "follows gross: negative when the month ran backwards".
 *
 * Negating instead is the same string on every ordinary month AND the truth
 * on a backwards one, where the gateway fee and the commission come BACK to
 * the school and a tile reading "−₦5,000" would be money going the wrong
 * way. One divergence from a drawn expression that cannot say the case.
 *
 * "Carried from {month}" NAMES THE CALENDAR PREDECESSOR, which is safe
 * rather than assumed: `carried_minor` is written once from the previous
 * month's pinned net, and `assertPreviousMonthIssued` refuses to issue a
 * month until `StatementMonth::previous` of it is issued — so the carry can
 * only ever have come from the month immediately before.
 */
export function summaryTiles(
  figures: {
    grossMinor: number
    gatewayFeeMinor: number
    commissionMinor: number
    netMinor: number
    carriedMinor: number
  },
  period: string,
  shortName: string
): SummaryTile[] {
  const carried: SummaryTile[] =
    figures.carriedMinor === 0
      ? []
      : [
          {
            label: `Carried from ${periodLabel(previousPeriod(period))}`,
            value: naira(figures.carriedMinor),
            tone: "var(--warn)",
          },
        ]

  return carried.concat([
    {
      label: `Collected for ${shortName}`,
      value: naira(figures.grossMinor),
      tone: "var(--txt)",
    },
    {
      label: "Gateway fees",
      value: naira(-figures.gatewayFeeMinor),
      tone: "var(--txt3)",
    },
    {
      label: "Qverse commission",
      value: naira(-figures.commissionMinor),
      tone: "var(--txt3)",
    },
    {
      label:
        figures.netMinor < 0 ? "Carried forward" : `Payable to ${shortName}`,
      value: naira(figures.netMinor),
      tone: figures.netMinor < 0 ? "var(--warn)" : "var(--accent)",
    },
  ])
}

/**
 * Whether this operator can only look.
 *
 * The canvas drives it from a demo actor switcher ("M. Ade · Support (view
 * only)", :232) which has no production counterpart; here it is what the
 * grants say. `settlements.read` alone is a reader — the two acts are
 * `settlements.issue` and `settlements.remit`, minted separately by B100 §3d
 * precisely so the two halves of a month end can be two people.
 *
 * NOT A FOUR-EYES CHECK. Whether THIS person may act on THIS statement is
 * the row's to answer and the server's to refuse — the read carries
 * `issuedByName` and never an actor id, so a client comparing them would be
 * wrong on a name collision, which is the case the rule exists for.
 */
export function viewOnly(can: (permission: string) => boolean): boolean {
  return !can("settlements.issue") && !can("settlements.remit")
}

/**
 * The estate revenue half of the tab — everything slices 1-4 shipped,
 * unchanged and now behind a tab.
 *
 * Internal: `SettlementsTab` below is what the drawer and the console route
 * mount, and it decides which half is on screen. Kept as its own component
 * rather than inlined into a branch because its hooks are revenue's — a
 * conditional around them would run the estate read while an operator was
 * reading one school's statements.
 */
function RevenueView({ from, to }: { from?: string; to?: string }) {
  const { can } = usePlatformPermissions()
  const [dismissed, setDismissed] = useState(false)
  // §C3's two controls over the by-school table. Both are view state and
  // neither reaches the read: the whole estate is already in hand.
  const [schoolQuery, setSchoolQuery] = useState("")
  const [showAllSchools, setShowAllSchools] = useState(false)

  // §B3. The option, and the two pickers behind "Custom" — which keep their
  // value while another option is selected, as the canvas's `S.rvFrom`/
  // `S.rvTo` do (:337).
  const [periodKey, setPeriodKey] = useState<RevenuePeriodKey>(DEFAULT_PERIOD)
  const [custom, setCustom] = useState<MonthRange>(defaultCustomRange)

  // §C4 / B102 §4. The slugs the last retry asked about. It OUTLIVES the
  // request on purpose: a school still unreachable and still in this list is
  // one that failed again, and §C4 words that row differently.
  const [retried, setRetried] = useState<string[]>([])

  const allowed = can(READ_PERMISSION)
  const rangeError =
    periodKey === "custom" ? customRangeError(custom.from, custom.to) : ""
  const picked = periodRange(periodKey, custom)
  // The props still win where they are given, as they did before the control
  // existed: the drawer passes none (InstitutionDrawer.tsx), so the control
  // is what picks the period in the app.
  const query = { from: from ?? picked.from, to: to ?? picked.to }

  // Not fetched at all without the grant: the request could only 403, and the
  // banner below says the same thing without spending the round trip. A
  // server refusal is still read, in case the session's list is stale.
  const { data: held, error } = useEstateRevenue(query, allowed)

  // B102 §4's narrowed re-read: the same months, `schools[]` cut to the
  // slugs that did not respond. The slugs are part of the query key
  // (platformSettlementKeys.revenue), so this caches BESIDE the estate read
  // rather than over it, and the estate read is never replaced by it —
  // `mergeRetriedSchools()` is the only thing that reads its answer.
  const retry = useEstateRevenue(
    { ...query, schools: retried },
    allowed && retried.length > 0
  )

  if ((!allowed || missingPermission(error) !== null) && !dismissed) {
    return (
      <MissingPermissionBanner
        permission={READ_PERMISSION}
        onDismiss={() => setDismissed(true)}
      />
    )
  }

  // Still out, or refused for some other reason. Nothing is drawn for either
  // — the canvas has no loading state here, and a KPI row of zeroes before
  // the answer arrives would be a claim about money nobody has checked.
  if (!held) return null

  const retryView: RetryView = {
    slugs: retried,
    inFlight: retry.isFetching === true,
  }
  const data =
    retried.length > 0 && retry.data !== undefined
      ? mergeRetriedSchools(held, retry.data)
      : held

  const unreachable = unreachableSchools(data)
  const incomplete = incompleteSchools(data)
  const { totals, bySource, months, outstanding } = data

  /** A different period is a different estate read, so a retry of the old
   * one's silent schools must not follow it: the slugs would narrow a read
   * for months nobody asked about. */
  function pickPeriod(key: RevenuePeriodKey) {
    setPeriodKey(key)
    setRetried([])
  }

  function pickCustom(next: MonthRange) {
    setCustom(next)
    setRetried([])
  }

  function onRetry() {
    if (retryView.inFlight || unreachable.length === 0) return

    const slugs = unreachable.map((school) => school.slug)
    const same =
      slugs.length === retried.length &&
      slugs.every((slug, index) => slug === retried[index])

    // The same slugs are the same query key, and a school that failed again
    // leaves exactly the same set. Setting state would change nothing and
    // react-query would hand back the cached silence, so the second press
    // asks again rather than redrawing the first answer.
    if (same) {
      void retry.refetch()

      return
    }

    setRetried(slugs)
  }

  /**
   * §B3's control row (:116-121) and, under it, the refusal §B3 puts
   * "under the pickers" (:123, which the canvas draws one strip lower).
   *
   * Drawn in BOTH branches below, as the canvas draws it outside its
   * `someOn` guard: an operator whose every school fell silent still has to
   * be able to ask for a different period.
   *
   * The period it NAMES is the answer's months and not the ones just asked
   * for, which is the reading the by-source subtitle already takes: the
   * canvas computes one `perName` for both places (:341) because it has no
   * server to lag behind.
   *
   * The canvas's own demo pill beside it (`downLabel`, "Preview: all
   * reachable", :121) is a canvas control for cycling the missing-school
   * fixtures, and is not lifted — nor is the flex spacer that pushes it
   * right.
   */
  const periodControl = (
    <>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 8,
          alignItems: "center",
        }}
      >
        <div
          style={{
            display: "flex",
            gap: 2,
            background: "var(--panel)",
            borderRadius: 10,
            padding: 3,
          }}
        >
          {REVENUE_PERIODS.map(([key, label]) => {
            const on = key === periodKey

            return (
              <button
                key={key}
                type="button"
                onClick={() => pickPeriod(key)}
                style={{
                  padding: "6px 11px",
                  borderRadius: 8,
                  fontSize: 12.5,
                  cursor: "pointer",
                  background: on ? "var(--card)" : "transparent",
                  boxShadow: on ? "var(--shadow-nav)" : "none",
                  color: on ? "var(--txt)" : "var(--txt3)",
                  fontWeight: on ? 600 : 500,
                  border: "none",
                  fontFamily: "inherit",
                }}
              >
                {label}
              </button>
            )
          })}
        </div>

        {periodKey === "custom" && (
          <div
            style={{
              display: "flex",
              gap: 6,
              alignItems: "center",
              fontSize: 12,
              color: "var(--txt3)",
            }}
          >
            <input
              type="month"
              value={custom.from}
              onChange={(event) =>
                pickCustom({ from: event.target.value, to: custom.to })
              }
              style={MONTH_PICKER}
            />
            to
            <input
              type="month"
              value={custom.to}
              onChange={(event) =>
                pickCustom({ from: custom.from, to: event.target.value })
              }
              style={MONTH_PICKER}
            />
          </div>
        )}

        <span style={{ fontSize: 12, color: "var(--txt3)" }}>
          {periodName(data.from, data.to)}
        </span>
      </div>

      {rangeError !== "" && (
        <div style={{ fontSize: 12.5, color: "var(--neg)" }}>{rangeError}</div>
      )}
    </>
  )

  // Null exactly when no school answered (estateRevenueSchema) — never zero.
  // Narrowed here rather than defaulted, which is also what admits the
  // all-missing state: `noneOn: upAll.length === 0` (:357).
  //
  // `months` is in the guard for the same reason the other three are, and it
  // is NOT defaulted to []: an empty `months` is a range nobody collected in,
  // which §C5 has words for, and a null `months` is a range nobody could be
  // asked about, which it does not.
  if (
    totals === null ||
    bySource === null ||
    months === null ||
    outstanding === null
  ) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        {periodControl}
        <div
          style={{
            background: "var(--card)",
            borderRadius: 18,
            boxShadow: "var(--shadow-card)",
            padding: 28,
            textAlign: "center",
            fontSize: 13.5,
            color: "var(--txt2)",
          }}
        >
          {allMissingSentence(unreachable.length, incomplete.length)}
        </div>
      </div>
    )
  }

  const kpis = revenueKpis(
    totals,
    bySource,
    outstanding,
    unreachable.length + incomplete.length
  )
  const sourceRows = bySourceRows(bySource)
  const allSchoolRows = schoolRows(data, retryView)
  const bounded = schoolTableBounded(data)
  const shownSchools = shownSchoolRows(
    allSchoolRows,
    bounded ? schoolQuery : "",
    showAllSchools
  )
  const bars = monthBars(months)
  const owing = outstandingRows(outstanding)
  const footer = truncationFooter(outstanding)

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {periodControl}

      {/* Unreachable first, then incomplete — §A2, "both strips show,
          unreachable first", which is also the canvas's own order (:123-125). */}
      {unreachable.length > 0 && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            background: "var(--warn-bg)",
            borderRadius: 14,
            padding: "11px 16px",
            fontSize: 13,
          }}
        >
          <span style={{ flex: 1, minWidth: 0 }}>
            {unreachableSentence(unreachable)}
          </span>

          {/* WIRED, at last: §A2's retry re-reads the unreachable slugs
              through the hook's `schools` query and `mergeRetriedSchools()`
              merges the answer into the read already on screen, so the strip
              re-counts (§C4, "Partial") without the narrowed read replacing
              the estate's figures. §C4's in-flight state is this same
              button, disabled and reworded, in the canvas's own tone
              (`retryTone`, :370). */}
          <button
            type="button"
            onClick={onRetry}
            disabled={retryView.inFlight}
            style={{
              color: retryView.inFlight ? "var(--txt4)" : "var(--accent)",
              fontWeight: 500,
              whiteSpace: "nowrap",
              /*
               * B106 §D3. The canvas changes only the tone while the retry
               * is out (`retryTone`, :370) and leaves the pointer, which
               * reads as a control that will answer a press it is going to
               * swallow. The default cursor is the honest one.
               */
              cursor: retryView.inFlight ? "default" : "pointer",
              background: "transparent",
              border: "none",
              padding: 0,
              fontSize: "inherit",
              fontFamily: "inherit",
            }}
          >
            {retryLabel(unreachable.length, retryView.inFlight)}
          </button>
        </div>
      )}

      {incomplete.length > 0 && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            background: "var(--panel)",
            border: "1px solid var(--line-strong)",
            borderRadius: 14,
            padding: "11px 16px",
            fontSize: 13,
          }}
        >
          <span style={{ flex: 1, minWidth: 0 }}>
            {incompleteSentence(incomplete)}
          </span>

          {/* Drawn as text, not a control: the canvas gives this one no
              handler (:125) and no Payments route exists to send an operator
              to. Reported as a gap rather than pointed at a guess. */}
          <span
            style={{
              color: "var(--accent)",
              fontWeight: 500,
              whiteSpace: "nowrap",
            }}
          >
            {incompleteLink(incomplete)}
          </span>
        </div>
      )}

      {/* The canvas's own grid rule, not a five-column one: with five tiles
          auto-fit wraps them differently at a drawer's width, and the rule is
          what was drawn (:127). */}
      <div
        style={{
          background: "var(--card)",
          borderRadius: 18,
          padding: 4,
          boxShadow: "var(--shadow-card)",
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
        }}
      >
        {kpis.map((kpi) => (
          <div
            key={kpi.label}
            style={{
              padding: "14px 16px",
              borderRight: "1px solid var(--line)",
            }}
          >
            <div style={{ fontSize: 12, color: "var(--txt3)" }}>
              {kpi.label}
            </div>
            <div
              style={{
                fontSize: 21,
                fontWeight: 600,
                letterSpacing: "-0.02em",
                marginTop: 5,
                color: kpi.tone,
              }}
            >
              {kpi.value}
            </div>
            <div style={{ fontSize: 11, color: "var(--txt4)", marginTop: 2 }}>
              {kpi.sub}
            </div>
          </div>
        ))}
      </div>

      {/* Two cards side by side, wrapping at a drawer's width (:130). The
          canvas draws by-school and by-month as two sections of the SECOND
          card, not as a third card of their own. */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 16,
          alignItems: "flex-start",
        }}
      >
        <div
          style={{
            flex: "1 1 380px",
            minWidth: 0,
            background: "var(--card)",
            borderRadius: 18,
            boxShadow: "var(--shadow-card)",
            padding: "16px 18px",
          }}
        >
          <div style={{ fontSize: 14, fontWeight: 600 }}>
            Qverse revenue by source
          </div>
          <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
            {bySourceSubtitle(data.from, data.to)}
          </div>

          {sourceRows.map((row, index) => (
            <Fragment key={`${row.label}-${index}`}>
              {row.divider && (
                <div
                  style={{
                    height: 1,
                    background: "var(--line-strong)",
                    margin: "8px 0 2px",
                  }}
                />
              )}
              <div
                style={{
                  padding: "10px 0",
                  borderBottom: "1px solid var(--line)",
                }}
              >
                <div style={{ display: "flex", gap: 10, fontSize: 12.5 }}>
                  <span style={{ flex: 1 }}>{row.label}</span>
                  <span
                    style={{
                      fontFamily: "'Geist Mono', monospace",
                      fontWeight: 600,
                      color: row.tone,
                    }}
                  >
                    {row.value}
                  </span>
                </div>
                <div
                  style={{
                    height: 6,
                    borderRadius: 99,
                    background: "var(--panel)",
                    marginTop: 6,
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      width: row.width,
                      height: "100%",
                      background: row.bar,
                    }}
                  />
                </div>
                <div
                  style={{ fontSize: 11, color: "var(--txt4)", marginTop: 4 }}
                >
                  {row.sub}
                </div>
              </div>
            </Fragment>
          ))}
        </div>

        <div
          style={{
            flex: "1 1 380px",
            minWidth: 0,
            background: "var(--card)",
            borderRadius: 18,
            boxShadow: "var(--shadow-card)",
            padding: "16px 18px",
          }}
        >
          <div style={{ fontSize: 14, fontWeight: 600 }}>By school</div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(0,1fr) 100px 100px 100px",
              columnGap: 10,
              padding: "12px 0 7px",
              borderBottom: "1px solid var(--line-strong)",
              fontSize: 10,
              letterSpacing: ".09em",
              color: "var(--txt4)",
              fontWeight: 600,
            }}
          >
            <div>SCHOOL</div>
            <div style={{ textAlign: "right" }}>QVERSE</div>
            <div style={{ textAlign: "right" }}>OWED</div>
            <div style={{ textAlign: "right" }}>REMITTED</div>
          </div>

          {/* §C3: the search appears once there are more than ten schools —
              under ten rows there is nothing to find. No `outline` on it:
              the console's focus ring is a sheet declaration and an inline
              one would defeat it (drawer/focus-ring.test.ts). */}
          {bounded && (
            <input
              value={schoolQuery}
              onChange={(event) => setSchoolQuery(event.target.value)}
              placeholder="Search schools"
              style={{
                width: "100%",
                marginTop: 10,
                background: "var(--panel)",
                border: "1px solid var(--line-strong)",
                borderRadius: 10,
                padding: "8px 10px",
                fontSize: 12.5,
                color: "var(--txt)",
              }}
            />
          )}

          {shownSchools.map((row) => (
            <div
              key={row.slug}
              style={{
                display: "grid",
                gridTemplateColumns: "minmax(0,1fr) 100px 100px 100px",
                columnGap: 10,
                padding: "9px 0",
                borderBottom: "1px solid var(--line)",
                fontSize: 12.5,
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {row.name}
                </div>
                {row.down !== "" && (
                  <div style={{ fontSize: 11, color: "var(--warn)" }}>
                    {row.down}
                  </div>
                )}
              </div>
              <div
                style={{
                  textAlign: "right",
                  fontFamily: "'Geist Mono', monospace",
                  color: row.revenueTone,
                }}
              >
                {row.revenue}
              </div>
              <div
                style={{
                  textAlign: "right",
                  fontFamily: "'Geist Mono', monospace",
                  color: "var(--warn)",
                }}
              >
                {row.owed}
              </div>
              <div
                style={{
                  textAlign: "right",
                  fontFamily: "'Geist Mono', monospace",
                  color: "var(--txt3)",
                }}
              >
                {row.remitted}
              </div>
            </div>
          ))}

          {/* A real button, not the canvas's clickable div: "buttons are real
              buttons to a keyboard" (bundle 65 #8). The UA's own chrome is
              reset so the drawing is still the canvas's (:141). */}
          {bounded && (
            <button
              type="button"
              onClick={() => setShowAllSchools(!showAllSchools)}
              style={{
                fontSize: 12.5,
                color: "var(--accent)",
                padding: "10px 0 0",
                cursor: "pointer",
                background: "transparent",
                border: "none",
                fontFamily: "inherit",
              }}
            >
              {showAllLabel(allSchoolRows.length, showAllSchools)}
            </button>
          )}

          <div style={{ fontSize: 14, fontWeight: 600, marginTop: 20 }}>
            By month
          </div>
          <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
            Money collected by month — before commission and gateway fees
          </div>

          {/* §C5. The card keeps its title and says what the empty range
              means, rather than standing over blank space. */}
          {bars.length === 0 && (
            <div
              style={{
                fontSize: 12.5,
                color: "var(--txt4)",
                padding: "10px 0",
              }}
            >
              No money collected in this period.
            </div>
          )}

          {bars.map((bar) => (
            <div
              key={bar.period}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "7px 0",
                fontSize: 12.5,
              }}
            >
              <span style={{ width: 76, color: "var(--txt3)" }}>
                {bar.label}
              </span>
              <div
                style={{
                  flex: 1,
                  height: 8,
                  borderRadius: 99,
                  background: "var(--panel)",
                  overflow: "hidden",
                }}
              >
                {/* §C1: "the bar grows left from a zero line". The direction
                    is the ruling's; WHERE the zero line sits on a track that
                    carries both signs is drawn nowhere, so the negative bar
                    is anchored to the track's far end and the mixed-sign
                    geometry is reported as a gap rather than guessed. */}
                <div
                  style={{
                    width: bar.width,
                    height: "100%",
                    background: bar.bar,
                    marginLeft: bar.negative ? "auto" : 0,
                  }}
                />
              </div>
              <span
                style={{
                  fontFamily: "'Geist Mono', monospace",
                  width: 96,
                  textAlign: "right",
                  color: bar.tone,
                }}
              >
                {bar.value}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* A card of its own, full width under the two (:147) — not a third
          column of the flex row above it. */}
      <div
        style={{
          background: "var(--card)",
          borderRadius: 18,
          boxShadow: "var(--shadow-card)",
          padding: "16px 18px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ fontSize: 14, fontWeight: 600 }}>
            Outstanding to Qverse
          </div>
          <span style={{ fontSize: 12, color: "var(--txt3)" }}>
            Unpaid balance on open Qverse-owned invoices
          </span>

          {/* SEAM: "Export revenue CSV" sits here, `margin-left:auto` (:148).
              §D3's block structure and B105.1 §3's uncapped, streamed export
              are its slice, not this one. */}
        </div>

        {/* The canvas's own empty line (:149). The card keeps its title and
            says what it found, rather than standing over blank space. */}
        {owing.length === 0 && (
          <div
            style={{
              fontSize: 12.5,
              color: "var(--txt4)",
              padding: "12px 0",
            }}
          >
            Nothing outstanding.
          </div>
        )}

        {owing.map((row) => (
          <div
            key={row.ref}
            style={{ padding: "9px 0", borderBottom: "1px solid var(--line)" }}
          >
            <div style={{ display: "flex", gap: 10, fontSize: 12.5 }}>
              <span
                style={{ flex: 1, minWidth: 0 }}
              >{`${row.student} · ${row.fee}`}</span>
              <span
                style={{
                  fontFamily: "'Geist Mono', monospace",
                  fontWeight: 600,
                  color: row.amountTone,
                }}
              >
                {row.amount}
              </span>
            </div>
            <div
              style={{
                display: "flex",
                gap: 8,
                alignItems: "center",
                marginTop: 3,
                fontSize: 11,
                color: "var(--txt4)",
              }}
            >
              <span>{row.school}</span>
              <span style={{ fontFamily: "'Geist Mono', monospace" }}>
                {row.ref}
              </span>
              <span
                style={{
                  fontFamily: "'Geist Mono', monospace",
                  fontSize: 9.5,
                  letterSpacing: ".06em",
                  padding: "2px 7px",
                  borderRadius: 999,
                  color: row.statusTone,
                  background: row.statusBackground,
                }}
              >
                {row.status}
              </span>
              <span style={{ marginLeft: "auto" }}>{row.due}</span>
            </div>
          </div>
        ))}

        {footer !== "" && (
          <div
            style={{
              fontSize: 11.5,
              color: "var(--txt3)",
              paddingTop: 10,
            }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * The month list — "Monthly statements" (Settlements.dc.html:54-59).
 *
 * Every month this school has, newest first, in the order the server put
 * them in: the read is a UNION of the months money was collected in, the
 * months that already have a row, and this one
 * (RemittanceStatementMonths::periods, rsorted). Nothing is re-sorted here,
 * for the same reason the by-month bars are not.
 */
function StatementsView({
  tenantId,
  schoolName,
  shortName,
}: {
  tenantId: number
  schoolName: string
  shortName: string
}) {
  const [period, setPeriod] = useState<string | null>(null)
  const { data, isPending, error } = useTenantStatements(tenantId)

  if (isPending) {
    return <StatementsNote>Loading…</StatementsNote>
  }

  if (error) {
    /*
     * THE SERVER'S OWN SENTENCE, VERBATIM — the rule every refusal in this
     * module follows, and the reason no copy for this state is written here.
     *
     * `settlementRefusal` narrows to the module's TYPED codes and answers
     * null for everything else — a 500, a dropped connection, a refusal from
     * elsewhere in the API — so `errorMessage` reads the sentence off any of
     * them, and RECOVERY_LINES.FAILED is the ruled line for the one case
     * that has no sentence at all (the same fallback OverviewTab:555 uses,
     * rather than a second wording for one idea). The typed path is still
     * worth taking: it is what a later slice switches on to say something
     * different per code.
     */
    return (
      <StatementsNote>
        {settlementRefusal(error)?.message ??
          errorMessage(error, RECOVERY_LINES.FAILED)}
      </StatementsNote>
    )
  }

  const months = Array.isArray(data) ? data : []

  /*
   * `Array.isArray`, NOT `data ?? []`, and the empty test below is not enough
   * on its own — this exact line put a white screen on production.
   *
   * The service was typed as returning a bare array while the endpoint answers
   * `{ months: [...] }`, and `apiClient.get<T>` asserts rather than parses. So
   * `data` was an OBJECT: `data.length` was `undefined`, `0 === undefined` was
   * false, this guard passed, and `months[0]!.period` threw
   * "Cannot read properties of undefined (reading 'period')".
   *
   * The service is fixed, so this is belt and braces — but it is the half that
   * degrades to a sentence instead of a crash when a payload changes shape
   * again, which is worth more here than being right once: the guard now tests
   * what is true of the FAILURE (not an array) rather than only what is true
   * of one success (length zero).
   */
  if (months.length === 0) {
    // `periods()` always includes the current month, so the shortest list the
    // server can answer is one row — this is reachable only when the read
    // answered nothing usable. Said rather than rendered as an empty card,
    // because a card with a heading and nothing under it reads as a failed
    // load.
    return <StatementsNote>No months to show yet.</StatementsNote>
  }

  const selected = period ?? months[0]!.period

  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 16,
        alignItems: "flex-start",
      }}
    >
      {/*
        THE LEFT COLUMN HOLDS TWO CARDS, which is how Settlements.dc.html draws
        it: the month list, and Settlement terms beneath it. It used to be one
        card wearing the column's own flex sizing, so a second card had nowhere
        to go that was not BESIDE the month list rather than below it. The
        sizing moves to the column; the card keeps only its own skin.
      */}
      <div
        style={{
          flex: "1 1 250px",
          minWidth: 230,
          maxWidth: 320,
          display: "flex",
          flexDirection: "column",
          gap: 16,
        }}
      >
        <div
          style={{
            background: "var(--card)",
            borderRadius: 18,
            boxShadow: "var(--shadow-card)",
            padding: 14,
          }}
        >
          <div
            style={{ fontSize: 14, fontWeight: 600, padding: "2px 4px 10px" }}
          >
            Monthly statements
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {months.map((month) => {
              const on = month.period === selected
              const tone = statusTone(month.statusLabel)

              return (
                <button
                  key={month.period}
                  type="button"
                  onClick={() => setPeriod(month.period)}
                  aria-current={on ? "true" : undefined}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    width: "100%",
                    textAlign: "left",
                    background: on ? "var(--accent-soft)" : "var(--panel)",
                    border: `1px solid ${on ? "var(--accent-brd)" : "transparent"}`,
                    borderRadius: 11,
                    padding: "9px 11px",
                    cursor: "pointer",
                    fontFamily: "inherit",
                    color: "var(--txt)",
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>
                      {periodLabel(month.period)}
                    </div>
                    <div
                      style={{
                        fontFamily: "'Geist Mono', monospace",
                        fontSize: 11,
                        color: "var(--txt3)",
                      }}
                    >
                      {periodNet(month.netMinor, shortName)}
                    </div>
                  </div>

                  <span
                    style={{
                      fontFamily: "'Geist Mono', monospace",
                      fontSize: 9,
                      letterSpacing: ".06em",
                      padding: "2px 7px",
                      borderRadius: 999,
                      color: tone.color,
                      background: tone.background,
                    }}
                  >
                    {month.statusLabel}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <SettlementTermsCard tenantId={tenantId} schoolShortName={shortName} />
      </div>

      <StatementPane
        tenantId={tenantId}
        period={selected}
        schoolName={schoolName}
        shortName={shortName}
      />
    </div>
  )
}

/** The card-shaped line this half says things in before it has a pane. */
function StatementsNote({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 18,
        boxShadow: "var(--shadow-card)",
        padding: 28,
        textAlign: "center",
        fontSize: 13.5,
        color: "var(--txt2)",
      }}
    >
      {children}
    </div>
  )
}

/**
 * The statement itself — its head (:79-86). The line table, the acts and the
 * terms card are the sub-slices after this one.
 *
 * NO REFERENCE ON A DRAFT, and none is composed here. The canvas builds one
 * client-side (`"RS-" + short + "-" + per.replace("-","")`, :291) out of the
 * NORMALISED short name, which is a different string from the readable one
 * this surface holds, and `RemittanceStatement::referenceFor` is the one
 * definition of it. A second composition would disagree with the server the
 * first time a school's short name had a space in it. So an unissued month
 * says what it is and no more; exposing the next reference is the server's
 * to do, and is raised.
 */
function StatementPane({
  tenantId,
  period,
  schoolName,
  shortName,
}: {
  tenantId: number
  period: string
  schoolName: string
  shortName: string
}) {
  const { can } = usePlatformPermissions()
  const { data, isPending, error } = useTenantStatement(tenantId, period)

  if (isPending) return <StatementsNote>Loading…</StatementsNote>

  if (error) {
    return (
      <StatementsNote>
        {settlementRefusal(error)?.message ??
          errorMessage(error, RECOVERY_LINES.FAILED)}
      </StatementsNote>
    )
  }

  if (!data) return <StatementsNote>Loading…</StatementsNote>

  const tone = statusTone(data.statusLabel)
  const tiles = summaryTiles(data.figures, data.period, shortName)

  return (
    <div
      style={{
        flex: "999 1 520px",
        minWidth: 0,
        background: "var(--card)",
        borderRadius: 18,
        boxShadow: "var(--shadow-card)",
        padding: "20px 22px",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 12, color: "var(--txt3)" }}>
            {/*
                B106 §B2. A draft has no reference and does not invent one —
                the next one comes from the issue preview and is shown in
                the confirmation, not here. What it does say is WHAT IT IS:
                "Remittance statement" alone read as a statement whose
                reference had failed to load.
              */}
            {data.reference === null
              ? "Remittance statement · draft"
              : `Remittance statement · ${data.reference}`}
          </div>
          <div
            style={{
              fontSize: 20,
              fontWeight: 600,
              letterSpacing: "-0.015em",
              marginTop: 3,
            }}
          >
            {`${periodLabel(data.period)} · ${schoolName}`}
          </div>
          <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 3 }}>
            {statementSubtitle(data, shortName)}
          </div>
        </div>

        <span
          style={{
            marginLeft: "auto",
            fontFamily: "'Geist Mono', monospace",
            fontSize: 9.5,
            letterSpacing: ".07em",
            padding: "4px 10px",
            borderRadius: 999,
            color: tone.color,
            background: tone.background,
          }}
        >
          {data.statusLabel}
        </span>
      </div>

      {viewOnly(can) && (
        <div
          style={{
            background: "var(--panel)",
            borderRadius: 10,
            padding: "8px 12px",
            marginTop: 12,
            fontSize: 12,
            color: "var(--txt2)",
          }}
        >
          {/* :83's banner. The canvas also has a TOAST of the same sentence
              WITH a full stop (:221); one wording ships, and this is the one
              drawn where it is being drawn. */}
          View only — your role can&apos;t make changes here
        </div>
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
          gap: 8,
          marginTop: 16,
        }}
      >
        {tiles.map((tile) => (
          <div
            key={tile.label}
            style={{
              background: "var(--panel)",
              borderRadius: 12,
              padding: "11px 13px",
            }}
          >
            <div style={{ fontSize: 11.5, color: "var(--txt3)" }}>
              {tile.label}
            </div>
            <div
              style={{
                fontFamily: "'Geist Mono', monospace",
                fontSize: 16,
                fontWeight: 600,
                marginTop: 4,
                color: tile.tone,
              }}
            >
              {tile.value}
            </div>
          </div>
        ))}
      </div>

      <StatementLines
        tenantId={tenantId}
        lines={data.lines}
        shortName={shortName}
      />

      <StatementActions
        tenantId={tenantId}
        statement={data}
        shortName={shortName}
      />
    </div>
  )
}

/** The seven columns, in the drawn order and widths (:89). */
export const LINE_COLUMNS: ReadonlyArray<readonly [string, string, boolean]> = [
  ["STUDENT · PAYMENT", "minmax(0,1.3fr)", false],
  ["FEE · CATEGORY", "minmax(0,1.1fr)", false],
  ["PAYMENT", "92px", true],
  ["GATEWAY", "74px", true],
  ["RATE", "54px", true],
  ["COMM.", "78px", true],
  ["TO SCHOOL", "96px", true],
]

const LINE_GRID = LINE_COLUMNS.map(([, width]) => width).join(" ")

/**
 * Who paid — "A. Bello · U/2026/001" (:298).
 *
 * BOTH HALVES ARE NULLABLE and the sentence for a missing name is already
 * the estate's: `PayerLabel::UNNAMED` is "Name not recorded", used wherever
 * a payment has no person behind it. Composing a second wording here would
 * put two answers to one question on two surfaces reading one row.
 */
export function payerLine(
  payerName: string | null,
  matricNumber: string | null
): string {
  const name = (payerName ?? "").trim()
  const matric = (matricNumber ?? "").trim()

  if (name === "") {
    return matric === "" ? "Name not recorded" : `Name not recorded · ${matric}`
  }

  return matric === "" ? name : `${name} · ${matric}`
}

/** "PAY-9001 → INV-2201" (:298). */
export function paymentTrail(
  paymentReference: string,
  invoiceNumber: string
): string {
  return `${paymentReference} → ${invoiceNumber}`
}

/**
 * The commission rate — "2.5%", "2.55%", "10%" (:296).
 *
 * THE SERVER'S FORM, NOT THE CANVAS'S. The canvas writes
 * `toFixed(bps % 100 ? 2 : 0)`, which renders 250 as "2.50%";
 * `FeeCommission::asPercentage` renders it "2.5%" and says why in its own
 * tests — it "trims to the shortest exact form … which is why basis points
 * and not a decimal percentage are what is stored". That formatter is what
 * the Fees & contract surface shows an operator when they SET the rate, so
 * a statement line spelling the same rate differently would read as a
 * different rate.
 *
 * A hundredth of a per cent is one basis point, so nothing is lost: 255
 * still needs its two decimals and keeps them.
 */
export function commissionRate(bps: number): string {
  return `${Number((bps / 100).toFixed(2))}%`
}

/**
 * The gateway cell — "on payer", a deduction, or nothing (:298).
 *
 * `payerBoreCharge` wins over the figure: on Global Pay a payer can carry
 * the fee for one payment whatever the school's terms say, and such a line
 * has nothing deducted.
 */
export function gatewayCell(line: {
  payerBoreCharge?: boolean
  gatewayFeeMinor: number
}): string {
  if (line.payerBoreCharge === true) return "on payer"

  return line.gatewayFeeMinor === 0 ? "—" : naira(-line.gatewayFeeMinor)
}

/** The commission cell — a deduction, or an em dash when there is none (:296). */
export function commissionCell(commissionMinor: number): string {
  return commissionMinor === 0 ? "—" : naira(-commissionMinor)
}

/**
 * The sub-line under the fee (:297), or null when the line needs none.
 *
 * TWO CASES, in the canvas's own order:
 *  - a SPLIT fee says whose share the figure is;
 *  - a part payment says what invoice it is part of.
 *
 * `revenueOwner` IS UPPERCASE. R3 names this exact comparison: the canvas
 * writes `l.i.owner === "split"` and the server serves 'SPLIT'
 * (FeeOwnership.php:77). A carried-across lowercase literal matches nothing
 * and the sub-line simply never appears — nothing throws, nothing logs, and
 * a school reading its statement cannot tell why its share is unexplained.
 *
 * AND THE PERCENTAGE IS THE OTHER SIDE OF THE SERVER'S. The canvas prints
 * `l.i.schoolShare`, the SCHOOL's cut; the server emits `qverseSplitPct`,
 * QVERSE's (RemittanceStatementLines.php:508). Printing the server's number
 * under the canvas's label would tell a school it keeps 30% of a fee it
 * keeps 70% of. The canvas's own fallback of 70 is the school's, so it
 * stands as written when the server says nothing.
 */
export function shareNote(
  line: {
    revenueOwner: string
    qverseSplitPct: number | null
    invoiceAmountMinor: number
    paidMinor: number
  },
  shortName: string
): string | null {
  if (line.revenueOwner === "SPLIT") {
    const schoolPct =
      line.qverseSplitPct === null ? 70 : 100 - line.qverseSplitPct

    return `${shortName}'s ${schoolPct}% share of a ${naira(line.paidMinor)} payment`
  }

  if (
    line.invoiceAmountMinor !== 0 &&
    line.invoiceAmountMinor !== line.paidMinor
  ) {
    return `of a ${naira(line.invoiceAmountMinor)} invoice`
  }

  return null
}

/**
 * The fee cell's own name (:298) — "Refund · Tuition" on a reversal.
 *
 * `feeName` is NULLABLE: a fee deleted after its payment was taken leaves
 * the join with nothing to say, and the line still renders.
 */
export function feeCell(line: {
  feeName: string | null
  refund?: boolean
}): string {
  const name = line.feeName ?? "Fee no longer on the schedule"

  return line.refund === true ? `Refund · ${name}` : name
}

/**
 * The month's lines — "Collected by Qverse for {short}" (:88-92).
 *
 * ONE LINE IS ONE PAYMENT, which is why an invoice paid in instalments
 * appears once per instalment. The figures are the server's — pinned at
 * issue on an issued month, computed live on a draft — and nothing here
 * re-derives any of them. The canvas's own pricing pass (`lineOf`,
 * `shareOf`, `bpsOf`, round-half-even) exists because a canvas has no
 * backend; lifting it would be a second implementation of money arithmetic.
 *
 * HORIZONTAL SCROLL IS THE DRAWN BEHAVIOUR, not a fallback: seven columns
 * at a 720px floor inside `overflow-x: auto` (:89). The drawer is narrow,
 * and the alternative is a table that lies about its figures by truncating
 * them.
 */
function StatementLines({
  tenantId,
  lines,
  shortName,
}: {
  tenantId: number
  lines: SettlementLine[]
  shortName: string
}) {
  const { can } = usePlatformPermissions()
  const refund = useRecordStatementRefund()

  /*
   * `rfFor` / `rfAmt` / `rfErr` — the canvas's own three (:316-322).
   * Keyed by PAYMENT ID and not by invoice number: one invoice paid in
   * instalments is several payments and several lines, and the canvas's
   * `l.i.ref` key would open the panel on all of them at once.
   */
  const [rfFor, setRfFor] = useState<number | null>(null)
  const [rfAmt, setRfAmt] = useState("")
  const [rfErr, setRfErr] = useState("")

  const subject =
    rfFor === null
      ? null
      : (lines.find(
          (line) => line.paymentId === rfFor && line.refund !== true
        ) ?? null)

  function open(line: SettlementLine) {
    setRfFor(line.paymentId)
    setRfAmt(refundPrefill(line.schoolShareMinor))
    setRfErr("")
  }

  function record() {
    if (subject === null) return

    const said = refundGuard(rfAmt, subject.paidMinor)

    if (said !== "") {
      setRfErr(said)
      return
    }

    refund.mutate(
      {
        tenantId,
        paymentId: subject.paymentId,
        payload: { amountMinor: koboFromNaira(rfAmt) },
      },
      {
        onSuccess: () => {
          setRfFor(null)
          setRfAmt("")
        },
        /*
         * THE SERVER'S SENTENCE, VERBATIM. Four of the five refusals here
         * are composed for the operator server-side — the two the client
         * cannot know among them — and this module renders those rather
         * than wording its own. They arrive on two different statuses (403
         * for the four-eyes bar, 409 for the writer's four), which is why
         * this branches on the code and not on the status.
         */
        onError: (error: unknown) =>
          setRfErr(
            settlementRefusal(error)?.message ??
              errorMessage(error, RECOVERY_LINES.FAILED)
          ),
      }
    )
  }

  return (
    <>
      <div style={{ fontSize: 13, fontWeight: 600, marginTop: 18 }}>
        {`Collected by Qverse for ${shortName}`}
      </div>

      <div style={{ overflowX: "auto" }}>
        <div style={{ minWidth: 720 }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: LINE_GRID,
              columnGap: 10,
              padding: "10px 2px 7px",
              borderBottom: "1px solid var(--line-strong)",
              fontSize: 10,
              letterSpacing: ".09em",
              color: "var(--txt4)",
              fontWeight: 600,
            }}
          >
            {LINE_COLUMNS.map(([label, , right]) => (
              <div
                key={label}
                style={right ? { textAlign: "right" } : undefined}
              >
                {label}
              </div>
            ))}
          </div>

          {lines.length === 0 && (
            <div
              style={{
                fontSize: 12.5,
                color: "var(--txt4)",
                padding: "14px 2px",
              }}
            >
              No school fees were collected in this month.
            </div>
          )}

          {lines.map((line) => {
            const note = shareNote(line, shortName)

            return (
              <div
                key={`${line.paymentId}-${line.refund === true ? "r" : "p"}`}
                style={{
                  display: "grid",
                  gridTemplateColumns: LINE_GRID,
                  columnGap: 10,
                  alignItems: "center",
                  padding: "8px 2px",
                  borderBottom: "1px solid var(--line)",
                  fontSize: 12.5,
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {payerLine(line.payerName, line.matricNumber)}
                  </div>
                  <div
                    style={{
                      fontFamily: "'Geist Mono', monospace",
                      fontSize: 10.5,
                      color: "var(--txt4)",
                    }}
                  >
                    {`${paymentTrail(line.paymentReference, line.invoiceNumber)} · ${dayYearWat(line.eventAt)}`}
                  </div>

                  {/* The server composes this whole sentence and it is
                      rendered verbatim — "Late · paid …, after … was
                      issued", or one of the two re-pricing notes. Three
                      readings of one field, none of them this surface's to
                      word. */}
                  {line.late !== null && (
                    <div style={{ fontSize: 10.5, color: "var(--warn)" }}>
                      {line.late}
                    </div>
                  )}
                </div>

                <div style={{ minWidth: 0 }}>
                  <div>{feeCell(line)}</div>
                  <div
                    style={{
                      fontFamily: "'Geist Mono', monospace",
                      fontSize: 10,
                      color: "var(--txt4)",
                    }}
                  >
                    {line.settlementCategory ?? "—"}
                  </div>
                  {note !== null && (
                    <div style={{ fontSize: 10.5, color: "var(--txt3)" }}>
                      {note}
                    </div>
                  )}

                  {/* :99 — inside the fee cell, `--neg`, 10.5px. */}
                  {canRecordRefund(line, can) && (
                    <button
                      type="button"
                      onClick={() => open(line)}
                      /* ONE OF THESE PER LINE, all reading "Record
                         refund" — so the accessible name names the
                         payment. Without it a screen reader hears the
                         same button N times with nothing to tell them
                         apart, and the panel's own submit makes N+1. */
                      aria-label={`Record refund · ${line.paymentReference}`}
                      style={{
                        fontSize: 10.5,
                        color: "var(--neg)",
                        cursor: "pointer",
                        background: "transparent",
                        border: "none",
                        padding: 0,
                        fontFamily: "inherit",
                      }}
                    >
                      Record refund
                    </button>
                  )}
                </div>

                <div
                  style={{
                    textAlign: "right",
                    fontFamily: "'Geist Mono', monospace",
                  }}
                >
                  {naira(line.schoolShareMinor)}
                </div>
                <div
                  style={{
                    textAlign: "right",
                    fontFamily: "'Geist Mono', monospace",
                    color: "var(--txt3)",
                  }}
                >
                  {gatewayCell(line)}
                </div>
                <div
                  style={{
                    textAlign: "right",
                    fontFamily: "'Geist Mono', monospace",
                    color: "var(--txt3)",
                  }}
                >
                  {commissionRate(line.commissionBps)}
                </div>
                <div
                  style={{
                    textAlign: "right",
                    fontFamily: "'Geist Mono', monospace",
                    color: "var(--txt3)",
                  }}
                >
                  {commissionCell(line.commissionMinor)}
                </div>
                <div
                  style={{
                    textAlign: "right",
                    fontFamily: "'Geist Mono', monospace",
                    fontWeight: 600,
                  }}
                >
                  {naira(line.netMinor)}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* :100 — the refund panel, which sits between the lines and the
          explainer exactly as drawn, and is `--panel` rather than the void
          dialog's `--neg-bg`: this records something that already happened
          outside Qverse, where voiding undoes something Qverse did. */}
      {subject !== null && (
        <div
          style={{
            background: "var(--panel)",
            borderRadius: 12,
            padding: "12px 14px",
            marginTop: 12,
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 600 }}>Record refund</div>
          <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
            {refundSubject(subject, shortName)}
          </div>

          {/* The ruled explainer, verbatim — it is the only statement of
              what this act does and does not do. */}
          <div
            style={{
              fontSize: 11.5,
              color: "var(--txt3)",
              marginTop: 6,
              lineHeight: 1.5,
            }}
          >
            This is a record only — pay the student back outside Qverse. It goes
            on the next open statement as a negative line, netting this
            payment&apos;s fixed figures in proportion to the amount.
          </div>

          <div
            style={{
              display: "flex",
              gap: 8,
              marginTop: 10,
              alignItems: "center",
              flexWrap: "wrap",
            }}
          >
            <span style={{ fontSize: 12.5, color: "var(--txt3)" }}>
              Amount refunded ₦
            </span>
            <input
              value={rfAmt}
              onChange={(event) => {
                setRfAmt(refundDigits(event.target.value))
                setRfErr("")
              }}
              aria-label="Amount refunded in naira"
              style={{
                width: 130,
                background: "var(--card)",
                border: "1px solid var(--line-strong)",
                borderRadius: 9,
                padding: "7px 9px",
                fontFamily: "'Geist Mono', monospace",
                fontSize: 12.5,
                color: "var(--txt)",
              }}
            />
            <button
              type="button"
              onClick={() => {
                setRfFor(null)
                setRfErr("")
              }}
              style={{
                fontSize: 12.5,
                color: "var(--txt2)",
                padding: "7px 10px",
                cursor: "pointer",
                background: "transparent",
                border: "none",
                fontFamily: "inherit",
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={record}
              disabled={refund.isPending}
              style={{
                background: "var(--neg)",
                color: "#fff",
                fontSize: 12.5,
                fontWeight: 500,
                padding: "8px 14px",
                borderRadius: 9,
                cursor: refund.isPending ? "default" : "pointer",
                border: "none",
                fontFamily: "inherit",
              }}
            >
              Record refund
            </button>
          </div>

          {rfErr !== "" && (
            <div style={{ fontSize: 12, color: "var(--neg)", marginTop: 8 }}>
              {rfErr}
            </div>
          )}
        </div>
      )}

      {/* :97 verbatim. It is the only place the whole arrangement is
          explained to the person reading the statement, and every clause in
          it is a rule shipped elsewhere in this module. */}
      <div
        style={{
          fontSize: 11.5,
          color: "var(--txt4)",
          marginTop: 14,
          lineHeight: 1.55,
        }}
      >
        {`Each line is one payment, on the statement for the month it was accepted, so an invoice paid in instalments appears once per instalment. A payment that lands after its month was issued goes on the next open statement, marked "Late". A fee owned by the school but collected by Qverse is remitted less the gateway fee (when ${shortName} bears it) and that fee's commission. For a split fee, the line is ${shortName}'s share, and the gateway fee and commission come off that share; the rest is Qverse's and appears in Qverse revenue. Waivers and discount codes reduce what the student paid, so the school bears its own waivers. Qverse-owned fees, like the access fee, never appear on a school's statement.`}
      </div>
    </>
  )
}

/**
 * What the month's CSV is called — `StatementCsv::filenameFor`, which is one
 * line: the reference, or "statement" when there is not one yet.
 *
 * Mirrored rather than read off the response. The server sets it on
 * `Content-Disposition`, but the client asks for a Blob and never sees the
 * headers — and a bearer token is why a plain `<a href>` cannot be used in
 * the first place. One line of rule, with a test, is the cheaper of the two
 * wrongs.
 */
export function statementCsvName(reference: string | null): string {
  return `${reference ?? "statement"}.csv`
}

/**
 * The primary act a month is waiting for, or null when it waits for none.
 *
 * The canvas's `actLabel`/`actOn` (:317), less the branch it cannot reach
 * here. Three states need nothing:
 *  - a month already remitted,
 *  - a month that closed with nothing to remit (`net <= 0` at issue, which
 *    the server reads as CLOSED and `markRemitted` refuses outright),
 *  - a reader, who may not act at all.
 *
 * "RE-ISSUE AS {ref}" IS NOT DRAWN HERE and the act is the same POST. After
 * a withdrawal the month reads DRAFT with a null reference and the server
 * exposes no next one, so the drawn label cannot be composed without
 * duplicating `RemittanceStatement::referenceFor` — the same reason the
 * pane's eyebrow says only "Remittance statement" on a draft. The button
 * still issues; only its wording is poorer, and the fix is one field on the
 * read.
 */
export function primaryAct(
  statement: {
    pinned: boolean
    remittedAt: string | null
    figures: { netMinor: number }
  },
  canAct: boolean
): "issue" | "remit" | null {
  if (!canAct) return null

  if (!statement.pinned) return "issue"

  if (statement.remittedAt !== null) return null

  // A month that owes nothing has no transfer to record, and the server
  // refuses `markRemitted` on it — so the button would be a dead end.
  return statement.figures.netMinor > 0 ? "remit" : null
}

export const ACT_LABELS = {
  issue: "Issue statement",
  remit: "Mark remitted",
} as const

/**
 * The pane's foot — the bank-transfer reference, the refusal line, and the
 * action bar (:98, :101-108).
 *
 * THREE OF THE SIX DRAWN CONTROLS ARE NOT HERE, each for a reason that is
 * not a choice:
 *  - "Open statement" (:103) points at a renderer with no route. The
 *    document exists server-side, 1,207 lines and fully tested, and nothing
 *    serves it.
 *  - "Void statement" (:107) has its endpoint and its hook, and its drawn
 *    HISTORY line (:100) cannot be rendered: both server reads scope to the
 *    standing statement, so no withdrawn row's reference, reason or author
 *    ever reaches the client. Shipping the act without the history would
 *    leave an operator unable to see what they had done.
 *  - "Record refund" (:92) has no web data layer and no field saying
 *    whether a payment has already been refunded.
 *
 * NO CONFIRM BEAT, and that is the ruling rather than an omission. The
 * consequential-action list (README:70-74) enumerates suspend, resume,
 * archive, offboard, delete role and delete report, each with its own ruled
 * wording; statements are not among them and the canvas draws no dialog.
 * Inventing one would put words on screen that nobody wrote. Flagged to
 * Design rather than improvised.
 */
function StatementActions({
  tenantId,
  statement,
  shortName,
}: {
  tenantId: number
  statement: SettlementStatement
  shortName: string
}) {
  const { can } = usePlatformPermissions()
  const [reference, setReference] = useState("")
  const [refusal, setRefusal] = useState<string | null>(null)
  const [voiding, setVoiding] = useState(false)
  const [voidReason, setVoidReason] = useState("")

  const issue = useIssueStatement()
  const remit = useRecordRemittance()
  const csv = useStatementCsv()
  const withdraw = useWithdrawStatement()
  const document_ = useStatementDocument()

  const act = primaryAct(statement, !viewOnly(can))
  const working = issue.isPending || remit.isPending
  const withdrawable = canWithdraw(statement, !viewOnly(can))

  const say = (error: unknown) =>
    setRefusal(
      settlementRefusal(error)?.message ??
        errorMessage(error, RECOVERY_LINES.FAILED)
    )

  function run() {
    setRefusal(null)

    if (act === "issue") {
      issue.mutate({ tenantId, period: statement.period }, { onError: say })
      return
    }

    remit.mutate(
      {
        tenantId,
        period: statement.period,
        payload: { reference: reference.trim() },
      },
      { onError: say }
    )
  }

  function voidIt() {
    setRefusal(null)

    withdraw.mutate(
      {
        tenantId,
        period: statement.period,
        payload: { reason: voidReason.trim() },
      },
      {
        onSuccess: () => {
          setVoiding(false)
          setVoidReason("")
        },
        onError: say,
      }
    )
  }

  /**
   * Open the statement in a new tab (B106 §B4).
   *
   * A BLOB URL AND NOT A LINK, because the API needs the bearer and an
   * `<a href>` carries no headers — the same reason the CSV comes through
   * the client. The tab is opened BEFORE the request so the browser sees it
   * as a direct result of the press; opening one after an await is what
   * pop-up blockers stop.
   */
  function openDocument() {
    setRefusal(null)

    const tab = window.open("", "_blank")

    document_.mutate(
      { tenantId, period: statement.period },
      {
        onSuccess: (html) => {
          if (tab === null) return

          tab.document.open()
          tab.document.write(html)
          tab.document.close()
        },
        onError: (error) => {
          tab?.close()
          say(error)
        },
      }
    )
  }

  function download() {
    setRefusal(null)

    csv.mutate(
      { tenantId, period: statement.period },
      {
        onSuccess: (blob) => {
          const url = URL.createObjectURL(blob)
          const link = document.createElement("a")

          link.href = url
          link.download = statementCsvName(statement.reference)
          link.click()

          URL.revokeObjectURL(url)
        },
        onError: say,
      }
    )
  }

  return (
    <>
      {act === "remit" && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            marginTop: 14,
            flexWrap: "wrap",
          }}
        >
          <span style={{ fontSize: 12.5, color: "var(--txt3)" }}>
            Bank transfer reference
          </span>
          <input
            value={reference}
            onChange={(event) => setReference(event.target.value)}
            placeholder="e.g. ZEN-TRF-88213"
            aria-label="Bank transfer reference"
            style={{
              width: 200,
              background: "var(--panel)",
              border: "1px solid var(--line-strong)",
              borderRadius: 10,
              padding: "8px 10px",
              fontFamily: "'Geist Mono', monospace",
              fontSize: 12.5,
              color: "var(--txt)",
            }}
          />
        </div>
      )}

      {/*
          :99's panel. The drawn sentence runs "The statement is kept,
          marked VOID, and {short}'s bursary is emailed that it's
          withdrawn. The month goes back to draft and can be re-issued as
          {reRef}. Nothing has been paid out, so no money moves."

          THE `{reRef}` CLAUSE IS NOT HERE and the sentence stops at "can be
          re-issued". B106 §B2 puts the next reference on an issue preview
          that does not exist, and composing one client-side would duplicate
          `referenceFor` out of the normalised short name — the same reason
          the draft header says "· draft" rather than a number. Everything
          else in the sentence is true and shipped: the row is kept, the
          mail is queued, and the month returns to draft by absence.
      */}
      {voiding && (
        <div
          style={{
            background: "var(--neg-bg)",
            borderRadius: 12,
            padding: "12px 14px",
            marginTop: 14,
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 600, color: "var(--neg)" }}>
            {statement.reference === null
              ? "Void this statement?"
              : `Void ${statement.reference}?`}
          </div>
          <div
            style={{
              fontSize: 12,
              color: "var(--txt2)",
              marginTop: 3,
              lineHeight: 1.5,
            }}
          >
            {`The statement is kept, marked VOID, and ${shortName}'s bursary is emailed that it's withdrawn. The month goes back to draft and can be re-issued. Nothing has been paid out, so no money moves.`}
          </div>

          <div
            style={{
              display: "flex",
              gap: 8,
              marginTop: 10,
              flexWrap: "wrap",
            }}
          >
            <input
              value={voidReason}
              onChange={(event) => setVoidReason(event.target.value)}
              placeholder="Reason — e.g. wrong account selected"
              aria-label="Reason for voiding"
              style={{
                flex: 1,
                minWidth: 200,
                background: "var(--card)",
                border: "1px solid var(--line-strong)",
                borderRadius: 9,
                padding: "8px 10px",
                fontSize: 12.5,
                color: "var(--txt)",
              }}
            />
            <button
              type="button"
              onClick={() => {
                setVoiding(false)
                setRefusal(null)
              }}
              style={{
                fontSize: 12.5,
                color: "var(--txt2)",
                padding: "8px 10px",
                cursor: "pointer",
                background: "transparent",
                border: "none",
                fontFamily: "inherit",
              }}
            >
              Keep it
            </button>
            <button
              type="button"
              onClick={voidIt}
              disabled={withdraw.isPending}
              style={{
                background: "var(--neg)",
                color: "#fff",
                fontSize: 12.5,
                fontWeight: 500,
                padding: "8px 14px",
                borderRadius: 9,
                cursor: withdraw.isPending ? "default" : "pointer",
                border: "none",
                fontFamily: "inherit",
              }}
            >
              Void statement
            </button>
          </div>
        </div>
      )}

      {/*
          :100 — the months this one has already had and lost. The only
          place the word VOID appears at all (B106 §A2): a month row shows
          its STANDING statement, or DRAFT.
      */}
      {statement.withdrawn.length > 0 && (
        <div
          style={{
            fontSize: 11.5,
            color: "var(--txt4)",
            marginTop: 10,
            lineHeight: 1.5,
          }}
        >
          {statement.withdrawn.map(withdrawalLine).join("  ·  ")}
        </div>
      )}

      {refusal !== null && (
        <div style={{ fontSize: 12, color: "var(--neg)", marginTop: 8 }}>
          {refusal}
        </div>
      )}

      <div
        style={{
          display: "flex",
          gap: 8,
          marginTop: 16,
          paddingTop: 14,
          borderTop: "1px solid var(--line)",
          flexWrap: "wrap",
          alignItems: "center",
        }}
      >
        {/* :103. Opens the document route in a tab — print and save-as-PDF
            are the browser's own, from the toolbar the document carries. */}
        {statement.pinned && (
          <button
            type="button"
            onClick={openDocument}
            disabled={document_.isPending}
            style={{
              fontSize: 12.5,
              color: "var(--txt2)",
              background: "transparent",
              border: "1px solid var(--line-strong)",
              borderRadius: 10,
              padding: "9px 13px",
              cursor: document_.isPending ? "default" : "pointer",
              whiteSpace: "nowrap",
              fontFamily: "inherit",
            }}
          >
            {document_.isPending ? "Opening…" : "Open statement"}
          </button>
        )}

        <button
          type="button"
          onClick={download}
          disabled={csv.isPending}
          style={{
            fontSize: 12.5,
            color: "var(--txt2)",
            background: "transparent",
            border: "1px solid var(--line-strong)",
            borderRadius: 10,
            padding: "9px 13px",
            cursor: "pointer",
            whiteSpace: "nowrap",
            fontFamily: "inherit",
          }}
        >
          {csv.isPending ? "Downloading…" : "Download CSV"}
        </button>

        {/* The server composes the whole history sentence and it is
            rendered verbatim — issued / remitted / closed, with who and
            when. `StatementAuditSentence` exists so the card, the list and
            the document cannot each word it differently. */}
        {statement.auditSentence !== null && (
          <span style={{ fontSize: 11.5, color: "var(--txt4)" }}>
            {statement.auditSentence}
          </span>
        )}

        {withdrawable && !voiding && (
          <button
            type="button"
            onClick={() => {
              setVoiding(true)
              setRefusal(null)
            }}
            style={{
              marginLeft: "auto",
              fontSize: 12.5,
              color: "var(--neg)",
              background: "transparent",
              border: "1px solid var(--line-strong)",
              borderRadius: 10,
              padding: "9px 13px",
              cursor: "pointer",
              whiteSpace: "nowrap",
              fontFamily: "inherit",
            }}
          >
            Void statement
          </button>
        )}

        {act !== null && !voiding && (
          <button
            type="button"
            onClick={run}
            disabled={working}
            style={{
              marginLeft: "auto",
              background: "var(--accent)",
              color: "#fff",
              fontSize: 13,
              fontWeight: 500,
              padding: "10px 16px",
              borderRadius: 10,
              cursor: "pointer",
              whiteSpace: "nowrap",
              border: "none",
              fontFamily: "inherit",
            }}
          >
            {working ? "Working…" : ACT_LABELS[act]}
          </button>
        )}
      </div>

      {/* A month issued and owing nothing has no transfer to record, so the
          bar carries no act at all. The status pill above already says
          CLOSED; this is why the button is absent rather than disabled. */}
      {act === null && statement.pinned && statement.remittedAt === null && (
        <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 8 }}>
          {`Nothing to remit to ${shortName} for this month.`}
        </div>
      )}
    </>
  )
}

/**
 * One line of a month's withdrawal history (:100).
 *
 * "RS-KASU-202610 VOID · 4 Nov 2026 by K. Okafor — wrong account selected ·
 * withdrawal emailed to bursary@kasu.edu.ng"
 *
 * EVERY SEGMENT IS DROPPED RATHER THAN LEFT EMPTY, as the waiver sub-line
 * is: these rows are old by definition and the columns behind them were
 * added at different times, so a row from before one of them should read
 * short rather than read broken.
 *
 * The VOID chip is the only place that word appears — B106 §A2: "VOID shows
 * only inside the history line, never on a month row." A month shows its
 * STANDING statement, or DRAFT.
 */
export function withdrawalLine(entry: {
  ref: string | null
  reason: string | null
  by: string | null
  at: string | null
  to: string | null
}): string {
  const head = [entry.ref, "VOID"].filter(Boolean).join(" ")

  const when = entry.at === null ? "" : dayYearWat(entry.at)
  const parts = [
    when === "" ? "" : when,
    entry.by === null ? "" : `by ${entry.by}`,
  ]
    .filter((part) => part !== "")
    .join(" ")

  let line = parts === "" ? head : `${head} · ${parts}`

  if ((entry.reason ?? "").trim() !== "") line += ` — ${entry.reason}`
  if ((entry.to ?? "").trim() !== "") {
    line += ` · withdrawal emailed to ${entry.to}`
  }

  return line
}

/**
 * Whether this month can be withdrawn, and by this operator.
 *
 * ISSUED, NOT REMITTED, AND NOT A READER. Once the transfer is recorded the
 * money has gone and there is nothing to withdraw; B100 §5e allows it on
 * ISSUED alone.
 *
 * NOT A FOUR-EYES CHECK, and it must not become one. §5d says a different
 * person must void than issued, and the read carries `issuedByName` and
 * never an actor id — a client comparing names would be wrong on a name
 * collision, which is the case the rule exists for. The server refuses it
 * and says so; this only decides whether the button is drawn at all.
 */
export function canWithdraw(
  statement: { pinned: boolean; remittedAt: string | null },
  canAct: boolean
): boolean {
  return canAct && statement.pinned && statement.remittedAt === null
}

/** The three halves this tab shows, in the canvas's own order (:271). */
const TABS = [
  ["statements", "Remittance statements"],
  ["revenue", "Qverse revenue"],
  ["adjustments", "Waivers, codes & late fees"],
] as const

export type SettlementsPane = (typeof TABS)[number][0]

/**
 * The drawer's Settlements tab.
 *
 * THREE HALVES BEHIND ONE STRIP (:46-48, :271), which is the canvas's own
 * count and order. The strip itself is the §B3 period control's treatment,
 * which is this console's one selected-tile idiom.
 *
 * WITHOUT A TENANT THERE IS NO STRIP, and the estate revenue view is the
 * whole surface. That is not a degraded state: the console route at
 * /platform/settlements is the WHOLE-ESTATE view, and the estate read takes
 * no tenant in its path. A school's statements are a school's, so the strip
 * appears exactly where a school is in hand — which today is the drawer, and
 * will be the console route too once S7.3's picker gives it one.
 */
export function SettlementsTab({
  tenantId,
  shortName,
  schoolName,
  from,
  to,
  inDrawer = false,
}: {
  /** Omitted on the console's estate view; the drawer passes the school's. */
  tenantId?: number
  /** The school's readable short name, for the month rows' "₦x to KASU". */
  shortName?: string
  /** Its full name, which the pane's title carries rather than the short. */
  schoolName?: string
  from?: string
  to?: string
  /**
   * WHETHER THIS IS MOUNTED IN THE DRAWER, which decides whether B132 §3's
   * signpost row belongs at all.
   *
   * ===================================================================
   * WHY THIS IS A PROP AND NOT DERIVED FROM `tenantId`
   * ===================================================================
   * It was derived from `tenantId !== undefined`, and the two are not the
   * same thing on this component. `/platform/settlements` mounts it with a
   * tenantId as soon as an operator picks a school
   * (app/(platform)/platform/settlements/page.tsx), so the derived test said
   * "in the drawer" on the full-screen route — and the row rendered there
   * with `href={settlementsRouteFor(tenantId)}`, a link from the page to
   * itself, under the page's own 22px header and purpose line.
   *
   * That contradicts three things written down before it shipped:
   * page.tsx's own note ("Lifting it here would be a link from a page to
   * itself"), DrawerPaneHeader's ("'Open full screen ↗' shows only inside
   * the drawer (B94 §12)") and platform-settlements/signpost.ts's ("§3's
   * third element, which B94 §12 puts on drawer tabs and nowhere else").
   *
   * DEFAULTS TO FALSE, and the default is chosen by which way round is
   * dangerous. A drawer mount that forgets the flag loses an affordance —
   * visible, and harmless. A route that forgets to turn it off ships a
   * self-link against a ruling. So the drawer opts IN, and both mounts are
   * pinned by a test.
   */
  inDrawer?: boolean
}) {
  const [pane, setPane] = useState<SettlementsPane>("statements")

  if (tenantId === undefined) {
    return <RevenueView from={from} to={to} />
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/*
        B132 §3's signpost row, which this pane is the NAMED EXEMPLAR of —
        "both now follow the Settlements / Academic calendar signpost" — and
        which it shipped without. MI:3452 draws the title, the purpose and the
        link.

        THE WHOLE ROW, not just the link, is a drawer affordance. On the
        full-screen route the page draws its own 22px "Settlements & revenue"
        head and purpose line, so a 15px "Settlements" and a second purpose
        directly beneath it says the same thing twice and then offers a link
        back to the page it is already on.
      */}
      {inDrawer && (
        <DrawerPaneHeader
          title={SETTLEMENTS_PANE_TITLE}
          purpose={SETTLEMENTS_PANE_PURPOSE}
          href={settlementsRouteFor(tenantId)}
          openLabel={SETTLEMENTS_PANE_OPEN_FULL_SCREEN}
        />
      )}
      <div
        style={{
          display: "flex",
          gap: 2,
          background: "var(--panel)",
          borderRadius: 12,
          padding: 3,
          overflowX: "auto",
        }}
      >
        {TABS.map(([key, label]) => {
          const on = key === pane

          return (
            <button
              key={key}
              type="button"
              onClick={() => setPane(key)}
              style={{
                padding: "8px 14px",
                borderRadius: 9,
                fontSize: 13,
                cursor: "pointer",
                whiteSpace: "nowrap",
                background: on ? "var(--card)" : "transparent",
                boxShadow: on ? "var(--shadow-nav)" : "none",
                color: on ? "var(--txt)" : "var(--txt3)",
                fontWeight: on ? 600 : 500,
                border: "none",
                fontFamily: "inherit",
              }}
            >
              {label}
            </button>
          )
        })}
      </div>

      {pane === "statements" && (
        <StatementsView
          tenantId={tenantId}
          schoolName={schoolName ?? ""}
          shortName={shortName ?? ""}
        />
      )}

      {pane === "revenue" && <RevenueView from={from} to={to} />}

      {pane === "adjustments" && <SettlementsAdjustments tenantId={tenantId} />}
    </div>
  )
}
