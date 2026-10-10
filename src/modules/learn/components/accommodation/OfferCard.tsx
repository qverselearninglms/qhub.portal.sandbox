"use client"

import {
  OFFER_DECLINE_LABEL,
  OFFER_FEE_LABEL,
  OFFER_LAPSE_NOTE,
  type OfferCard as OfferCardModel,
} from "@/modules/learn/data/accommodationOffer"
import {
  AccCard,
  OutlineButton,
  PrimaryButton,
  StatusPill,
} from "@/modules/learn/components/accommodation/controls"

/**
 * The offer card (SA:1362-1382) — the one state with a clock on it.
 *
 * THE 1px `var(--warn)` RING IS `AccCard`'s `border` PROP, which exists for
 * this card and the condition card: they are the two the canvas rings, and the
 * prop was put there by the resident lift for exactly this.
 *
 * WHAT IS NOT DRAWN. `acOffer.simLapse` (SA:1381, js:773) reads "Simulate the
 * deadline passing · canvas-only" and moves the canvas's own store's clock
 * backwards. It is labelled canvas-only in the drawing and is not a control of
 * this product, so it is absent rather than disabled.
 */
export function OfferCard({
  card,
  onAccept,
  onDecline,
}: {
  card: OfferCardModel
  onAccept: () => void
  onDecline: () => void
}) {
  return (
    <AccCard border="1px solid var(--warn)">
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          flexWrap: "wrap",
        }}
      >
        {card.pill === null ? null : (
          <StatusPill
            text={card.pill}
            color="var(--warn)"
            bg="var(--warn-bg)"
          />
        )}

        {card.why === null ? null : (
          <span style={{ fontSize: 12, color: "var(--txt3)" }}>{card.why}</span>
        )}
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0,1.3fr) minmax(0,1fr)",
          gap: 18,
          marginTop: 14,
          alignItems: "end",
        }}
      >
        <div>
          {card.hall === null ? null : (
            <div
              style={{
                fontSize: 24,
                fontWeight: 600,
                letterSpacing: "-0.02em",
              }}
            >
              {card.hall}
            </div>
          )}

          {card.room === null ? null : (
            <div style={{ fontSize: 14, marginTop: 4 }}>{card.room}</div>
          )}

          {/*
            The block, the room type and the bed count, joined with the
            template's own " · ". The FLOOR half of the block clause is absent
            because `bed.floor` is not served and the canvas composes it out of
            the room number, which this API forbids a client to parse — so the
            line reads "Block A" and not "Block A · 1st floor". Reported.
          */}
          {card.meta === null ? null : (
            <div style={{ fontSize: 12.5, color: "var(--txt3)", marginTop: 3 }}>
              {card.meta}
            </div>
          )}
        </div>

        <div style={{ textAlign: "right" }}>
          {/*
            THE LABEL GOES WITH THE FIGURE. `offerAmountMinor` is null rather
            than 0 for an offer with no pinned price, and the canvas has no copy
            for that card — so "Hostel fee · this session" is not drawn over an
            empty space, and the "Accept & pay {fee}" primary below has no label
            to carry either. Reported; ₦0 is not drawn.
          */}
          {card.fee === null ? null : (
            <>
              <div style={{ fontSize: 12, color: "var(--txt4)" }}>
                {OFFER_FEE_LABEL}
              </div>
              <div
                style={{
                  fontFamily: "'Geist Mono', monospace",
                  fontSize: 22,
                  fontWeight: 600,
                  marginTop: 3,
                }}
              >
                {card.fee}
              </div>
            </>
          )}

          {card.deadline === null ? null : (
            <div style={{ fontSize: 12.5, color: "var(--warn)", marginTop: 3 }}>
              {card.deadline}
            </div>
          )}
        </div>
      </div>

      <div
        style={{
          fontSize: 12.5,
          color: "var(--txt2)",
          marginTop: 14,
          lineHeight: 1.55,
        }}
      >
        {OFFER_LAPSE_NOTE}
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginTop: 16,
          flexWrap: "wrap",
        }}
      >
        {card.payLabel === null ? null : (
          <PrimaryButton label={card.payLabel} onClick={onAccept} />
        )}

        <OutlineButton label={OFFER_DECLINE_LABEL} onClick={onDecline} />
      </div>
    </AccCard>
  )
}
