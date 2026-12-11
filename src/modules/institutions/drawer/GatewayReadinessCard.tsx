"use client"

import {
  GATEWAY_PILL,
  GATEWAY_PILL_TONE,
  readinessHead,
  readinessRows,
} from "@/modules/platform-gateway/drawn"
import { useTenantGatewayConfig } from "@/modules/platform-gateway/hooks/use-platform-gateway"

/**
 * The Payments pane's first card — "Payment gateway", MI:3478-3483.
 *
 * ===================================================================
 * THIS IS A MOUNT, NOT A BUILD
 * ===================================================================
 * Every rule and every sentence on this card was already written and tested:
 * `platform-gateway/drawn.ts` holds §C1's eleven remedies, its eight plain
 * met/unmet sentences, the three interpolated ones and the header, with an
 * 11KB test file beside it. A grep for `platform-gateway/` across `src/`
 * returned no importer outside that module — so the copy and the derivation
 * had been shipped and nothing drew them. That is why this file is short: it
 * is the drawn container the module was missing.
 *
 * ===================================================================
 * IT COSTS NO SECOND REQUEST
 * ===================================================================
 * `useTenantGatewayConfig` is the same query `GatewayKeysCard` already mounts
 * two cards below, under the same key, and the response is the whole card —
 * `{ provider, mode, status, webhookUrl, readiness, data }`. So this reads
 * the readiness register out of a fetch that was happening anyway, and a write
 * on the Keys card re-seeds both: the hook's own note explains why the mutation
 * returns the entire card rather than invalidating, which is "a readiness
 * clause can change state because of a row two cards away".
 *
 * ===================================================================
 * WHAT IS DRAWN HERE AND DELIBERATELY NOT SHIPPED: `pgLine`
 * ===================================================================
 * The canvas draws a summary line under the pill and composes it from three
 * facts — `"{Provider} · {live|test} mode · webhook {healthy, last event X |
 * failing since X | never received}"` (`gateway.js:129`). The first two are on
 * the wire (`provider`, `mode`). THE WEBHOOK HALF IS NOT: the response carries
 * `webhookUrl` and nothing about whether an event has ever arrived or when.
 *
 * So the line is absent rather than truncated. Shipping "{Provider} · live
 * mode" would be a drawn sentence with a clause removed, and the clause
 * removed is the one an operator actually needs — a school whose webhook has
 * never fired is the case this line exists to surface. `drawn.ts` already
 * settles this shape for the three interpolated clauses: "NULL AND NOT A
 * HALF-SENTENCE … the card's whole job is to be believed about what is and is
 * not set up." The same reasoning applies one level up, to the line itself.
 *
 * Reported rather than invented. Nothing else on the card is affected: the
 * pill, the header and all eleven rows are fully supported.
 */
import { GATEWAY_READINESS_ANCHOR } from "@/modules/institutions/drawer/go-live-anchors"

export { GATEWAY_READINESS_ANCHOR }

export function GatewayReadinessCard({ tenantId }: { tenantId: number }) {
  const { data } = useTenantGatewayConfig(tenantId)

  /*
   * Nothing until the register arrives. The Payments tab already draws three
   * more cards off the same read, so a skeleton here would be the fourth
   * spinner on one pane for one request — and B163's ruling for an absent
   * read is the DRAWER's, not each card's.
   */
  if (data === undefined) return null

  const clauses = data.readiness ?? []
  const pill = GATEWAY_PILL[data.status]
  const tone = GATEWAY_PILL_TONE[data.status]

  const rows = readinessRows(clauses)

  return (
    <div
      id={GATEWAY_READINESS_ANCHOR}
      style={{
        background: "var(--card)",
        borderRadius: 20,
        boxShadow: "var(--shadow-card)",
        padding: "18px 22px",
        // B207 ask 7: the anchored card scrolls to the top of the scroll
        // container with 16px above it. No ring here — a cross-tab jump
        // announces itself with the banner instead.
        scrollMarginTop: 16,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          flexWrap: "wrap",
        }}
      >
        <div style={{ fontSize: 15, fontWeight: 600 }}>Payment gateway</div>

        {/*
          Absent for a status this estate has not drawn a word for, rather
          than echoing the raw slug in a pill. `GATEWAY_STATUSES` has exactly
          three members and the server validates against them, so this is a
          guard against a future fourth, not a case that occurs today.
        */}
        {pill !== undefined && tone !== undefined && (
          <span
            style={{
              fontFamily: "'Geist Mono', monospace",
              fontSize: 9.5,
              letterSpacing: ".07em",
              padding: "3px 9px",
              borderRadius: 999,
              color: tone.ink,
              background: tone.bg,
            }}
          >
            {pill}
          </span>
        )}
      </div>

      {/*
        DROPPED ENTIRELY WHEN THERE IS NO HEADER — B185 ask 8's third case.
        An empty string here would still render the div and its marginTop, so
        the card would carry a 12px gap where a sentence used to be.
      */}
      {(() => {
        const head = readinessHead(clauses)

        return head === "" ? null : (
          <div style={{ fontSize: 13, fontWeight: 600, marginTop: 12 }}>
            {head}
          </div>
        )
      })()}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))",
          gap: "6px 18px",
          marginTop: 12,
        }}
      >
        {rows.map((row) => (
          <div
            key={row.code}
            style={{ display: "flex", gap: 9, fontSize: 12.5 }}
          >
            <span
              aria-hidden="true"
              style={{ color: row.tone, fontWeight: 700, width: 12 }}
            >
              {row.mark}
            </span>
            <span style={{ color: "var(--txt2)" }}>{row.text}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
