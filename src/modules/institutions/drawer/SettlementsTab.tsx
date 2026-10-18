"use client"

import { Fragment, useState } from "react"

import { usePlatformPermissions } from "@/lib/auth/platform-permissions"
import {
  MONTHS_SHORT,
  addDays,
  fmtDayYear,
  isoDay,
  todayWat,
} from "@/lib/datetime"
import { useEstateRevenue } from "@/modules/platform-settlements/hooks/use-platform-settlements"
import {
  incompleteSchools,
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
  OutstandingInvoiceRow,
  OutstandingInvoiceStatus,
  UnreachableRevenueSchool,
} from "@/modules/platform-settlements/types"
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
 * NOT here, and deliberately: the period control (§B3), the retry states
 * (§C4) and the CSV export. Each is its own slice, and the seams are marked
 * below.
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

/**
 * The period the tab reads, until §B3's segmented control exists.
 *
 * The default is "This session", which is §B3's own default, computed by the
 * canvas's rule: the session year is this year from September onwards and
 * last year before it, and a session runs September to August
 * (`sesY`/`RNG.session`, Settlements.dc.html:338).
 *
 * Read off the LAGOS day rather than the browser's own getters, like every
 * other date the console reads: an operator in another zone must not get a
 * different session out of the same instant.
 *
 * Taken as a prop so the control can hand it down when it is built. Nothing
 * on this surface picks it yet.
 */
export function sessionPeriod(now: Date = new Date()): {
  from: string
  to: string
} {
  const today = todayWat(now)
  const year = Number(today.slice(0, 4))
  const month = Number(today.slice(5, 7))
  const sessionYear = month >= 9 ? year : year - 1

  return { from: `${sessionYear}-09`, to: `${sessionYear + 1}-08` }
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

/** §A2's button. "Retry counts unreachable schools only." */
export function retryLabel(unreachable: number): string {
  return `Retry ${unreachable}`
}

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
export function schoolRows(revenue: EstateRevenue): SchoolRow[] {
  const missing: SchoolRow[] = [
    ...unreachableSchools(revenue).map((school) => ({
      school,
      // §C4 owns the rest of this sentence — the canvas writes "Didn't
      // respond · read {date}, {HH:mm}" (:353) and §C4 re-rules that read
      // time as "Read 14 Oct, 14:22". Neither the format nor a read
      // timestamp is settled for this slice, so the row says the half that
      // is: that the school did not respond. Reported.
      down: "Didn't respond",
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

export function SettlementsTab({ from, to }: { from?: string; to?: string }) {
  const session = sessionPeriod()
  const { can } = usePlatformPermissions()
  const [dismissed, setDismissed] = useState(false)
  // §C3's two controls over the by-school table. Both are view state and
  // neither reaches the read: the whole estate is already in hand.
  const [schoolQuery, setSchoolQuery] = useState("")
  const [showAllSchools, setShowAllSchools] = useState(false)

  const allowed = can(READ_PERMISSION)

  // Not fetched at all without the grant: the request could only 403, and the
  // banner below says the same thing without spending the round trip. A
  // server refusal is still read, in case the session's list is stale.
  const { data, error } = useEstateRevenue(
    { from: from ?? session.from, to: to ?? session.to },
    allowed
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
  if (!data) return null

  const unreachable = unreachableSchools(data)
  const incomplete = incompleteSchools(data)
  const { totals, bySource, months, outstanding } = data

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
  const allSchoolRows = schoolRows(data)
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
      {/* SEAM: §B3's period control and its "{from} – {to} · collected, by
          payment date" subtitle go above the strips (:117-121). */}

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

          {/* NO HANDLER, and not an oversight. §A2's retry re-reads the
              unreachable slugs through the hook's `schools` query and MERGES
              the answer into the read already on screen — the strip then
              re-counts, which is §C4's "Partial" and a later slice. A
              narrowed read without the merge would replace the whole view
              with the retried schools alone and silently shrink every KPI, so
              the control is drawn and left unwired rather than given half a
              mechanism. §C4 also owns its "Retrying {n}…" and "Didn't respond
              · last tried {HH:mm}" states. */}
          <button
            type="button"
            style={{
              color: "var(--accent)",
              fontWeight: 500,
              whiteSpace: "nowrap",
              cursor: "pointer",
              background: "transparent",
              border: "none",
              padding: 0,
              fontSize: "inherit",
              fontFamily: "inherit",
            }}
          >
            {retryLabel(unreachable.length)}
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
