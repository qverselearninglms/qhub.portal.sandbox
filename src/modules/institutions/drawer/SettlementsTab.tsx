"use client"

import { useState } from "react"

import { usePlatformPermissions } from "@/lib/auth/platform-permissions"
import { todayWat } from "@/lib/datetime"
import { useEstateRevenue } from "@/modules/platform-settlements/hooks/use-platform-settlements"
import {
  incompleteSchools,
  outstandingTally,
  unreachableSchools,
} from "@/modules/platform-settlements/revenue"
import type {
  EstateOutstanding,
  EstateRevenueBySource,
  EstateRevenueTotals,
  IncompleteRevenueSchool,
  UnreachableRevenueSchool,
} from "@/modules/platform-settlements/types"
import {
  MissingPermissionBanner,
  missingPermission,
} from "@/modules/platform-shared/MissingPermissionBanner"

/**
 * The drawer's Settlements tab — first slice: the Qverse revenue KPI row and
 * the two missing-school strips (Settlements.dc.html:113-141 markup,
 * :327-340 logic; RULINGS_B105 §A2, §C1, §D4).
 *
 * NOT here, and deliberately: by-source, by-school, by-month, the outstanding
 * list, the period control (§B3), the retry states (§C4) and the CSV export.
 * Each is its own slice, and the seams are marked below.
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

export function SettlementsTab({ from, to }: { from?: string; to?: string }) {
  const session = sessionPeriod()
  const { can } = usePlatformPermissions()
  const [dismissed, setDismissed] = useState(false)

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
  const { totals, bySource, outstanding } = data

  // Null exactly when no school answered (estateRevenueSchema) — never zero.
  // Narrowed here rather than defaulted, which is also what admits the
  // all-missing state: `noneOn: upAll.length === 0` (:357).
  if (totals === null || bySource === null || outstanding === null) {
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

      {/* SEAM: the by-source and by-school/by-month cards (:128-139), then
          the outstanding card with its CSV export (:140-141). */}
    </div>
  )
}
