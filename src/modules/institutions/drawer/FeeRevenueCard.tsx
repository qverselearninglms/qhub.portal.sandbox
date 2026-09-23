"use client"

import { useQuery } from "@tanstack/react-query"
import { useState } from "react"

import apiClient from "@/lib/clients/apiClient"
import {
  MissingPermissionBanner,
  missingPermission,
} from "@/modules/platform-shared/MissingPermissionBanner"

/**
 * One programme type's fee money, exactly as the endpoint sends it.
 *
 * `billedMinor` and `collectedMinor` are minor units of the payload's own
 * currency, or NULL — never 0 — for a type that charges nothing yet. The
 * distinction is the whole point of the row: 0 is a measurement ("this type
 * was billed nothing this session"), null is the absence of one, and the card
 * draws them differently (README:1594-1595).
 *
 * `fees` arrives finished — the fee names, or the ruled not-set clause, or the
 * empty string for a type whose money predates the session's current schedule.
 * It is rendered as given and never appended to here.
 */
export type FeeRevenueRow = {
  type: string
  typeKey: string
  fees: string
  students: number
  billedMinor: number | null
  collectedMinor: number | null
  unset: boolean
}

/**
 * The card's whole payload.
 *
 * `totals` is summed by the server and always carries integers, so the Session
 * total line and the rows above it can never disagree — and so a card that has
 * not drawn every row still states the session's whole figure.
 */
export type FeeRevenue = {
  session: string | null
  sessionId: number | null
  currency: string
  rows: FeeRevenueRow[]
  totals: { billedMinor: number; collectedMinor: number }
}

export const feeRevenueKey = (tenantId: number) =>
  ["platform-fee-revenue", tenantId] as const

/**
 * This institution's student fee revenue for its current session.
 *
 * No session or currency is sent: the endpoint answers for the institution's
 * active session in NGN, and the card has nothing drawn that would let an
 * operator choose either.
 */
export function useFeeRevenue(tenantId: number) {
  return useQuery({
    queryKey: feeRevenueKey(tenantId),
    queryFn: async () =>
      (
        await apiClient.get<{ data: FeeRevenue }>(
          `/platform/tenants/${tenantId}/fee-revenue`,
          { access_token: true }
        )
      ).data,
    enabled: Number.isFinite(tenantId) && tenantId > 0,
  })
}

/** The drawn heading, less the session (MI:2752). */
const TITLE = "Student fee revenue"

/**
 * The grant the route itself checks —
 * `->middleware('platform.can:billing.read')` on
 * `GET /tenants/{tenant}/fee-revenue` (routes/api/platform.php:631-632).
 *
 * Named here as a constant rather than read back off the refusal, for the same
 * reason CustomDomainCard names the ruling's grant: this is one card with one
 * sentence on it, and a banner that echoed whichever permission the API
 * happened to check would be a different sentence per deploy.
 */
const READ_PERMISSION = "billing.read"

/**
 * "Student fee revenue · {session}" (README:1587), or the bare title.
 *
 * The session name comes from the server and is null when the institution has
 * no active session. The drawn title ends in a middle dot and a session, and a
 * middle dot with nothing after it is not a shorter version of that sentence —
 * it reads as a name that failed to load. Nothing is drawn for the
 * no-session case, so the card states what it knows and stops.
 */
export function cardTitle(session: string | null): string {
  return session === null ? TITLE : `${TITLE} · ${session}`
}

/**
 * How many decimal places this currency counts in, asked of Intl rather than
 * assumed to be 2 — a hardcoded /100 would show a ¥1,000,000,000 figure as
 * ¥10m.
 *
 * The same question `formatMinor` asks (modules/billing/lib/money.ts), asked
 * again here because that module's helper is not exported and this card formats
 * money the ledger's full-precision formatter cannot: the drawn figures are
 * compact, to one decimal of a million.
 */
function fractionDigits(currency: string): number {
  try {
    return (
      new Intl.NumberFormat("en", {
        style: "currency",
        currency,
      }).resolvedOptions().maximumFractionDigits ?? 2
    )
  } catch {
    return 2
  }
}

/**
 * The currency's own symbol.
 *
 * The draft hardcodes ₦ (MI:6993). The payload names its currency, so the
 * symbol is read from it: a card that prints ₦ over figures counted in another
 * currency is not a formatting slip, it is a wrong number on a money surface.
 * An unrecognised code falls back to the code itself rather than to a guess.
 */
function currencySymbol(currency: string): string {
  try {
    const parts = new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency,
      currencyDisplay: "narrowSymbol",
    }).formatToParts(0)

    return parts.find((part) => part.type === "currency")?.value ?? currency
  } catch {
    return currency
  }
}

