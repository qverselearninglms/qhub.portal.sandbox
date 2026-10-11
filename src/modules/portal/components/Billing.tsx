"use client"

import { ConfirmBeat } from "@/modules/portal/components/ConfirmBeat"
import { Modal } from "@/modules/portal/components/Modal"
import {
  HELD_EMPTY,
  HELD_GATEWAY_REFUND_PILL,
  HELD_MATCH_EMPTY,
  HELD_MATCH_LABEL,
  HELD_MATCH_UNREADABLE,
  HELD_REFUND_HELPER,
  HELD_SUB,
  HELD_TITLE,
  acceptConfirm,
  matchCandidates,
  matchRefusal,
  matchTitle,
  pickerDismiss,
  refundConfirm,
  type BillingInvoice,
  type BillingStat,
  type HeldRow,
} from "@/modules/portal/data/billing"
import { useDelayed } from "@/modules/portal/useDelayed"
import { errorMessage } from "@/lib/api-error"
import {
  heldPaymentsApi,
  heldPaymentsKeys,
  retryHeldRead,
} from "@/services/heldPaymentsApi"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"

/**
 * The institution's Billing view, lifted from the bundle 25 canvas and
 * extended by bundle 66 (Institution Portal.dc.html:1351-1369).
 *
 * Two ledgers, in the order the canvas stacks them. Above: held payments —
 * student money that arrived in the wrong amount and is waiting for a person
 * to decide. Below: what the institution owes Qverse, which is the platform
 * billing the institution and a different ledger entirely; its subtitle says
 * how the charge is computed and how it is paid, and its footer sends invoice
 * queries through Support with the reference, because the platform team reads
 * the same ledger and a reference is the whole difference between a fast
 * answer and a slow one.
 *
 * Nothing crosses between them: an accepted student payment changes what the
 * institution has collected, never what Qverse has invoiced it.
 */

const GRID = "130px minmax(0,1.6fr) 130px 110px 110px 110px"

const HELD_GRID = "110px minmax(0,1.3fr) minmax(0,1.5fr) 120px auto"

/** Which row is one beat from being decided, and which way. */
type HeldBeat = { row: HeldRow; kind: "accept" | "refund" }

