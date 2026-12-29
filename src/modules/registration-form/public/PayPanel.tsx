"use client"

import { useState } from "react"

import type { SubmissionReceipt } from "./after-submit"
import { PAY_METHODS, type PayMethod, payRegistration } from "./pay-client"
import {
  PAY_MODAL_CLOSE,
  PAY_MODAL_CLOSE_TITLE,
  PAY_MODAL_HELP,
  PAY_MODAL_WAITING,
  type PayTarget,
  payGoLabel,
  payModalSub,
  payModalTitle,
  payTarget,
} from "./pay-modal"
import { type ReceiptPayee, paymentCards } from "./payment-cards"

/**
 * THE PAYMENT CARDS AND THE PAY MODAL — S9B.10, canvas
 * `Registration Form.dc.html:169-180` (the modal) and `:302-305` (the cards).
 *
 * ===================================================================
 * THE INTERACTIVE HALF, KEPT OUT OF THE DONE SCREEN
 * ===================================================================
 * `StudentDone` has no state and says so — "NO STATE, so no 'use client'".
 * The cards it leaves a hole for ARE interactive, and its own docblock names
 * this slice as the one that fills it. So the state lives here and the done
 * screen renders this as a child, which keeps the screen a pure function of
 * its receipt.
 *
 * ===================================================================
 * ONE PRESS IS ONE INVOICE
 * ===================================================================
 * `payTarget()` picks the first unsettled invoice of the payee group and the
 * modal names what that press charges. A group of one — every case the canvas
 * models — reads exactly as drawn; a group of several is paid one invoice at a
 * time, because `payments.invoice_id` is a NOT NULL foreign key.
 *
 * ===================================================================
 * NO FAILURE STATE IS DRAWN, AND THIS IS WHAT STANDS IN FOR ONE
 * ===================================================================
 * The canvas's whole payment is a `setTimeout(..., 1200)` (`:317`) with no
 * decline, no retry and no timeout branch. So a refusal draws
 * `payRefusalSaid()` — B94 §4's catch-all shape, which says the payment did
 * not start and nothing was taken. REPORTED to Design, with the rest of the
 * undrawn pay states.
 */