/**
 * Minor units to the drawn compact figure: ₦{x}bn above a thousand million,
 * else ₦{x}m to one decimal (`fm`, MI:6993).
 *
 * The scale is the currency's own, which is the house convention every other
 * `*Minor` figure in the portal is read by (modules/billing/lib/money.ts:1-23).
 * Note that TenantFeeRevenueController does not yet honour it: both aggregates
 * emit `CAST(SUM(amount * 100) AS SIGNED)` whatever currency was asked for, so
 * for a currency that counts 0 or 3 decimals the endpoint's `*Minor` would not
 * mean what the rest of the wire means by it. Unreachable from this card —
 * `useFeeRevenue` sends no `currency`, so the answer is always NGN, where both
 * sides agree on 2 — and the divergence belongs to the endpoint, not here:
 * dividing by a hardcoded 100 to match it would put the bug on the money
 * surface as well as behind it.
 */
export function compactMoney(minor: number, currency: string): string {
  const millions = minor / 10 ** fractionDigits(currency) / 1_000_000
  const figure =
    millions >= 1000
      ? `${(millions / 1000).toFixed(2)}bn`
      : `${millions.toFixed(1)}m`

  return `${currencySymbol(currency)}${figure}`
}

/** A row's money cell: the compact figure, or the em dash for unmeasured. */
export function moneyCell(minor: number | null, currency: string): string {
  // Tested against null, never against falsiness: 0 is a type that really was
  // billed nothing, and drawing it as "—" would hide a measurement behind the
  // mark that means there isn't one.
  return minor === null ? "—" : compactMoney(minor, currency)
}

/**
 * What share of this type's billed money has been collected, rounded — null
 * when there is nothing measured to take a share of.
 *
 * Computed here rather than sent: the endpoint carries the two figures and the
 * percentage is a reading of them, so there is one place it can be wrong.
 * Billed 0 with nothing collected is 0%, not a division by zero — the canvas's
 * track-coloured bar.
 */
export function collectionPct(
  row: Pick<FeeRevenueRow, "billedMinor" | "collectedMinor">
): number | null {
  const { billedMinor: billed, collectedMinor: collected } = row

  if (billed === null || collected === null) return null

  // Billed nothing but collected something: there is no denominator, so there
  // is no share to state. The em dash — the card's own mark for "no reading
  // here" — rather than 0%, which beside real money in the COLLECTED cell
  // would be the card asserting that none of it came in.
  //
  // The case is reachable and the drawing does not rule on it. The endpoint
  // filters billed on `UPPER(invoices.currency)` and collected on
  // `UPPER(payments.currency)` (TenantFeeRevenueController::billedMinor /
  // ::collectedMinor), deliberately — a gateway may settle in a currency other
  // than the one invoiced, "and what was COLLECTED is what arrived" — so a USD
  // invoice settled in NGN lands in collected[NGN] with no billed[NGN] beside
  // it. The draft's own ternary (`r.billed ? … : 0`, MI:6994) never meets this
  // row: its seed has collected 0 wherever billed is 0.
  if (billed === 0) return collected === 0 ? 0 : null

  return Math.round((collected / billed) * 100)
}

/** The bar's fill: accent at 85% and up, warn above 0, the track at 0 (MI:6999). */
export function barColour(pct: number): string {
  if (pct >= 85) return "var(--accent)"

  return pct > 0 ? "var(--warn)" : "var(--donut-track)"
}

/** The drawn row grid (MI:2756, 2759). */
const GRID = "minmax(0,1.3fr) 56px 84px 84px minmax(86px,1fr)"

/**
 * What this school's students pay, per programme type — the drawer Billing
 * tab's top card (bundle 69, README:1587-1596; drawn MI:2749-2776).
 *
 * Every figure is the school's own gateway money, not Qverse's: the card is
 * here so that an operator taking a support call can see whether a school's
 * fees are actually being collected, which is why the caption states the
 * boundary rather than leaving it to be inferred.
 *
 * Nothing renders while the read is still out. A card that drew zeroes or
 * dashes before it had an answer would be making a claim about a school's
 * money that nobody has checked, and the draft has no loading state for it to
 * fall back to — but nothing false is asserted by drawing nothing, either.
 *
 * A REFUSAL is different, and is drawn. The Billing tab is not gated by
 * permission (DrawerMenu.tsx lists "billing" for every operator), so a SUPPORT
 * or READ_ONLY account reaches this tab, the read 403s, and a card that
 * rendered null would leave the tab looking complete with a money card
 * silently absent. Bundle 69 draws no refused state, so this takes the next
 * step of the precedence rule — reuse a drawn pattern on the same surface —
 * and raises the console's own MissingPermissionBanner in the card's place,
 * the same call CustomDomainCard makes one tab over for the same refusal
 * (README:1541-1542, bundle 67 ruling 38).
 */
