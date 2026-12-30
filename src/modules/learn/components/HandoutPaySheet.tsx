"use client"

import { useEscape } from "@/modules/learn/useEscape"
import { formatNaira } from "@/modules/fee-management/components/shared/currency-display"
import type { WireCourseHandout } from "@/services/handoutsApi"

/**
 * The pay sheet, lifted from Design's B214 canvas — Student · web, `pay.on`.
 *
 * WHAT IT IS. A student presses Buy on a handout row and this confirms the
 * amount, says who is being paid, states the refund position, and sends them
 * to the gateway. It is the last surface before money moves, so every sentence
 * on it is Design's, not composed here.
 *
 * === THE METHOD PICKER IS NOT HERE, AND THAT IS A FLAGGED GAP ===
 *
 * The canvas draws three buttons — Card, Bank transfer, USSD — whose only
 * effect in the canvas is the wording of the pay button ("Pay ₦2,000.00 by
 * card").
 *
 * The estate cannot honour them. `POST /handouts/{handout}/purchase` takes no
 * method, and neither does the gateway call under it:
 * `TransactPayGatewayClient::initializeCheckout()` is
 * (amount, currency, reference, email, callbackUrl) and has no channel
 * argument. The student chooses the method on TransactPay's own hosted page,
 * which is the next thing they see.
 *
 * So shipping the picker would be three controls that change a word and
 * nothing else, after which the student is asked the same question again by
 * somebody else. Dropping a drawn affordance is its own kind of wrong, so this
 * is raised with Design rather than settled here — either the picker goes,
 * or it has to reach the gateway, which is a change to the gateway client and
 * a question for TransactPay about what their link accepts.
 *
 * Until then the pay button carries the amount without the method, which is
 * the drawn string minus the clause that cannot be true.
 */
export function HandoutPaySheet({
  handout,
  busy,
  error,
  onCancel,
  onPay,
}: {
  handout: WireCourseHandout
  busy: boolean
  error: string | null
  onCancel: () => void
  onPay: () => void
}) {
  /*
   * Q114: every dismissible overlay takes Escape. NOT while `busy`, though —
   * the sheet is busy precisely while a charge is in flight, and a key that
   * closed the sheet then would leave the student looking at a course page
   * with no idea whether they had just paid.
   */
  useEscape(onCancel, !busy)

  const amount = formatNaira(handout.priceMinor / 100)

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 60,
        background: "rgba(10,14,20,.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
      }}
      onClick={busy ? undefined : onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Pay ${amount}`}
        onClick={(e) => e.stopPropagation()}
        /*
         * The panel guards the scrim's dismiss from clicks and keys raised
         * inside it. No preventDefault: a container must not swallow the
         * activation of a control within it. Escape is left out on purpose —
         * it has to reach the document listener `useEscape` installs, or this
         * overlay stops closing on it.
         */
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") e.stopPropagation()
        }}
        style={{
          width: 420,
          maxWidth: "100%",
          background: "var(--surface-solid)",
          borderRadius: 18,
          boxShadow: "var(--shadow-pop)",
          padding: "22px 24px",
        }}
      >
        <div style={{ fontSize: 17, fontWeight: 600 }}>Pay {amount}</div>

        {/*
         * WHO IS PAID, IN THE STUDENT'S OWN WORDS. Qverse is the seller of
         * record and the lecturer is paid by Qverse — the school is not in
         * this sentence at all, which is B213's ruling and the reason the
         * canvas words it this way rather than "paid to your school".
         */}
        <div
          style={{
            fontSize: 12.5,
            color: "var(--txt2)",
            marginTop: 4,
            lineHeight: 1.5,
          }}
        >
          {handout.title} · paid to Qverse Technologies, who pay{" "}
          {handout.lecturer}
        </div>

        {/*
         * THE REFUND POSITION, STATED BEFORE THE MONEY MOVES. Drawn copy, and
         * load-bearing: a handout sale is never refunded, so this is the only
         * place a student is told so while they can still cancel.
         *
         * THE METHOD SENTENCE REPLACES A PICKER. B215 §3 dropped the drawn
         * card/transfer/USSD selector and the receipt's "Paid by" row, because
         * nothing in the estate captures how a student paid — they choose on
         * TransactPay's hosted page and nothing is echoed back. So the sheet
         * SAYS where the choice happens instead of offering one it cannot
         * honour, and the receipt omits the row rather than guessing it.
         */}
        <div
          style={{
            fontSize: 11.5,
            color: "var(--txt3)",
            marginTop: 10,
            lineHeight: 1.5,
          }}
        >
          You choose card, transfer or USSD on the payment page. No refunds once
          you&apos;ve opened it. Your access never expires.
        </div>

        {error !== null && (
          <div
            role="alert"
            style={{
              marginTop: 12,
              background: "var(--neg-bg)",
              borderRadius: 10,
              padding: "9px 11px",
              fontSize: 12.5,
              color: "var(--txt2)",
              lineHeight: 1.5,
            }}
          >
            {error}
          </div>
        )}

        <div
          style={{
            display: "flex",
            gap: 8,
            justifyContent: "flex-end",
            marginTop: 16,
            flexWrap: "wrap",
          }}
        >
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            style={{
              border: "1px solid var(--line-strong)",
              background: "var(--field)",
              borderRadius: 10,
              padding: "9px 14px",
              fontSize: 13,
              cursor: busy ? "default" : "pointer",
              opacity: busy ? 0.6 : 1,
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onPay}
            disabled={busy}
            style={{
              border: 0,
              background: "var(--accent)",
              color: "#fff",
              borderRadius: 10,
              padding: "9px 16px",
              fontSize: 13,
              fontWeight: 500,
              cursor: busy ? "default" : "pointer",
              opacity: busy ? 0.6 : 1,
            }}
          >
            {busy ? "Opening…" : `Pay ${amount}`}
          </button>
        </div>
      </div>
    </div>
  )
}