export function PayPanel({
  slug,
  baseUrl,
  receipt,
  short,
  brand,
}: {
  slug: string
  /** Resolved once by the screen; see `payRegistration`. */
  baseUrl: string
  receipt: SubmissionReceipt
  short: string | null
  /**
   * THE INSTITUTION'S OWN COLOUR, which is what both buttons here are drawn
   * in: the canvas writes `background:{{ brand }}` with `color:#fff` on them
   * (`:151`, `:177`) and names no accent token. `chromeFor()` is where it
   * comes from, already carrying the canvas's own `#1D5FBF` fallback.
   */
  brand: string
}) {
  const [open, setOpen] = useState<number | null>(null)
  const [method, setMethod] = useState<PayMethod>("GATEWAY")
  const [sending, setSending] = useState(false)
  const [waiting, setWaiting] = useState(false)
  const [said, setSaid] = useState<string | null>(null)

  const payees = receipt.payees ?? []
  const cards = paymentCards(payees, receipt.fees, short)

  const chosen: ReceiptPayee | undefined =
    open === null ? undefined : payees[open]
  const target: PayTarget | null =
    chosen === undefined ? null : payTarget(chosen, receipt.fees)

  const close = () => {
    setOpen(null)
    setWaiting(false)
    setSaid(null)
  }

  const go = async () => {
    /*
     * ⚠ NO CAPABILITY, NOTHING TO PAY. `payToken` is null on a receipt that
     * raised no invoices — an application's — and this panel is not mounted on
     * one (`StudentApplication` passes `pay={null}`). The guard is here so the
     * type proves that rather than a comment promising it: sending null as a
     * token would be refused by the pay route anyway, and the refusal would
     * read to the payer as the payment failing.
     */
    if (
      chosen === undefined ||
      target === null ||
      sending ||
      receipt.payToken === null
    ) {
      return
    }

    setSending(true)
    setSaid(null)

    const outcome = await payRegistration(
      baseUrl,
      slug,
      {
        reference: receipt.reference,
        token: receipt.payToken,
        invoiceNumber: target.invoiceNumber,
        method,
        /*
         * NO CALLBACK URL, AND THAT IS DELIBERATE RATHER THAN UNFINISHED.
         *
         * A callback would send the payer back here — to a screen whose
         * receipt, and therefore whose capability, lives only in this
         * component's state. A reload or a redirect loses both, so they would
         * land on an empty form with no way to see the payment they just
         * made.
         *
         * WHAT IS MISSING IS A PUBLIC READ-BY-REFERENCE, which S9B.9 already
         * names (`/applications/track/{n}` is the shipped precedent: serve a
         * STATUS, not the answers). Until that exists the gateway's own
         * completion page is the end of the journey, and the registry learns
         * of the payment through the webhook — which is how every other
         * payment in the estate is confirmed anyway.
         *
         * THE ALTERNATIVE WAS REJECTED. Persisting the receipt — and with it
         * a secret that opens a payment — into `localStorage` would survive
         * the redirect and would put the capability at rest in the browser,
         * which is the one thing `pay-client.ts` says not to do with it.
         */
        callbackUrl: null,
      },
      fetch
    )

    setSending(false)

    if (!outcome.ok) {
      setSaid(outcome.said)

      return
    }

    /*
     * A CHECKOUT IS SOMEWHERE TO GO; AN OFFLINE METHOD IS SOMETHING TO WAIT
     * FOR. The canvas draws "Waiting for your bank…" (`:179`) and nothing
     * after it — what a bank transfer or a USSD payment then needs (account
     * number, the reference to quote, how long it takes) is not drawn
     * anywhere. REPORTED.
     */
    if (outcome.checkoutUrl !== null) {
      window.location.assign(outcome.checkoutUrl)

      return
    }

    setWaiting(true)
  }

  if (cards.length === 0) {
    return null
  }

  return (
    <>
      {cards.map((card, at) => (
        <div
          key={card.title + String(at)}
          style={{
            border: "1px solid var(--line-strong)",
            borderRadius: 12,
            padding: "14px 16px",
            marginTop: 14,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "flex-start",
              gap: 10,
              flexWrap: "wrap",
            }}
          >
            <div
              style={{ flex: 1, minWidth: 0, fontSize: 13.5, fontWeight: 600 }}
            >
              {card.title}
            </div>
            <span
              className="register-mono"
              style={{
                fontSize: 10,
                letterSpacing: ".08em",
                padding: "4px 10px",
                borderRadius: 999,
                color: card.tone,
                background: card.background,
              }}
            >
              {card.status}
            </span>
          </div>

          {card.lines.map((line) => (
            <div
              key={line.reference}
              style={{
                display: "flex",
                gap: 12,
                padding: "8px 0",
                borderBottom: "1px solid var(--line)",
                fontSize: 13,
              }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <div>{line.name}</div>
                <div
                  className="register-mono"
                  style={{ fontSize: 11, color: "var(--txt4)" }}
                >
                  {line.due === null
                    ? line.reference
                    : `${line.reference} · due ${line.due}`}
                </div>
              </div>
              <span className="register-mono">{line.amount}</span>
            </div>
          ))}

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              marginTop: 12,
              flexWrap: "wrap",
            }}
          >
            <div
              style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 600 }}
            >
              {card.total}
            </div>

            {card.payLabel === null ||
            payTarget(payees[at], receipt.fees) === null ? null : (
              <button
                type="button"
                onClick={() => {
                  setOpen(at)
                  setMethod("GATEWAY")
                  setWaiting(false)
                  setSaid(null)
                }}
                style={{
                  // `:151`, verbatim: the brand on white, 500 rather than
                  // 600, and an 11px radius rather than the 10 used
                  // elsewhere on this screen.
                  background: brand,
                  color: "#fff",
                  fontSize: 13.5,
                  fontWeight: 500,
                  border: "none",
                  borderRadius: 11,
                  padding: "11px 18px",
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                {card.payLabel}
              </button>
            )}
          </div>
        </div>
      ))}

      {chosen === undefined || target === null ? null : (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pay"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 60,
            background: "rgba(10,14,20,.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div
            style={{
              // `:172` — 440px, a 20px radius and 22px of padding.
              width: 440,
              maxWidth: "100%",
              /*
               * `var(--card)` WHERE THE CANVAS WRITES `#fff`, which is the
               * judgement `StudentDone` already makes for the card behind
               * this one: a literal white panel is unreadable under the dark
               * palette this module ships, and `--card` is that palette's own
               * name for the surface the canvas was drawing.
               */
              background: "var(--card)",
              borderRadius: 20,
              boxShadow: "var(--shadow-pop)",
              padding: 22,
              color: "var(--txt)",
            }}
          >
            <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 17, fontWeight: 600 }}>
                  {payModalTitle(target.amountMinor)}
                </div>
                <div
                  style={{ fontSize: 12.5, color: "var(--txt3)", marginTop: 3 }}
                >
                  {payModalSub(chosen, short)}
                </div>
              </div>
              <button
                type="button"
                onClick={close}
                title={PAY_MODAL_CLOSE_TITLE}
                aria-label={PAY_MODAL_CLOSE_TITLE}
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 9,
                  border: "1px solid var(--line-strong)",
                  background: "none",
                  cursor: "pointer",
                  color: "var(--txt3)",
                  fontFamily: "inherit",
                }}
              >
                {PAY_MODAL_CLOSE}
              </button>
            </div>

            {waiting ? (
              <div
                style={{
                  // `:179` — centred, with 28px of air above and below it.
                  fontSize: 13,
                  color: "var(--txt2)",
                  padding: "28px 0",
                  textAlign: "center",
                }}
              >
                {PAY_MODAL_WAITING}
              </div>
            ) : (
              <>
                <div
                  style={{
                    display: "flex",
                    // `:175` — 6px between the chips, not 8.
                    gap: 6,
                    marginTop: 16,
                    flexWrap: "wrap",
                  }}
                >
                  {PAY_METHODS.map((each) => (
                    <button
                      key={each.method}
                      type="button"
                      aria-pressed={method === each.method}
                      onClick={() => setMethod(each.method)}
                      style={{
                        /*
                         * `:315`, VERBATIM — and my first pass was not.
                         *
                         * It reached for `--accent-soft` and `--accent-brd`,
                         * which is the BUILDER's chip treatment: neither
                         * token exists in this surface's sheet, and
                         * `registration-form-tokens.test.ts` said so. The
                         * canvas draws the selected chip with the
                         * INSTITUTION'S BRAND as its border and `--panel` as
                         * its ground, and sets no text colour at all.
                         */
                        fontSize: 13,
                        fontWeight: method === each.method ? 600 : 500,
                        background:
                          method === each.method
                            ? "var(--panel)"
                            : // `#fff` in the canvas; `--card` here, for the
                              // dark-mode reason the modal gives above.
                              "var(--card)",
                        border: `1px solid ${
                          method === each.method ? brand : "var(--line-strong)"
                        }`,
                        borderRadius: 10,
                        padding: "9px 14px",
                        cursor: "pointer",
                        color: "inherit",
                        fontFamily: "inherit",
                      }}
                    >
                      {each.label}
                    </button>
                  ))}
                </div>

                <div
                  style={{
                    // `:176` — 12px, and 8px below the chips.
                    fontSize: 12,
                    color: "var(--txt3)",
                    marginTop: 8,
                    lineHeight: 1.5,
                  }}
                >
                  {PAY_MODAL_HELP}
                </div>

                {said === null ? null : (
                  <div
                    style={{
                      background: "var(--warn-bg)",
                      color: "var(--warn)",
                      borderRadius: 10,
                      padding: "10px 12px",
                      fontSize: 12.5,
                      lineHeight: 1.5,
                      marginTop: 12,
                    }}
                  >
                    {said}
                  </div>
                )}

                <button
                  type="button"
                  onClick={go}
                  disabled={sending}
                  style={{
                    // `:177`, verbatim: full width, the brand on white, 14px
                    // at 500, 12px of padding, an 11px radius, centred, 18px
                    // below the help line.
                    width: "100%",
                    background: brand,
                    color: "#fff",
                    fontSize: 14,
                    fontWeight: 500,
                    border: "none",
                    borderRadius: 11,
                    padding: 12,
                    textAlign: "center",
                    marginTop: 18,
                    cursor: sending ? "not-allowed" : "pointer",
                    opacity: sending ? 0.6 : 1,
                    fontFamily: "inherit",
                  }}
                >
                  {payGoLabel(target.amountMinor, method)}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  )
}
