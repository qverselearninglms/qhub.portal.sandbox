"use client"

import { useRef, useState } from "react"

import { requestPasswordReset } from "@/lib/auth/backendAuth"
import { forgotOutcome, RECOVERY_LINES } from "@/lib/auth/recovery"
import {
  STUDENT_FORGOT_COPY as COPY,
  studentEmailLooksValid,
} from "@/modules/learn/data/auth"

/**
 * The student forgot-password card, lifted from SA37:85-110 (bundle 59 Q5)
 * onto the same ground as the student sign-in, with the bundle 61 Q7 lines.
 *
 * It mirrors the portal's card: one sent state for every outcome the server
 * can give a well-formed address, because the API answers the same whether or
 * not the account exists. Only what is not about the account reaches the
 * screen — an address it would not accept, the limiter, or a failure on our
 * side.
 *
 * Literal hex, as StudentSignIn is painted: the card is always light on a
 * photograph. The Q7 lines are not drawn on SA37; bundle 61 gives them the
 * portal card's treatment, here in the student card's light --neg and --warn.
 *
 * The canvas draws no busy state for "Send reset link", so a request in flight
 * shows nothing and a second press is ignored until it settles.
 */

export function StudentForgotPassword({ onBack }: { onBack: () => void }) {
  // Always empty on open: the canvas's lgForgot carries nothing over from the
  // sign-in card (SA37:1429), and "Back to sign in" clears it (SA37:1428).
  const [email, setEmail] = useState("")
  const [invalid, setInvalid] = useState(false)
  const [failed, setFailed] = useState(false)
  const [limited, setLimited] = useState(false)
  const [sent, setSent] = useState(false)
  // A ref, not state: a second press in the same tick must see the first.
  const pending = useRef(false)

  const submit = async () => {
    if (pending.current) return

    if (!studentEmailLooksValid(email)) {
      setInvalid(true)
      return
    }

    pending.current = true
    try {
      await requestPasswordReset(email.trim())
      setFailed(false)
      setLimited(false)
      setSent(true)
    } catch (error) {
      // A 422 is the drawn address line (Q7: "422 email wording confirmed").
      const outcome = forgotOutcome(error)
      setInvalid(outcome === "INVALID_EMAIL")
      setFailed(outcome === "FAILED")
      setLimited(outcome === "TOO_MANY")
    } finally {
      pending.current = false
    }
  }

  return (
    <div
      data-theme="light"
      style={{
        // The sign-in card's ground, at the same 80% (StudentSignIn).
        zoom: 0.8,
        ["--zoom" as string]: 0.8,
        minHeight: "calc(100vh / var(--zoom))",
        background: "url('/student-login-bg.jpg') center/cover no-repeat",
        fontFamily: "Geist, sans-serif",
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
            background: "#FFFFFF",
            boxShadow: "0 40px 100px rgba(8,12,18,.45)",
            padding: "32px 32px 28px",
            color: "#151C26",
          }}
        >
          {sent ? (
            <>
              <div style={TITLE}>{COPY.sentTitle}</div>
              <div
                style={{
                  fontSize: 12.5,
                  color: "#7A8490",
                  margin: "5px 0 18px",
                  lineHeight: 1.6,
                }}
              >
                {COPY.sentBody}
              </div>
              <button
                type="button"
                onClick={onBack}
                style={{
                  display: "block",
                  width: "100%",
                  background: "#F5F7FA",
                  border: "1px solid #DFE4EA",
                  color: "#3E4753",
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
                  color: "#7A8490",
                  margin: "5px 0 18px",
                  lineHeight: 1.5,
                }}
              >
                {COPY.sub}
              </div>

              <div style={{ fontSize: 12, color: "#7A8490", marginBottom: 6 }}>
                {COPY.label}
              </div>
              <input
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value)
                  // Editing clears the address error only (SA37:1424).
                  setInvalid(false)
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void submit()
                }}
                placeholder={COPY.placeholder}
                autoComplete="email"
                style={{
                  width: "100%",
                  boxSizing: "border-box",
                  background: "#F5F7FA",
                  border: "1px solid #DFE4EA",
                  borderRadius: 10,
                  padding: "11px 13px",
                  fontSize: 13,
                  color: "#151C26",
                  fontFamily: "inherit",
                  outline: "none",
                }}
              />

              {invalid && (
                <div style={{ fontSize: 12, color: "#B4553C", marginTop: 10 }}>
                  {COPY.invalidEmail}
                </div>
              )}

              {failed && (
                <div
                  style={{
                    fontSize: 12,
                    color: "#B4553C",
                    marginTop: 10,
                    lineHeight: 1.55,
                  }}
                >
                  {RECOVERY_LINES.FAILED}
                </div>
              )}

              {limited && (
                <div
                  style={{
                    fontSize: 12,
                    color: "#8A6A22",
                    marginTop: 10,
                    lineHeight: 1.55,
                  }}
                >
                  {RECOVERY_LINES.TOO_MANY}
                </div>
              )}

              <button
                type="button"
                onClick={() => void submit()}
                style={{
                  display: "block",
                  width: "100%",
                  background: "#1D5FBF",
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
                {COPY.send}
              </button>

              <div style={FOOTNOTE}>{COPY.registry}</div>
            </>
          )}

          <div style={FOOTNOTE}>{COPY.sameness}</div>
        </div>
      </div>
    </div>
  )
}

const TITLE: React.CSSProperties = {
  fontSize: 19,
  fontWeight: 600,
  letterSpacing: "-0.015em",
}

/** SA37:99 and SA37:106 share one treatment. */
const FOOTNOTE: React.CSSProperties = {
  fontSize: 11.5,
  color: "#A4ACB6",
  marginTop: 14,
  lineHeight: 1.5,
}
