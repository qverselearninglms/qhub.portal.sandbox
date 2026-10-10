"use client"

import {
  TRACKER_BUTTONS,
  TRACKER_FIELD_LABELS,
  type TrackerCard as TrackerCardModel,
} from "@/modules/learn/data/accommodationTracker"
import {
  AccCard,
  OutlineButton,
  PrimaryButton,
  StatusPill,
} from "@/modules/learn/components/accommodation/controls"
import { DangerTextButton } from "@/modules/learn/components/accommodation/trackerControls"

/**
 * The tracker / status card (SA:1343-1357) — the one card eight of the twelve
 * application statuses are read on.
 *
 * PURE: props in, drawn output out. Every string on it is `trackerCard()`'s,
 * which is the canvas's; this file holds the geometry and nothing else.
 */
export function TrackerCard({
  card,
  onEdit,
  onRejoin,
  onPayDamages,
  onWithdraw,
}: {
  card: TrackerCardModel
  onEdit: () => void
  onRejoin: () => void
  /**
   * Kept so the control is a real control the day it has an endpoint. It is
   * refused below either way — see the comment on the button.
   */
  onPayDamages: () => void
  onWithdraw: () => void
}) {
  return (
    <AccCard>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <StatusPill
          text={card.badge.text}
          color={card.badge.color}
          bg={card.badge.bg}
        />
      </div>

      {card.title === null ? null : (
        <div style={{ fontSize: 18, fontWeight: 600, marginTop: 10 }}>
          {card.title}
        </div>
      )}

      {/*
        A body whose bound value the API does not serve is not drawn. Which
        branches those are, and the field each waits on, is in the report and in
        `trackerBody`'s own comments — the card keeps its badge, its title, its
        facts and its controls, and loses the paragraph.
      */}
      {card.body === null ? null : (
        <div
          style={{
            fontSize: 13,
            color: "var(--txt2)",
            marginTop: 6,
            lineHeight: 1.6,
            maxWidth: "70ch",
          }}
        >
          {card.body}
        </div>
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "120px minmax(0,1fr)",
          gap: "7px 14px",
          marginTop: 16,
          fontSize: 12.5,
        }}
      >
        <div style={{ color: "var(--txt4)" }}>
          {TRACKER_FIELD_LABELS.choices}
        </div>
        <div style={{ color: "var(--txt2)" }}>{card.choices}</div>

        <div style={{ color: "var(--txt4)" }}>
          {TRACKER_FIELD_LABELS.priority}
        </div>
        <div style={{ color: card.claimTone }}>{card.claim}</div>
      </div>

      <div
        style={{
          display: "flex",
          gap: 8,
          marginTop: 16,
          flexWrap: "wrap",
        }}
      >
        {card.editOn ? (
          <OutlineButton label={TRACKER_BUTTONS.edit} onClick={onEdit} />
        ) : null}

        {card.rejoinOn ? (
          <PrimaryButton label={TRACKER_BUTTONS.rejoin} onClick={onRejoin} />
        ) : null}

        {/*
          "Pay damages" IS DRAWN AND REFUSED. There is no endpoint that pays a
          damages charge: `POST /me/offer/accept` bills the hostel fee and
          nothing else (`AccommodationBillingService::billHostelFee`), and
          pointing this at it would charge a student the wrong thing. The repo's
          rule for a drawn control with no endpoint is neither to hide it nor to
          stub a success but to keep its place, keep its label and refuse the
          press in the canvas's own dim treatment — the same treatment "Add
          hall" carries on the staff rail. The signature that closes it is in the
          report.
        */}
        {card.damages === null ? null : (
          <PrimaryButton
            label={TRACKER_BUTTONS.payDamages}
            enabled={false}
            onClick={onPayDamages}
          />
        )}

        {card.withdrawOn ? (
          <DangerTextButton
            label={TRACKER_BUTTONS.withdraw}
            onClick={onWithdraw}
          />
        ) : null}
      </div>
    </AccCard>
  )
}
