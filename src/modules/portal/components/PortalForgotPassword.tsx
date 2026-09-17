"use client"

import { useReducer, useRef, useState } from "react"

import { requestPasswordReset } from "@/lib/auth/backendAuth"
import {
  FORGOT_CARD_OPEN,
  forgotCard,
  RECOVERY_LINES,
  sendButtonLabel,
} from "@/lib/auth/recovery"
import {
  ASK_SENT,
  FORGOT_INVALID_EMAIL,
  forgotCardFace,
  looksLikeEmail,
} from "@/modules/portal/data/auth"

/**
 * The staff forgot-password card, lifted from IP38:152-187 (bundle 57, with
 * the bundle 61 Q7 lines and the bundle 62 states) onto the same ground as the
 * staff sign-in.
 *
 * One sent state for every outcome the server can give a well-formed address:
 * the API answers the same whether or not the account exists, and so does this
 * card. Only what is not about the account reaches the screen — an address it
 * would not accept, the limiter, or a failure on our side (Q7).
 *
 * While a request is in flight the button reads "Sending…" and is disabled
 * (bundle 62 ruling 6b), and the Q7 lines sit under it (ruling 3).
 *
 * The same ground carries the Ask sent card an ask for a fresh invitation
 * lands on (bundle 65 ruling 1; IP42:187-191): its own title and body, the
 * same Back to sign in, and neither the form nor the reset sent card while it
 * shows (IP42:2224).
 */

const COPY = {
  title: "Reset your password",
  sub: "Enter your work email and we'll send a single-use reset link. It expires in 60 minutes.",
  label: "Work email",
  send: "Send reset link",
  sentTitle: "Check your email",
  sentBody:
    "If that address belongs to an account here, a reset link is on its way. It works once and expires in 60 minutes. Asking again within a minute sends nothing new.",
  back: "Back to sign in",
  sameness:
    "The same message shows whether or not the address exists — that is deliberate.",
} as const

export function PortalForgotPassword({
  initialEmail,
  askSent = false,
  placeholder,
  onBack,
}: {
  /** What was typed on the sign-in card, or "" (IP37:2219). */
  initialEmail: string
  /**
   * The canvas's expSent: show the Ask sent card — where "Ask for a fresh
   * invitation" lands (IP42:2250) — until Back to sign in.
   */
  askSent?: boolean
  /** The institution's staff-email placeholder, from its domain rule (D12). */
  placeholder: string
  onBack: () => void
}) {
  const [email, setEmail] = useState(initialEmail)
  const [card, dispatch] = useReducer(forgotCard, FORGOT_CARD_OPEN)
  const face = forgotCardFace(askSent, card.sent)
  // A ref as well as card.pending: a second press in the same tick must see
  // the first.
  const pending = useRef(false)

  const submit = async () => {
    if (pending.current) return

    if (!looksLikeEmail(email)) {
      dispatch({ type: "INVALID" })
      return
    }

    pending.current = true
    dispatch({ type: "SEND" })
    try {
      await requestPasswordReset(email.trim())
      dispatch({ type: "SENT" })
    } catch (error) {
      dispatch({ type: "REFUSED", error })
    } finally {
      pending.current = false
    }
  }

  return (
    <div
      className="qhub-portal"
      data-theme="light"
      style={{
        // The sign-in card's ground, at the same 80% (PortalSignIn).
        zoom: 0.8,
        ["--zoom" as string]: 0.8,
        minHeight: "calc(100vh / var(--zoom))",
        background: "url('/portal-login-bg.jpg') center/cover no-repeat",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        position: "relative",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: "rgba(10,14,26,.28)",
        }}
      />

      <div style={{ width: 400, position: "relative" }}>
        <div
          style={{
            background: "var(--card)",
            boxShadow: "0 40px 100px rgba(8,12,18,.45)",
            padding: "32px 32px 28px",
          }}
        >
          {face !== "form" ? (
            <>
              {/* IP42:187-191 (Ask sent) and IP42:192-196 (Check your email)
                  draw the same three pieces in the same styles. */}
              <div style={TITLE}>
                {face === "askSent" ? ASK_SENT.title : COPY.sentTitle}
              </div>
              <div
                style={{
                  fontSize: 12.5,
                  color: "var(--txt3)",
                  margin: "5px 0 18px",
                  lineHeight: 1.6,
                }}
              >
                {face === "askSent" ? ASK_SENT.body : COPY.sentBody}
              </div>
              <button
                type="button"
                onClick={onBack}
                style={{
                  display: "block",
                  width: "100%",
                  background: "var(--panel)",
                  border: "1px solid var(--line-strong)",
                  color: "var(--txt2)",
                  textAlign: "center",
                  fontSize: 13.5,
                  fontWeight: 500,
                  padding: "12px 0",
                  borderRadius: 11,
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                {COPY.back}
              </button>
            </>
          ) : (
            <>
              <div style={TITLE}>{COPY.title}</div>
              <div
                style={{
                  fontSize: 12.5,
                  color: "var(--txt3)",
                  margin: "5px 0 18px",
                  lineHeight: 1.5,
                }}
              >
                {COPY.sub}
              </div>

              <div
                style={{
                  fontSize: 12,
                  color: "var(--txt3)",
                  marginBottom: 6,
                }}
              >
                {COPY.label}
              </div>
              <input
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value)
                  // Editing clears the address error only (IP38:2210).
                  dispatch({ type: "EDIT" })
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void submit()
                }}
                placeholder={placeholder}
                autoComplete="email"
                style={{
                  width: "100%",
                  boxSizing: "border-box",
                  background: "var(--panel)",
                  border: "1px solid var(--line-strong)",
                  borderRadius: 10,
                  padding: "11px 13px",
                  fontSize: 13.5,
                  color: "var(--txt)",
                  fontFamily: "inherit",
                  outline: "none",
                }}
              />

              {card.invalid && (
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--neg)",
                    marginTop: 10,
                  }}
                >
                  {FORGOT_INVALID_EMAIL}
                </div>
              )}

              <button
                type="button"
                onClick={() => void submit()}
                disabled={card.pending}
                style={{
                  display: "block",
                  width: "100%",
                  background: "var(--accent)",
                  color: "#fff",
                  textAlign: "center",
                  fontSize: 13.5,
                  fontWeight: 500,
                  padding: "12px 0",
                  borderRadius: 11,
                  cursor: "pointer",
                  marginTop: 18,
                  border: "none",
                  fontFamily: "inherit",
                }}
              >
                {sendButtonLabel(card.pending, COPY.send)}
              </button>

              {/* Q7, under the submit (bundle 62 ruling 3; IP38:171-176). */}
              {card.line === "FAILED" && (
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--neg)",
                    marginTop: 10,
                    lineHeight: 1.55,
                  }}
                >
                  {RECOVERY_LINES.FAILED}
                </div>
              )}

              {card.line === "TOO_MANY" && (
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--warn)",
                    marginTop: 10,
                    lineHeight: 1.55,
                  }}
                >
                  {RECOVERY_LINES.TOO_MANY}
                </div>
              )}
            </>
          )}

          <div
            style={{
              fontSize: 11.5,
              color: "var(--txt4)",
              marginTop: 14,
              lineHeight: 1.5,
            }}
          >
            {COPY.sameness}
          </div>
        </div>
      </div>
    </div>
  )
}

const TITLE: React.CSSProperties = {
  fontSize: 19,
  fontWeight: 600,
  letterSpacing: "-0.015em",
  color: "var(--txt)",
}