export function Billing({
  stats,
  invoices,
  loading = false,
  held = null,
  heldLoading = false,
  heldFailed = false,
  heldBusy = null,
  onAcceptHeld,
  onRefundHeld,
}: {
  stats: BillingStat[]
  invoices: BillingInvoice[]
  /** True while the ledger request is in flight — see useDelayed. */
  loading?: boolean
  /**
   * The held queue, or null when this session may not read it.
   *
   * The list is gated on payments.manage, which not every account that reaches
   * this view holds; the card is then not drawn at all rather than shown
   * empty, because "Nothing held" is a claim about the queue and a refusal is
   * not one (HeldPaymentController::requirePaymentsManager).
   */
  held?: HeldRow[] | null
  heldLoading?: boolean
  /**
   * True when the read failed rather than answered.
   *
   * The card is still drawn — a bursar with money in the queue must not be
   * told by omission that there is none — but it says nothing about what is
   * in it. The page puts the server's own words in the bell.
   */
  heldFailed?: boolean
  /** The payment whose decision is with the server, if any. */
  heldBusy?: number | null
  onAcceptHeld?: (row: HeldRow) => void
  onRefundHeld?: (row: HeldRow) => void
}) {
  const slowLoad = useDelayed(loading)
  const slowHeld = useDelayed(heldLoading)
  const [beat, setBeat] = useState<HeldBeat | null>(null)
  // The row whose picker is open, if any. Separate from `beat` above because
  // it is not one: ruling 4's control decides nothing until a fee is chosen
  // inside the dialog, and the dialog it opens is a choice rather than a
  // confirm (README:1458-1460).
  const [picking, setPicking] = useState<HeldRow | null>(null)

  const copy =
    beat === null
      ? null
      : beat.kind === "accept"
        ? acceptConfirm(beat.row)
        : refundConfirm(beat.row)

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {held !== null && (
        <div
          style={{
            background: "var(--card)",
            borderRadius: 20,
            padding: "18px 22px",
            boxShadow: "var(--shadow-card)",
            borderLeft: "3px solid var(--warn)",
          }}
        >
          <div style={{ fontSize: 14, fontWeight: 600 }}>{HELD_TITLE}</div>
          <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 2 }}>
            {HELD_SUB}
          </div>

          {slowHeld && (
            <div
              style={{
                fontSize: 12.5,
                color: "var(--txt4)",
                padding: "14px 0 4px",
              }}
            >
              Loading…
            </div>
          )}

          {/* Not while a read is out and not after one failed: an empty
              queue, an unread one and an unreadable one are three different
              facts, and only the first of them is this sentence. */}
          {!heldLoading && !heldFailed && held.length === 0 && (
            <div
              style={{
                fontSize: 12.5,
                color: "var(--txt4)",
                padding: "14px 0 4px",
              }}
            >
              {HELD_EMPTY}
            </div>
          )}

          {held.map((h) => {
            const busy = heldBusy === h.paymentId

            return (
              <div
                key={h.paymentId}
                style={{
                  display: "grid",
                  gridTemplateColumns: HELD_GRID,
                  columnGap: 14,
                  alignItems: "center",
                  padding: "12px 0",
                  borderBottom: "1px solid var(--line)",
                  fontSize: 12.5,
                }}
              >
                <div
                  className="portal-mono"
                  style={{ fontSize: 11, color: "var(--txt3)" }}
                >
                  {h.ref}
                </div>
                <div>
                  <div style={{ fontWeight: 500 }}>{h.payer}</div>
                  <div
                    style={{
                      fontSize: 11,
                      color: "var(--txt4)",
                      marginTop: 1,
                    }}
                  >
                    {h.fee}
                  </div>
                </div>
                <div
                  className="portal-mono"
                  style={{ fontSize: 11.5, color: "var(--txt2)" }}
                >
                  {h.amounts}
                </div>
                <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>
                  {h.since}
                </div>
                <div
                  style={{
                    display: "flex",
                    gap: 8,
                    justifyContent: "flex-end",
                  }}
                >
                  {/* Bundle 67 ruling 11 (README:1481-1483): a hold the
                      gateway refunded on its own "joins Held payments with a
                      REFUNDED-BY-GATEWAY pill (muted), record-only, no
                      actions". It stands where the two buttons would be,
                      because it is what the row says instead of them, and it
                      takes the ledger below's muted status chip whole —
                      --txt4 on --panel, the one this view already draws for
                      a row nobody is being asked to act on. No second pill
                      geometry is invented for it. */}
                  {h.recordOnly && (
                    <span
                      className="portal-mono"
                      style={{
                        fontSize: 9.5,
                        letterSpacing: ".07em",
                        padding: "3px 9px",
                        borderRadius: 999,
                        color: "var(--txt4)",
                        background: "var(--panel)",
                      }}
                    >
                      {HELD_GATEWAY_REFUND_PILL}
                    </span>
                  )}
                  {/* Only where the endpoint will honour it (`canAccept`),
                      which since bundle 67 ruling 3 (README:1455-1457) is two
                      kinds of hold, not one: the shortfall this card shipped
                      with, and an overpayment on an already-paid fee, where
                      the ruling gives an accept body of its own — "Accepting
                      records the extra ₦{n} as a credit on the account". That
                      overturns D-36(6), which withheld the control from those
                      rows. Every other hold still has nothing to write off
                      and is offered the refund alone (D-36(7)), and a
                      record-only row is offered neither — ruling 11 leaves it
                      the pill above. The button's own words do not change
                      between the two: the confirm behind it does
                      (acceptConfirm). */}
                  {!h.recordOnly && h.canAccept && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setBeat({ row: h, kind: "accept" })}
                      style={{
                        fontSize: 11.5,
                        fontWeight: 500,
                        color: busy ? "var(--txt4)" : "var(--accent)",
                        background: "transparent",
                        border: `1px solid ${busy ? "var(--line-strong)" : "var(--accent-brd)"}`,
                        borderRadius: 8,
                        padding: "6px 12px",
                        cursor: busy ? "default" : "pointer",
                        whiteSpace: "nowrap",
                        fontFamily: "inherit",
                      }}
                    >
                      Accept as paid
                    </button>
                  )}
                  {/* Bundle 67 ruling 4 (README:1458-1460): "Reference
                      mismatch: one action, "Match to invoice…" (picker),
                      plus record-refund." That overturns D-36(7) for this
                      one hold — a currency mismatch keeps the record alone,
                      because "we hold no FX" is the same ruling's other
                      sentence and no rate exists here to convert one with.
                      Offered on the exact shape the endpoint honours and on
                      no superset of it (`canMatch`). The record-only guard
                      beside it is redundant BY CONSTRUCTION and kept for the
                      same reason the accept's is (`HeldRow.recordOnly`): a
                      hold naming "gateway_refund" is not the exact shape
                      `canMatch` admits, so this control was already
                      withheld — but ruling 11's "no actions" is a rule about
                      the row and not a consequence of this one's gate, and
                      the three controls state it identically. It takes
                      the accept's treatment whole: it is this row's primary
                      action, standing where that one stands, and the two are
                      never drawn together — no hold is both. */}
                  {!h.recordOnly && h.canMatch && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setPicking(h)}
                      style={{
                        fontSize: 11.5,
                        fontWeight: 500,
                        color: busy ? "var(--txt4)" : "var(--accent)",
                        background: "transparent",
                        border: `1px solid ${busy ? "var(--line-strong)" : "var(--accent-brd)"}`,
                        borderRadius: 8,
                        padding: "6px 12px",
                        cursor: busy ? "default" : "pointer",
                        whiteSpace: "nowrap",
                        fontFamily: "inherit",
                      }}
                    >
                      {HELD_MATCH_LABEL}
                    </button>
                  )}
                  {/* Withheld from a record-only row for the same ruling:
                      the gateway has already sent the money back, so there
                      is nothing left for a person here to record. */}
                  {!h.recordOnly && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setBeat({ row: h, kind: "refund" })}
                      style={{
                        fontSize: 11.5,
                        color: busy ? "var(--txt4)" : "var(--txt3)",
                        background: "transparent",
                        border: "1px solid var(--line-strong)",
                        borderRadius: 8,
                        padding: "6px 12px",
                        cursor: busy ? "default" : "pointer",
                        whiteSpace: "nowrap",
                        fontFamily: "inherit",
                      }}
                    >
                      Mark refunded
                    </button>
                  )}
                  {/* Bundle 67 ruling 5 (README:1461-1463): a row whose
                      received amount cannot be read offers the record and
                      this, and nothing else — Accept is already withheld
                      from it by `canAccept`. It is the gateway's record,
                      not ours, so it opens away from the portal; and it is
                      a read, so a decision still out on this row does not
                      mute it the way the record's own button is muted.
                      Nothing draws a link on this card, so it takes the
                      treatment of the button beside it whole rather than a
                      second one invented for it.

                      ITS NAME COMES OFF THE ROW SINCE B84 (`gatewayLabel`),
                      not from a constant here: Design rules the label names
                      the provider the PAYMENT was taken through, so a Credo
                      row still reads "Open in Credo" and a Global Pay one
                      reads "Open in Global Pay". Both halves are tested, and
                      a link whose provider cannot be named is not drawn at
                      all, because there would be no words to put on it. */}
                  {h.gatewayUrl !== null && h.gatewayLabel !== null && (
                    <a
                      href={h.gatewayUrl}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        display: "inline-block",
                        fontSize: 11.5,
                        color: "var(--txt3)",
                        background: "transparent",
                        border: "1px solid var(--line-strong)",
                        borderRadius: 8,
                        padding: "6px 12px",
                        whiteSpace: "nowrap",
                        fontFamily: "inherit",
                        textDecoration: "none",
                      }}
                    >
                      {h.gatewayLabel}
                    </a>
                  )}
                </div>
              </div>
            )
          })}

          {/* The ruled helper on "Mark refunded" (README:1450-1453). Neither
              the README nor the canvas draws it, so it takes the card's own
              caption treatment whole — the same three values the loading and
              empty lines above use, not a fourth one invented for it. Drawn
              under the actions and only while there are actions: it explains
              a control, and a queue with no rows in it has none. Nor has a
              queue of nothing but record-only rows, which ruling 11
              (README:1481-1483) leaves no action at all — the same test the
              line already applied, asked of the rows rather than their
              count. */}
          {held.some((h) => !h.recordOnly) && (
            <div
              style={{
                fontSize: 12.5,
                color: "var(--txt4)",
                padding: "14px 0 4px",
              }}
            >
              {HELD_REFUND_HELPER}
            </div>
          )}
        </div>
      )}

      {picking !== null && (
        <MatchPicker row={picking} onClose={() => setPicking(null)} />
      )}

      {beat !== null && copy !== null && (
        <ConfirmBeat
          title={copy.title}
          body={copy.body}
          label={copy.label}
          onCancel={() => setBeat(null)}
          onConfirm={() => {
            if (beat.kind === "accept") onAcceptHeld?.(beat.row)
            else onRefundHeld?.(beat.row)

            setBeat(null)
          }}
        />
      )}

      <div
        style={{
          background: "var(--card)",
          borderRadius: 20,
          padding: 4,
          boxShadow: "var(--shadow-card)",
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
        }}
      >
        {stats.map((k, i) => (
          <div
            key={k.label}
            style={{
              padding: "18px 20px",
              borderRight:
                i === stats.length - 1 ? "none" : "1px solid var(--line)",
            }}
          >
            <div
              style={{ fontSize: 13, color: "var(--txt3)", marginBottom: 7 }}
            >
              {k.label}
            </div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
              <div
                style={{
                  fontSize: 23,
                  fontWeight: 600,
                  letterSpacing: "-0.02em",
                  color: "var(--txt)",
                }}
              >
                {k.value}
              </div>
              <div style={{ fontSize: 12.5, color: "var(--txt4)" }}>
                {k.delta}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div
        style={{
          background: "var(--card)",
          borderRadius: 20,
          boxShadow: "var(--shadow-card)",
          padding: "20px 22px",
        }}
      >
        <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 2 }}>
          Invoices from Qverse
        </div>
        <div style={{ fontSize: 12, color: "var(--txt3)", marginBottom: 14 }}>
          Billed per student per academic session at your negotiated rate ·
          payment by bank transfer, reconciled within a day
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: GRID,
            columnGap: 14,
            padding: "8px 4px",
            borderBottom: "1px solid var(--line-strong)",
            fontSize: 10.5,
            letterSpacing: ".09em",
            color: "var(--txt4)",
            fontWeight: 600,
          }}
        >
          <div>REF</div>
          <div>DESCRIPTION</div>
          <div>AMOUNT</div>
          <div>ISSUED</div>
          <div>DUE</div>
          <div style={{ textAlign: "right" }}>STATUS</div>
        </div>

        {slowLoad && (
          <div
            style={{
              padding: "26px 4px",
              fontSize: 13,
              color: "var(--txt4)",
              textAlign: "center",
            }}
          >
            Loading…
          </div>
        )}

        {invoices.map((b) => {
          const paid = b.status === "PAID"
          // A cancelled invoice: shown so an institution can tell it was
          // withdrawn, but owed by nobody and settled by nobody.
          const cancelled = b.status === "VOID"

          return (
            <div
              key={b.ref}
              style={{
                display: "grid",
                gridTemplateColumns: GRID,
                columnGap: 14,
                alignItems: "center",
                padding: "12px 4px",
                fontSize: 13,
                borderBottom: "1px solid var(--line)",
              }}
            >
              <div
                className="portal-mono"
                style={{ fontSize: 11.5, color: "var(--txt3)" }}
              >
                {b.ref}
              </div>
              <div
                style={{
                  color: "var(--txt2)",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {b.desc}
              </div>
              <div
                className="portal-mono"
                style={{
                  fontSize: 12.5,
                  fontWeight: 500,
                  // Struck through: the figure is what the invoice said, not
                  // what anybody owes.
                  textDecoration: cancelled ? "line-through" : "none",
                  color: cancelled ? "var(--txt4)" : "var(--txt)",
                }}
              >
                {b.amount}
              </div>
              <div style={{ fontSize: 12.5, color: "var(--txt3)" }}>
                {b.issued}
              </div>
              {/* A settled invoice's date recedes; one still owed stays
                  readable, because only that one is a deadline. */}
              <div
                style={{
                  fontSize: 12.5,
                  color: paid ? "var(--txt4)" : "var(--txt3)",
                }}
              >
                {b.due}
              </div>
              <div style={{ textAlign: "right" }}>
                <span
                  className="portal-mono"
                  style={{
                    fontSize: 9.5,
                    letterSpacing: ".07em",
                    padding: "3px 9px",
                    borderRadius: 999,
                    color: cancelled
                      ? "var(--txt4)"
                      : paid
                        ? "var(--accent)"
                        : "var(--warn)",
                    background: cancelled
                      ? "var(--panel)"
                      : paid
                        ? "var(--accent-soft)"
                        : "var(--warn-bg)",
                  }}
                >
                  {b.status}
                </span>
              </div>
            </div>
          )
        })}

        <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 12 }}>
          Queries about an invoice go through Support — reference the invoice
          number and the platform team sees the same ledger.
        </div>
      </div>
    </div>
  )
}

