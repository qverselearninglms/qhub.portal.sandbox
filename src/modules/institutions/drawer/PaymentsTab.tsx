"use client"

import { GatewayKeysCard } from "@/modules/institutions/drawer/GatewayKeysCard"
import { SettlementAccountsCard } from "@/modules/institutions/drawer/SettlementAccountsCard"

/**
 * The drawer's Payments tab — MI canvas `dTabPay`, the second-largest pane it
 * draws (22,577 characters, behind only Infrastructure).
 *
 * ===================================================================
 * OPENED FOR THE TWO CARDS THAT BLOCK GO-LIVE
 * ===================================================================
 * The canvas draws six card heads here: Payment gateway, Provider, Keys,
 * Webhook & test charge, Settlement accounts, and Where each fee settles.
 * Four of those ship, as two cards, and both were go-live blockers:
 *
 *  - SETTLEMENT ACCOUNTS, because a school cannot be PAID without one.
 *    Issuing any remittance statement is refused unless `remit_account_id`
 *    points at a VERIFIED account (TenantStatementService:974), and adding,
 *    verifying and pointing were three separate curl calls.
 *  - THE GATEWAY AND ITS KEYS, because the one credentials surface that
 *    existed writes the legacy CREDO set and reports "payments fully
 *    configured" from it — while new checkouts run on Global Pay, whose keys
 *    had no screen at all. An operator could read a green line on a school
 *    that could not take a payment.
 *
 * THE REMAINING TWO ARE NOT STUBBED. An empty card with a heading reads as a
 * broken feature rather than an absent one, so the tab says in one line what
 * it does not yet do.
 */
export function PaymentsTab({
  tenantId,
  schoolShortName,
}: {
  tenantId: number
  schoolShortName: string
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <GatewayKeysCard tenantId={tenantId} />
      <SettlementAccountsCard
        tenantId={tenantId}
        schoolShortName={schoolShortName}
      />

      <div
        style={{
          border: "1px solid var(--line)",
          background: "var(--panel)",
          padding: "14px 16px",
          fontSize: 12,
          color: "var(--txt4)",
          lineHeight: 1.6,
        }}
      >
        The webhook test charge and the per-fee settlement routing are drawn for
        this tab and not built yet.
      </div>
    </div>
  )
}
