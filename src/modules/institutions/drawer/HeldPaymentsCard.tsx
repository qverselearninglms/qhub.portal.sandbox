"use client"

import { errorMessage } from "@/lib/api-error"
import { RECOVERY_LINES } from "@/lib/auth/recovery"
import { usePlatformPermissions } from "@/lib/auth/platform-permissions"
import { dayYearTimeWat } from "@/lib/datetime"
import { naira } from "@/modules/institutions/drawer/SettlementsTab"
import {
  useHeldPayments,
  useMarkHeldRefunded,
} from "@/modules/platform-held-payments/hooks/use-platform-held-payments"
import type { HeldPayment } from "@/modules/platform-held-payments/types"
import { useConfirm } from "@/modules/platform-shared/ConfirmProvider"

/**
 * THE HELD-PAYMENT QUEUE — S7.10's "Held payments" card (markup at
 * Marketing Intelligence.dc.html:3433-3437, view model gateway.js:203-207).
 *
 * A HOLD IS A PAYMENT QVERSE DID NOT ACCEPT. The gateway reported a
 * different amount from the invoice, so nothing settled and the money sits
 * with the provider; the bursary sends it back outside Qverse and this
 * records that it happened. The drawn note says so in as many words and is
 * rendered verbatim.
 *
 * IT LIVES ON INFRASTRUCTURE, BESIDE ITS SIBLINGS. S7.10's dedicated
 * Payments tab is not built — DrawerMenu has no `payments` key — and the
 * rest of this family (the gateway keys card, the settlement accounts and
 * routes) already ships here. The build order calls that slice "largely
 * relocation-plus-extension"; this card relocates with them when it lands,
 * rather than waiting in a module nothing mounts.
 *
 * ===================================================================
 * ONE DRAWN ROW STATE IS REACHED BY A DIFFERENT CAUSE THAN DRAWN
 * ===================================================================
 * The canvas draws a REFUNDED row, from a fixture whose holds carry a
 * `refundedAt`. In production a refund recorded from THIS card moves the
 * payment to REFUNDED — and a payment that is not PENDING is not held — so
 * the row LEAVES the queue rather than sitting in it marked refunded.
 *
 * The state is still reachable, by the other cause: `refundedMinor` and
 * `refundedAt` populate when the hold's mismatch run carries
 * `gateway_refund`, which is the PROVIDER having sent the money back by
 * itself. So the row is drawn as drawn, and what it means is "the gateway
 * refunded this", not "somebody here did".
 */

/** `p.who` (:3437) — "Chinedu Okafor · UNILAG/2026/04412". */
export function heldPayer(payment: HeldPayment): string {
  const name = payment.payer.name.trim()
  const identifier = (payment.payer.identifier ?? "").trim()

  return [name === "" ? "Unknown payer" : name, identifier]
    .filter((part) => part !== "")
    .join(" · ")
}

/**
 * `p.fee` — and the one nullable the canvas does not account for: a fee
 * deleted after its payment was taken leaves the join with nothing to say,
 * and the row still has to render. The same sentence the statement lines
 * use for the same hole.
 */
export function heldFee(payment: HeldPayment): string {
  return payment.fee.name ?? "Fee no longer on the schedule"
}

/**
 * `p.recv` — "unreadable" when the gateway reported no amount (:203).
 *
 * THE WORD IS THE CANVAS'S and the reason is a rule: a money surface may
 * never print a guessed figure, so there is no fallback zero here.
 */
export function heldReceived(payment: HeldPayment): string {
  return payment.receivedMinor === null
    ? "unreadable"
    : naira(payment.receivedMinor)
}

/** `billed {x} · received {y}` (:3437). */
export function heldFigures(payment: HeldPayment): string {
  return `billed ${naira(payment.expectedMinor)} · received ${heldReceived(payment)}`
}

/** `p.status` and `p.tone` (:206), which move together. */
export function heldStatus(payment: HeldPayment): {
  label: string
  tone: string
} {
  return payment.refundedAt === null
    ? { label: "HELD · AMOUNT MISMATCH", tone: "var(--warn)" }
    : { label: "REFUNDED", tone: "var(--txt3)" }
}

/** `p.held` — "Held {when}". Empty when the moment cannot be read. */
export function heldSinceLine(payment: HeldPayment): string {
  if (payment.heldSince === null) return ""

  const when = dayYearTimeWat(payment.heldSince)

  return when === "" ? "" : `Held ${when}`
}

/**
 * `p.refd` (:204) — the gateway's own refund, read back.
 *
 * THE CANVAS'S "by {who}" IS DROPPED, because the name is not on the wire
 * and inventing one would be worse than omitting it: this row is a refund
 * the PROVIDER made, so there is no operator to name, and a console refund
 * (which does have an operator, in the central trail) removes the row
 * instead of reaching here. Each segment goes with its separator, as the
 * adjustment log's sub-line does.
 */
export function heldRefundLine(payment: HeldPayment): string {
  if (payment.refundedAt === null) return ""

  const when = dayYearTimeWat(payment.refundedAt)
  const figure =
    payment.refundedMinor === null
      ? "amount not reported by the gateway"
      : naira(payment.refundedMinor)

  return [when === "" ? "" : `Refunded ${when}`, figure]
    .filter((part) => part !== "")
    .join(" · ")
}

