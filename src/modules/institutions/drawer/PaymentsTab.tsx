"use client"

import { GatewayKeysCard } from "@/modules/institutions/drawer/GatewayKeysCard"
import { GatewayReadinessCard } from "@/modules/institutions/drawer/GatewayReadinessCard"
import { WebhookCard } from "@/modules/institutions/drawer/WebhookCard"
import { HeldPaymentsCard } from "@/modules/institutions/drawer/HeldPaymentsCard"
import { SettlementAccountsCard } from "@/modules/institutions/drawer/SettlementAccountsCard"
import { SettlementRoutesCard } from "@/modules/institutions/drawer/SettlementRoutesCard"

/**
 * The drawer's Payments tab — MI canvas `dTabPay`, the second-largest pane it
 * draws (22,577 characters, behind only Infrastructure).
 *
 * ===================================================================
 * WHAT THE PANE DRAWS, COUNTED RATHER THAN RECALLED
 * ===================================================================
 * The pane is canvas lines 3476-3571 and it draws NINE cards, not six:
 * Payment gateway, Provider, Keys, Webhook, Settlement accounts, Where each
 * fee settles, What students see, Held payments, and Changes. An earlier
 * version of this docblock said six; the count above comes from reading the
 * pane.
 *
 * MOST OF THE PANE HAS NO DRAWN WORDS. Of the 44 `pg*` keys the markup
 * interpolates, the canvas's state block defines exactly ONE (`pgNoTests`) —
 * every other value and every dynamic sentence is an unfilled placeholder,
 * which is what the `hint-placeholder-*` attributes on the markup are for.
 * So the card headings, subtitles, button labels and empty states ARE drawn
 * and can be lifted character for character, while thirteen sentences
 * (pgStatus, pgLine, pgReadyHead, pgChecks[].text, pgProvCap, pgLegacy,
 * pgFieldsHead, pgHookSub, pgFeeEx, pgFeeNote, pgRefundNote, pgSplitNote,
 * pgFeeAccNote) have no text anywhere in the canvas. Those are requested,
 * not invented.
 *
 * ===================================================================
 * THE CARDS THAT SHIP, AND WHY THEY SHIPPED FIRST
 * ===================================================================
 * The canvas draws six card heads here: Payment gateway, Provider, Keys,
 * Webhook & test charge, Settlement accounts, and Where each fee settles.
 * Five of those ship, as three cards, and all three were go-live blockers:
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
 *  - WHERE EACH FEE SETTLES, because `CLAUSE_SETTLEMENT_ROUTING` blocks
 *    go-live and `PUT .../settlement/routes/{category}` had no caller
 *    anywhere in this app — measured, not assumed: a grep for
 *    `settlement/routes` across `src/` returned nothing but prose. So a
 *    Qverse-collecting school's `money_can_be_collected` could not be cleared
 *    from any screen.
 *
 * THE REMAINING ONE IS NOT STUBBED. An empty card with a heading reads as a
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
      {/*
        FIRST AND FULL WIDTH, as drawn: the canvas puts "Payment gateway" above
        the two-column split (MI:3478), alone, so the readiness register reads
        across the whole pane before the eye reaches the cards that fix it.
        Every other card in this pane sits inside that split.
      */}
      <GatewayReadinessCard tenantId={tenantId} />

      <GatewayKeysCard tenantId={tenantId} />

      {/*
        AFTER KEYS, as drawn: the canvas's left column runs Provider → Keys →
        Webhook (MI:3487, 3497, 3505), and Webhook sits last in it because
        registering the URL is the step after the credentials it authenticates.
      */}
      <WebhookCard tenantId={tenantId} />
      <SettlementAccountsCard
        tenantId={tenantId}
        schoolShortName={schoolShortName}
      />
      <SettlementRoutesCard tenantId={tenantId} />

      {/*
        HELD PAYMENTS IS DRAWN HERE AND NOWHERE ELSE. The canvas puts it in
        `dTabPay`'s right column, after "Where each fee settles" — a sweep of
        every drawn pane finds the card's heading in that pane alone. It had
        been mounted on Infrastructure for a positional reason that its own
        comment recorded and that has expired: "The dedicated Payments tab is
        not built — DrawerMenu has no `payments` key … this card relocates
        with its siblings when it lands." The tab landed on 2026-10-25.

        Its read gate moved with it: `GET …/held-payments` now admits
        `settlements.read` as well as `infrastructure.read`, so a payments
        operator can read the queue and nobody who could read it before has
        lost that. Marking one refunded is still `settlements.remit`.
      */}
      <HeldPaymentsCard tenantId={tenantId} />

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
        Provider, What students see and Changes are drawn for this tab and not
        built yet.
      </div>
    </div>
  )
}
