"use client"

import { GatewayKeysCard } from "@/modules/institutions/drawer/GatewayKeysCard"
import { GatewayProviderCard } from "@/modules/institutions/drawer/GatewayProviderCard"
import { GatewayReadinessCard } from "@/modules/institutions/drawer/GatewayReadinessCard"
import { WebhookCard } from "@/modules/institutions/drawer/WebhookCard"
import { HeldPaymentsCard } from "@/modules/institutions/drawer/HeldPaymentsCard"
import { PaymentChangesCard } from "@/modules/institutions/drawer/PaymentChangesCard"
import { SettlementAccountsCard } from "@/modules/institutions/drawer/SettlementAccountsCard"
import { SettlementRoutesCard } from "@/modules/institutions/drawer/SettlementRoutesCard"
import { StudentsSeeCard } from "@/modules/institutions/drawer/StudentsSeeCard"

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
 * and can be lifted character for character.
 *
 * AN EARLIER VERSION OF THIS PARAGRAPH WAS WRONG, and the correction matters
 * because it changed who was blocked. It listed thirteen sentences as having
 * "no text anywhere in the canvas" and said they would have to be requested.
 * They are all in `gateway.js` — a 34KB companion file in the same handoff
 * directory, which holds the state and the copy for every `pg*` key the
 * markup interpolates. A search confined to the `.dc.html` finds one
 * definition and concludes the pane has no words. Grep the whole handoff
 * directory before calling anything undrawn.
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
  onSettlements,
}: {
  tenantId: number
  schoolShortName: string
  /**
   * B187 ask 1's link action: switch the drawer to Settlements and scroll to
   * the terms card. Threaded from the drawer rather than held here, because
   * the tab state lives there — the same shape as `onAudit` on Overview.
   */
  onSettlements: () => void
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/*
        FIRST AND FULL WIDTH, as drawn: the canvas puts "Payment gateway" above
        the two-column split (MI:3478), alone, so the readiness register reads
        across the whole pane before the eye reaches the cards that fix it.
      */}
      <GatewayReadinessCard tenantId={tenantId} />

      {/*
        THE SPLIT, lifted from MI:3485: `grid-template-columns:minmax(0,1fr)
        minmax(0,1fr)` with a 16px gap and `align-items:start`.

        `minmax(0, 1fr)` AND NOT `1fr`, which is the one part of this worth
        saying out loud. A bare `1fr` floors at the content's min-content
        width, so one wide child — a long webhook URL in a mono slot, an
        account number, a fee category that does not wrap — pushes its column
        past half and squeezes the other. `minmax(0, …)` lets the track shrink
        below that and hands the overflow to the child, which is why each
        column also carries `minWidth: 0`: the same floor applies again to the
        flex children inside it.

        `align-items: start` so a short column does not stretch its cards to
        match a tall neighbour. Without it the Keys card would grow to the
        height of the three cards beside it and draw a long empty tail.
      */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)",
          gap: 16,
          alignItems: "start",
        }}
      >
        {/*
          LEFT — the canvas runs Provider → Keys → Webhook (MI:3487, 3497,
          3505), and all three now ship. Webhook stays last, because
          registering the URL is the step after the credentials it
          authenticates.
        */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 16,
            minWidth: 0,
          }}
        >
          {/* FIRST IN THE LEFT COLUMN, as drawn (MI:3487). */}
          <GatewayProviderCard tenantId={tenantId} />

          <GatewayKeysCard tenantId={tenantId} />
          <WebhookCard tenantId={tenantId} />
        </div>

        {/*
          RIGHT — Settlement accounts → Where each fee settles → What students
          see → Held payments → Changes (MI:3518, 3533, 3549, 3558, 3565). All
          five are built now; "What students see" was the last of them and
          landed as a read-only card, which is what B183 §10 redrew it as.
        */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 16,
            minWidth: 0,
          }}
        >
          <SettlementAccountsCard
            tenantId={tenantId}
            schoolShortName={schoolShortName}
          />
          <SettlementRoutesCard tenantId={tenantId} />

          {/*
            THIRD IN THIS COLUMN (MI:3550), between "Where each fee settles"
            and "Held payments". Read-only: B183 §10 withdrew the drawn chips
            and §11 ruled that this pane "is not a second writer" — the
            Settlements tab remains the only writer of the bearer row, which is
            where this card's own link sends an operator.
          */}
          <StudentsSeeCard
            tenantId={tenantId}
            schoolShortName={schoolShortName}
            onSettlements={onSettlements}
          />

          {/*
            HELD PAYMENTS IS DRAWN HERE AND NOWHERE ELSE — a sweep of every
            drawn pane finds the card's heading in `dTabPay` alone, and the
            canvas puts it in this column after "Where each fee settles". It
            had been mounted on Infrastructure for a positional reason its own
            comment recorded and that has expired: "The dedicated Payments tab
            is not built — DrawerMenu has no `payments` key … this card
            relocates with its siblings when it lands." The tab landed on
            2026-10-25.

            Its read gate moved with it, to `settlements.read` alone: B100
            ruling 3d minted the settlement keys and said in terms not to reuse
            the `infrastructure.*` ones, and a queue of a school's held money
            is a settlement surface. Marking one refunded is still
            `settlements.remit` — the read grant is not the act grant.
          */}
          <HeldPaymentsCard tenantId={tenantId} />

          {/* LAST IN THE RIGHT COLUMN, as drawn (MI:3565). */}
          <PaymentChangesCard
            tenantId={tenantId}
            schoolShortName={schoolShortName}
          />
        </div>
      </div>

      {/*
        FULL WIDTH AND LAST, because it is a note about the whole pane rather
        than about either column. Not drawn — the canvas has no such line — so
        it stays visibly a disclosure and not a card: no shadow, no radius, the
        panel ground and the muted ink this estate uses for an aside.
      */}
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
        Provider is missing its usage caption, and &ldquo;Where each fee
        settles&rdquo; cannot yet choose which account bears the gateway charge.
      </div>
    </div>
  )
}
