"use client"

import { useState } from "react"

import {
  PAY_BUSY_LINE,
  PAY_HELD_LINE,
  PAY_METHODS,
  payDoneLine,
  payFailedLine,
  payMethodNote,
  payTitle,
  type PayPhase,
  type PayVariant,
} from "@/modules/learn/data/accommodationPay"
import type { AcceptOfferMethod } from "@/services/myAccommodationApi"
import {
  AccommodationDialog,
  DialogFooter,
} from "@/modules/learn/components/accommodation/AccommodationDialog"
import {
  Chip,
  RefusalBox,
} from "@/modules/learn/components/accommodation/controls"

/**
 * The student pay dialog, as drawn, for both of its call sites.
 *
 * B80 #2 authorises it on the Payments page as well as here, and the two
 * drawings differ in three strings only, which `accommodationPay` holds. The
 * `variant` prop is which of the two is being drawn.
 *
 * ===================================================================
 * IT HAS NO CALL SITE YET, AND THAT IS NOT AN OVERSIGHT
 * ===================================================================
 * The canvas opens this dialog from exactly three controls and every one of
 * them is a control that cannot be drawn today:
 *
 *   · "Accept & pay ₦{fee}" on the offer card (js:729). Its central figure is
 *     the hall's per-session fee, and `/accommodation/me/application` does not
 *     serialise it — `paidAmountMinor` is what was paid, which is null while
 *     there is an offer to pay. The LABEL is the figure, so neither the button
 *     nor the dialog's own title can be written.
 *   · "Pay damages" on the tracker card (js:721, `CHECKED_OUT` with an unpaid
 *     DAMAGES charge). There is no `/me` charges read at all, so the reference,
 *     the amount and the place the dialog's subtitle names are all absent.
 *   · the Payments page's own invoice dialog (SA:1101, `variant: "invoice"`),
 *     which belongs to the `payments` module — `MODULE_SURFACE_BUILT` has no
 *     screens for it yet.
 *
 * So it is lifted and pre-positioned, as this repo pre-positions a lift behind
 * the module gate, and the three reads that would reach it are in the slice
 * report with their signatures. It is NOT wired to a control invented for it:
 * the drawn way in is a button whose own text is a figure nobody serves.
 *
 * THE CANVAS-ONLY TOGGLES ARE NOT LIFTED. "Make the next payment fail" and
 * "Bank sends ₦500 short" are labelled canvas-only in the drawing.
 *
 * THE TEST-MODE BANNER AND THE PROCESSING-FEE LINE ARE WITHHELD, not removed:
 * both are read from the school's gateway configuration in the canvas, and
 * there is no gateway-config read in this codebase to drive them. Drawing
 * either one unconditionally would be a claim about the school's setup.
 *
 * `busy` AND `done` DESCRIBE A TRANSITION THIS CLIENT CANNOT OBSERVE, and that
 * is the single largest divergence between the drawn dialog and the real money
 * path. `POST /me/offer/accept` opens a gateway checkout and returns its URL;
 * the bed is confirmed by the payment-verification hook, minutes later and
 * elsewhere. So a dialog that walked `busy` → `done` off its own request would
 * hand the student a receipt the server has not issued. Both phases are built
 * as drawn and are driven by the CALLER, which is why this component takes
 * `phase` rather than owning it — and the question of what replaces them when
 * the student leaves for the gateway and comes back on a callback is in the
 * slice report, unanswered, for both call sites.
 */
export function PayDialog({
  variant,
  phase,
  amount,
  what,
  reference,
  refusal,
  onPay,
  onClose,
}: {
  variant: PayVariant
  phase: PayPhase
  /** The figure, already formatted: "₦180,000". */
  amount: string
  /** "Hostel fee · Moremi Hall A104" — what is being paid for. */
  what: string
  /** The receipt, on `done`. */
  reference: string
  /**
   * The server's own refusal, shown in the `paused` box.
   *
   * B80 #2's ruled sentence is what `PaymentService` sends for an incomplete
   * gateway, so what arrives here IS that sentence; the ruled constant is the
   * fallback for a refusal that carried no words, and the two must never
   * drift.
   */
  refusal: string | null
  onPay: (method: AcceptOfferMethod) => void
  onClose: () => void
}) {
  const [method, setMethod] = useState<AcceptOfferMethod>(PAY_METHODS[0].value)

  const choosing = phase === "choose" || phase === "failed"

  return (
    <AccommodationDialog
      title={payTitle(phase, amount)}
      sub={what}
      label={payTitle(phase, amount)}
      onClose={onClose}
    >
      {choosing ? (
        <>
          {phase === "failed" ? (
            <RefusalBox>{payFailedLine(variant)}</RefusalBox>
          ) : null}

          <div
            style={{
              display: "flex",
              gap: 6,
              flexWrap: "wrap",
              marginTop: 16,
            }}
          >
            {PAY_METHODS.map((option) => (
              <Chip
                key={option.value}
                label={option.label}
                selected={method === option.value}
                onSelect={() => setMethod(option.value)}
              />
            ))}
          </div>

          <div style={{ fontSize: 12, color: "var(--txt4)", marginTop: 8 }}>
            {payMethodNote(method)}
          </div>

          <DialogFooter
            goLabel="Pay now"
            goEnabled
            onCancel={onClose}
            onGo={() => onPay(method)}
          />
        </>
      ) : null}

      {phase === "paused" && refusal !== null ? (
        <>
          <RefusalBox>{refusal}</RefusalBox>
          <AcknowledgeRow label="OK" onClick={onClose} />
        </>
      ) : null}

      {phase === "busy" ? (
        <div
          style={{
            fontSize: 13,
            color: "var(--txt2)",
            padding: "26px 0",
            textAlign: "center",
          }}
        >
          {PAY_BUSY_LINE}
        </div>
      ) : null}

      {phase === "done" ? (
        <>
          <div
            style={{
              fontSize: 13,
              color: "var(--txt2)",
              marginTop: 14,
              lineHeight: 1.55,
            }}
          >
            {payDoneLine(variant, reference)}
          </div>
          <AcknowledgeRow label="Done" onClick={onClose} />
        </>
      ) : null}

      {phase === "held" ? (
        <>
          <div
            style={{
              fontSize: 13,
              color: "var(--txt2)",
              marginTop: 14,
              lineHeight: 1.55,
            }}
          >
            {PAY_HELD_LINE}
          </div>
          <AcknowledgeRow label="OK" onClick={onClose} />
        </>
      ) : null}
    </AccommodationDialog>
  )
}

/** The right-aligned single button the three terminal phases close on. */
function AcknowledgeRow({
  label,
  onClick,
}: {
  label: string
  onClick: () => void
}) {
  return (
    <div style={{ display: "flex", marginTop: 18 }}>
      <button
        type="button"
        onClick={onClick}
        style={{
          border: 0,
          font: "inherit",
          marginLeft: "auto",
          background: "var(--accent)",
          color: "#fff",
          fontSize: 13,
          fontWeight: 500,
          padding: "10px 18px",
          borderRadius: 11,
          cursor: "pointer",
          whiteSpace: "nowrap",
        }}
      >
        {label}
      </button>
    </div>
  )
}