/**
 * Ruling 4's picker (README:1458-1460).
 *
 * "Reference mismatch: one action, "Match to invoice…" (picker), plus
 * record-refund." A hold for the reference is not about how much arrived but
 * about WHICH FEE it is for, and the registry — who can see both the gateway
 * and the payer's fees — says which. The picker is that saying: the payer's
 * own fees, only the ones this payment settles in full, and the decision is
 * the click on one of them.
 *
 * NOTHING DRAWS THIS DIALOG. The ruling names the control and the picker and
 * stops, so every value in here is taken whole from something already drawn
 * on this surface rather than authored: the portal's shared Modal shell at
 * the width the card's confirms use, the confirm's own title and body
 * treatments, the held row's fee cell and mono figure for each fee offered,
 * the confirm's refusal box, and its Cancel. Recorded as a design gap at the
 * wave's close; no new visual language is invented for it here.
 *
 * EACH FEE IS THE BUTTON. There is no second "confirm" step and no confirm
 * label, because the canvas's rule for one is that the label repeats the act
 * rather than saying "Confirm" (ConfirmBeat) — and a row naming the fee and
 * the figure it expects repeats the act exactly. A confirm behind it would be
 * a label nobody has drawn and a beat the ruling does not ask for.
 *
 * IT DOES ITS OWN READ AND ITS OWN WRITE. The card's other two decisions are
 * handed up to the page as callbacks, where the bell and the queue's query
 * live; this one is not, because the page's own file is held by five other
 * slices of this wave and a control wired to nothing is a dead control. What
 * it cannot do from here is leave a receipt: the bell is the page's state
 * (portal/page.tsx), so a match that succeeds closes the dialog and refreshes
 * the queue — where the row it decided is gone, which is the honest half of
 * the answer — and the toast the endpoint's own `matchedMinor` is for waits
 * on a slice that owns that file.
 */
