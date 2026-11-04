"use client"

import { useQuery } from "@tanstack/react-query"

import apiClient from "@/lib/clients/apiClient"
import { dayWat, clockWat } from "@/lib/datetime"
import {
  changeSaid,
  type ChangeAccount,
  type PaymentChange,
} from "@/modules/platform-gateway/changes"
import { useTenantGatewayConfig } from "@/modules/platform-gateway/hooks/use-platform-gateway"

/**
 * The Payments pane's "Changes" card — MI:3565-3569.
 *
 * ===================================================================
 * "RESET DEMO · CANVAS-ONLY" IS NOT LIFTED
 * ===================================================================
 * The drawn header carries a second control beside the title, and the canvas
 * names it in the control's own label: `Reset demo · canvas-only`. It reseeds
 * the mockup's state. A lift that carried it through would put a button on a
 * production surface whose only purpose is to clear a demo.
 *
 * ===================================================================
 * WHAT IT JOINS, AND WHY THE JOIN IS FREE
 * ===================================================================
 * The log records a settlement account by its ID and never its number — the
 * service does that deliberately, because "an audit row is read by everybody
 * holding `audit.read`, which is a wider set than the operators who manage a
 * school". The drawn sentences name the bank and the last four digits, so the
 * card resolves the id against `GET …/settlement`, under the SAME query key
 * the Settlement accounts card two cards above already mounts
 * (`["institutions", tenantId, "settlement"]`). So the join adds no request,
 * and an account verified on that card re-words this one's rows.
 *
 * Same for the provider, which the gateway read already answers.
 */
export function PaymentChangesCard({
  tenantId,
  schoolShortName,
}: {
  tenantId: number
  schoolShortName: string
}) {
  const { data: changes } = useQuery({
    queryKey: ["institutions", tenantId, "payment-changes"],
    queryFn: () =>
      apiClient.get<{ data: PaymentChange[] }>(
        `/platform/tenants/${tenantId}/payment-changes`,
        { access_token: true }
      ),
  })

  const { data: settlement } = useQuery({
    // The accounts card's key, verbatim — a second spelling would be a second
    // cache entry and a second request for the same read.
    queryKey: ["institutions", tenantId, "settlement"],
    queryFn: () =>
      apiClient.get<{ accounts?: ChangeAccount[] }>(
        `/platform/tenants/${tenantId}/settlement`,
        { access_token: true }
      ),
  })

  const { data: gateway } = useTenantGatewayConfig(tenantId)

  if (changes === undefined) return null

  const rows = (changes.data ?? [])
    .map((row) => ({
      row,
      said: changeSaid(row, {
        short: schoolShortName,
        provider: gateway?.provider,
        accounts: settlement?.accounts ?? [],
      }),
    }))
    /*
     * A ROW THIS CARD CANNOT WORD LEAVES NOTHING, which is the contract
     * `changeSaid` states and the shape `programme-history.ts` settled. Four
     * of the seven logged actions have no drawn sentence — an account added,
     * one removed, the terms set, a held payment refunded — so this card is
     * honestly shorter than the log until those four are written.
     */
    .filter(
      (entry): entry is { row: PaymentChange; said: string } =>
        entry.said !== null
    )

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 20,
        boxShadow: "var(--shadow-card)",
        padding: "18px 22px",
      }}
    >
      <div style={{ display: "flex", alignItems: "center" }}>
        <div style={{ fontSize: 15, fontWeight: 600 }}>Changes</div>
      </div>

      {rows.map(({ row, said }) => (
        <div
          key={row.id}
          style={{ padding: "7px 0", borderBottom: "1px solid var(--line)" }}
        >
          <div style={{ fontSize: 12, color: "var(--txt2)" }}>{said}</div>
          <div style={{ fontSize: 10.5, color: "var(--txt4)", marginTop: 1 }}>
            {/*
              `who · when`, as drawn. The actor is in the sentence above as
              well, because `pgAudit`'s templates open with it — the canvas
              builds both from one `actor` and reuses the toast text as the log
              text. Lifted as drawn; the repetition is raised, not removed.
            */}
            {row.actor}
            {row.at === null ? "" : ` · ${dayWat(row.at)} ${clockWat(row.at)}`}
          </div>
        </div>
      ))}
    </div>
  )
}
