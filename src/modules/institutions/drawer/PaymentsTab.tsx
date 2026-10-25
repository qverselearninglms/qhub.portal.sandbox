"use client"

import { SettlementAccountsCard } from "@/modules/institutions/drawer/SettlementAccountsCard"

/**
 * The drawer's Payments tab — MI canvas `dTabPay`, the second-largest pane it
 * draws (22,577 characters, behind only Infrastructure).
 *
 * ===================================================================
 * OPENED FOR THE ONE CARD THAT BLOCKS GO-LIVE
 * ===================================================================
 * The canvas draws six card heads here: Payment gateway, Provider, Keys,
 * Webhook & test charge, Settlement accounts, and Where each fee settles.
 * Only the fifth ships today, and deliberately — a school cannot be PAID
 * without it. Issuing any remittance statement is refused without a verified
 * account that `remit_account_id` points at
 * (`TenantStatementService:974 noRemitAccount`), and until now adding an
 * account, verifying it and pointing at it were three separate curl calls with
 * no screen anywhere.
 *
 * THE OTHER FIVE ARE NOT STUBBED. An empty card with a heading reads as a
 * feature that is broken rather than one that has not arrived, and the drawn
 * gateway cards carry real hazards — the existing credentials card writes the
 * legacy Credo key set while reporting "payments fully configured" from it,
 * which is a wrong green light and wants its own slice rather than a shell.
 *
 * So the tab lists what it does not yet do, in one line, rather than drawing
 * furniture for it.
 */
export function PaymentsTab({ tenantId }: { tenantId: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <SettlementAccountsCard tenantId={tenantId} />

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
        The gateway, its provider and keys, the webhook test charge and the
        per-fee settlement routing are drawn for this tab and not built yet.
        Until they are, gateway credentials are set through the platform API.
      </div>
    </div>
  )
}