export function MatchPicker({
  row,
  onClose,
}: {
  row: HeldRow
  onClose: () => void
}) {
  const qc = useQueryClient()
  const [failure, setFailure] = useState<string | null>(null)

  // Opened with the dialog, not with the card: three requests per row, for a
  // dialog most rows never open, is what reading it any earlier would cost
  // (heldPaymentsApi.payerInvoices). A 403 is not retried, for the reason the
  // queue's own read gives (retryHeldRead).
  const fees = useQuery({
    queryKey: heldPaymentsKeys.payerInvoices(row.paymentId),
    queryFn: () => heldPaymentsApi.payerInvoices(row.paymentId),
    retry: retryHeldRead,
  })

  const match = useMutation({
    mutationFn: (invoiceId: number) =>
      heldPaymentsApi.match(row.paymentId, invoiceId),
    // The queue is re-read and the dialog closes: the payment is COMPLETED
    // and off the queue, so there is nothing left in here to decide.
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: heldPaymentsKeys.all })
      onClose()
    },
    // And a refusal keeps the dialog open and says so where the click was —
    // several of this endpoint's refusals name the fee to pick instead.
    onError: (e) => setFailure(matchRefusal(e)),
  })

  const candidates =
    fees.data === undefined ? [] : matchCandidates(fees.data, row)

  const title = matchTitle(row)

  // The dialog does not go away while the match is in flight, by any of the
  // shell's three ways out — Escape and the scrim, which are the Modal's own
  // `onClose`, and Cancel below (pickerDismiss).
  const dismiss = pickerDismiss(match.isPending, onClose)

  return (
    <Modal onClose={dismiss} width={440} label={title}>
      <div style={{ fontSize: 16, fontWeight: 600 }}>{title}</div>

      {/* The confirm's own body treatment, for the lines that stand where a
          confirm's body stands. */}
      {fees.isPending && (
        <div
          style={{
            fontSize: 12.5,
            color: "var(--txt3)",
            margin: "8px 0 18px",
            lineHeight: 1.6,
          }}
        >
          Loading…
        </div>
      )}

      {fees.isError && (
        <div
          style={{
            fontSize: 12.5,
            color: "var(--txt3)",
            margin: "8px 0 18px",
            lineHeight: 1.6,
          }}
        >
          {errorMessage(fees.error, HELD_MATCH_UNREADABLE)}
        </div>
      )}

      {/* Not while the read is out and not after it failed: no fee to offer,
          an unread list and an unreadable one are three different facts, as
          they are on the card behind this dialog. */}
      {!fees.isPending && !fees.isError && candidates.length === 0 && (
        <div
          style={{
            fontSize: 12.5,
            color: "var(--txt3)",
            margin: "8px 0 18px",
            lineHeight: 1.6,
          }}
        >
          {HELD_MATCH_EMPTY}
        </div>
      )}

      {candidates.length > 0 && (
        <div style={{ margin: "8px 0 18px" }}>
          {candidates.map((c) => (
            <button
              key={c.invoiceId}
              type="button"
              disabled={match.isPending}
              onClick={() => {
                setFailure(null)
                match.mutate(c.invoiceId)
              }}
              style={{
                display: "grid",
                gridTemplateColumns: "minmax(0,1fr) auto",
                columnGap: 14,
                alignItems: "center",
                width: "100%",
                textAlign: "left",
                padding: "12px 0",
                borderTop: "none",
                borderRight: "none",
                borderLeft: "none",
                borderBottom: "1px solid var(--line)",
                background: "transparent",
                color: "var(--txt)",
                fontSize: 12.5,
                fontFamily: "inherit",
                cursor: match.isPending ? "default" : "pointer",
              }}
            >
              {/* The fee, and beneath it the reference that tells this row
                  from the next one — the held row's own two-line cell (the
                  payer with their fee under it) with the card's reference
                  treatment on the second line, --txt3 mono at 11. Nothing
                  new is drawn: what is new is that the row is no longer
                  identified by a fee name and a figure that every offered
                  row shares. */}
              <span style={{ display: "block", minWidth: 0 }}>
                <span style={{ display: "block", fontWeight: 500 }}>
                  {c.fee}
                </span>
                <span
                  className="portal-mono"
                  style={{
                    display: "block",
                    fontSize: 11,
                    color: "var(--txt3)",
                    marginTop: 1,
                  }}
                >
                  {c.invoiceNumber}
                </span>
              </span>
              <span
                className="portal-mono"
                style={{ fontSize: 11.5, color: "var(--txt2)" }}
              >
                {c.expects}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* The refusal, in the treatment the portal's confirms already give one
          (ConfirmBeat's `failure`). */}
      {failure !== null && (
        <div
          role="alert"
          style={{
            marginBottom: 12,
            padding: "12px 16px",
            borderRadius: 11,
            background: "var(--neg-bg)",
            color: "var(--neg)",
            fontSize: 12.5,
            lineHeight: 1.55,
          }}
        >
          {failure}
        </div>
      )}

      <div style={{ display: "flex", gap: 10 }}>
        {/* Cancel goes quiet on the same gate and in the same muted
            treatment as the fee buttons above it (--txt4, no pointer), which
            is the confirm's rule applied where the confirm's `failure` is
            (ConfirmBeat, README:1216): the answer is owed where the click
            was, so the dialog stays until there is one. */}
        <button
          type="button"
          disabled={match.isPending}
          onClick={dismiss}
          style={{
            fontSize: 13,
            color: match.isPending ? "var(--txt4)" : "var(--txt2)",
            padding: "10px 6px",
            cursor: match.isPending ? "default" : "pointer",
            background: "transparent",
            border: "none",
            fontFamily: "inherit",
          }}
        >
          Cancel
        </button>
      </div>
    </Modal>
  )
}