export function FeeRevenueCard({ tenantId }: { tenantId: number }) {
  const { data, error } = useFeeRevenue(tenantId)
  const [dismissed, setDismissed] = useState(false)

  if (missingPermission(error) !== null && !dismissed) {
    return (
      <MissingPermissionBanner
        permission={READ_PERMISSION}
        onDismiss={() => setDismissed(true)}
      />
    )
  }

  // Still out, or refused for some other reason: nothing is drawn. The two
  // look the same from here and neither is a state the draft has.
  if (!data) return null

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 18,
        boxShadow: "var(--shadow-card)",
        padding: "16px 20px",
      }}
    >
      <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
        <div style={{ fontSize: 14, fontWeight: 600 }}>
          {cardTitle(data.session)}
        </div>
        <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>
          What this school&apos;s students pay, per programme type — read from
          verified payments, never the rate card
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: GRID,
          columnGap: 10,
          padding: "10px 0 7px",
          borderBottom: "1px solid var(--line)",
          fontSize: 10,
          letterSpacing: ".07em",
          fontWeight: 600,
          color: "var(--txt4)",
        }}
      >
        <div>PROGRAMME TYPE</div>
        <div>STUD.</div>
        <div>BILLED</div>
        <div>COLLECTED</div>
        <div>COLLECTION</div>
      </div>

      {data.rows.map((row) => (
        <Row key={row.typeKey} row={row} currency={data.currency} />
      ))}

      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          gap: 14,
          paddingTop: 10,
          fontSize: 12,
        }}
      >
        <div style={{ color: "var(--txt4)" }}>Session total</div>
        <div className="qhub-mono" style={{ fontWeight: 600 }}>
          {compactMoney(data.totals.billedMinor, data.currency)} billed
        </div>
        <div
          className="qhub-mono"
          style={{ fontWeight: 600, color: "var(--accent)" }}
        >
          {compactMoney(data.totals.collectedMinor, data.currency)} collected
        </div>
        <div style={{ marginLeft: "auto", fontSize: 11, color: "var(--txt4)" }}>
          Student fees are the school&apos;s money, not Qverse&apos;s — shown
          for support and health, counted from the school&apos;s own gateway
          records.
        </div>
      </div>
    </div>
  )
}

function Row({ row, currency }: { row: FeeRevenueRow; currency: string }) {
  const pct = collectionPct(row)

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: GRID,
        columnGap: 10,
        alignItems: "center",
        padding: "9px 0",
        borderBottom: "1px solid var(--line)",
        fontSize: 12.5,
      }}
    >
      <div style={{ minWidth: 0 }}>
        <div
          style={{
            fontWeight: 500,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {row.type}
        </div>
        {/* The sub-line arrives finished and may be empty — a type whose money
            predates the session's current schedule has real figures and no fee
            names to show. An empty line collapses rather than leaving a blank
            row under the name; it is not an error state. */}
        {row.fees !== "" && (
          <div
            style={{
              fontSize: 11,
              color: "var(--txt4)",
              marginTop: 1,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {row.fees}
          </div>
        )}
      </div>

      {/* The active roll for this type — not the population the two money
          figures were measured over, which counts every payer on the books
          including students since graduated or withdrawn. Never a per-head
          figure, and nothing here divides by it. */}
      <div className="qhub-mono" style={{ fontSize: 11 }}>
        {row.students.toLocaleString()}
      </div>

      <div className="qhub-mono" style={{ fontSize: 11 }}>
        {moneyCell(row.billedMinor, currency)}
      </div>

      <div
        className="qhub-mono"
        style={{ fontSize: 11, color: "var(--accent)" }}
      >
        {moneyCell(row.collectedMinor, currency)}
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <div
          style={{
            flex: 1,
            height: 5,
            borderRadius: 999,
            background: "var(--donut-track)",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              height: "100%",
              width: `${pct ?? 0}%`,
              background: barColour(pct ?? 0),
            }}
          />
        </div>
        <div
          className="qhub-mono"
          style={{
            fontSize: 11,
            color: "var(--txt3)",
            width: 34,
            textAlign: "right",
          }}
        >
          {pct === null ? "—" : `${pct}%`}
        </div>
      </div>
    </div>
  )
}
