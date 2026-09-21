"use client"

import { ConfirmBeat } from "@/modules/portal/components/ConfirmBeat"
import {
  HELD_EMPTY,
  HELD_SUB,
  HELD_TITLE,
  acceptConfirm,
  refundConfirm,
  type BillingInvoice,
  type BillingStat,
  type HeldRow,
} from "@/modules/portal/data/billing"
import { useDelayed } from "@/modules/portal/useDelayed"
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
                  {/* Only where the endpoint will honour it: a hold that is
                      not a shortfall has nothing to write off, and is offered
                      the refund alone (D-36(7)). */}
                  {h.canAccept && (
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
                    Refund &amp; re-invoice
                  </button>
                </div>
              </div>
            )
          })}
        </div>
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