/** The drawn confirm (:205), both of its amount branches. */
export function heldConfirmBody(payment: HeldPayment): string {
  const arrived =
    payment.receivedMinor === null
      ? "the gateway didn't report an amount"
      : naira(payment.receivedMinor)

  return `The bursary has paid back what arrived (${arrived}) outside Qverse. This is a record only — no money moves through Qverse, and it never appears on a remittance statement.`
}

const SUB: React.CSSProperties = {
  fontSize: 11.5,
  color: "var(--txt3)",
  marginTop: 3,
}

export function HeldPaymentsCard({ tenantId }: { tenantId: number }) {
  const { can } = usePlatformPermissions()
  const confirm = useConfirm()

  const queue = useHeldPayments(tenantId)
  const mark = useMarkHeldRefunded()

  /*
   * THE ACT'S GRANT AND NOT THE CARD'S. The queue loads on
   * `infrastructure.read` with the rest of the tab; recording a refund is
   * `settlements.remit`, which the route enforces — so an operator who can
   * read the tab but not move money sees the queue and is offered nothing
   * to press, rather than a button the server answers 403 to.
   */
  const mayAct = can("settlements.remit")

  function askThenMark(payment: HeldPayment) {
    void confirm({
      title: `Mark ${payment.reference} refunded?`,
      body: heldConfirmBody(payment),
      label: "Mark refunded",
    }).then((agreed) => {
      if (agreed !== true) return

      mark.mutate({ tenantId, paymentId: payment.paymentId })
    })
  }

  const rows = queue.data ?? []

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 20,
        boxShadow: "var(--shadow-card)",
        padding: "18px 22px",
      }}
    >
      <div style={{ fontSize: 15, fontWeight: 600 }}>Held payments</div>
      <div
        style={{
          fontSize: 12,
          color: "var(--txt3)",
          marginTop: 2,
          lineHeight: 1.5,
        }}
      >
        The gateway reported a different amount from the invoice, so the payment
        wasn&apos;t accepted. The bursary refunds what arrived, then marks it
        here.
      </div>

      {queue.isPending && (
        <div style={{ ...SUB, color: "var(--txt4)" }}>Loading…</div>
      )}

      {queue.error !== null && (
        <div style={{ ...SUB, color: "var(--neg)" }}>
          {errorMessage(queue.error, RECOVERY_LINES.FAILED)}
        </div>
      )}

      {/* "Nothing held." IS NOT THE LOADING OR THE FAILED STATE: a card
          that said a school had nothing held while its own read was in
          flight would be stating something it does not know. */}
      {!queue.isPending && queue.error === null && rows.length === 0 && (
        <div
          style={{ fontSize: 12.5, color: "var(--txt4)", padding: "10px 0 0" }}
        >
          Nothing held.
        </div>
      )}

      {rows.map((payment) => {
        const status = heldStatus(payment)
        const since = heldSinceLine(payment)
        const refunded = heldRefundLine(payment)

        return (
          <div
            key={payment.paymentId}
            style={{
              padding: "11px 0",
              borderBottom: "1px solid var(--line)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                flexWrap: "wrap",
              }}
            >
              <span
                style={{
                  fontFamily: "'Geist Mono', monospace",
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                {payment.reference}
              </span>
              <span
                style={{
                  fontFamily: "'Geist Mono', monospace",
                  fontSize: 9.5,
                  letterSpacing: ".06em",
                  color: status.tone,
                }}
              >
                {status.label}
              </span>

              {/* `p.actOn` — nothing to decide on a row the gateway has
                  already refunded. */}
              {payment.refundedAt === null && mayAct && (
                <button
                  type="button"
                  onClick={() => askThenMark(payment)}
                  disabled={mark.isPending}
                  aria-label={`Mark ${payment.reference} refunded`}
                  style={{
                    marginLeft: "auto",
                    fontSize: 12,
                    color: "var(--accent)",
                    border: "1px solid var(--accent-brd)",
                    borderRadius: 8,
                    padding: "4px 10px",
                    cursor: mark.isPending ? "default" : "pointer",
                    background: "transparent",
                    fontFamily: "inherit",
                  }}
                >
                  Mark refunded
                </button>
              )}
            </div>

            <div style={{ fontSize: 12.5, marginTop: 3 }}>
              {`${heldPayer(payment)} · ${heldFee(payment)}`}
            </div>
            <div
              style={{
                fontFamily: "'Geist Mono', monospace",
                fontSize: 11,
                color: "var(--txt3)",
                marginTop: 2,
              }}
            >
              {heldFigures(payment)}
            </div>
            {since !== "" && <div style={SUB}>{since}</div>}
            {refunded !== "" && (
              <div style={{ fontSize: 11.5, color: "var(--txt3)" }}>
                {refunded}
              </div>
            )}
          </div>
        )
      })}

      {mark.error !== null && (
        <div style={{ ...SUB, color: "var(--neg)" }}>
          {errorMessage(mark.error, RECOVERY_LINES.FAILED)}
        </div>
      )}

      {/* :3430, verbatim — the rule that makes this card a record rather
          than a refund, for every provider. */}
      <div
        style={{
          fontSize: 11.5,
          color: "var(--txt3)",
          marginTop: 6,
          lineHeight: 1.55,
        }}
      >
        Refunds are records for every provider: the bursary refunds outside
        Qverse, then marks it refunded. Qverse never calls a provider&apos;s
        refund API.
      </div>
    </div>
  )
}
