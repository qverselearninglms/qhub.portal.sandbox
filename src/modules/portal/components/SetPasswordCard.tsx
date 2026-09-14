"use client"

import "@/modules/portal/components/portal-tokens.css"

import { useState, type CSSProperties } from "react"

import type { SetPasswordTokenState } from "@/lib/auth/backendAuth"
import { RECOVERY_LINES } from "@/lib/auth/recovery"
import {
  badCopy,
  SET_PASSWORD_COPY as COPY,
  staffSubLine,
  studentSubLine,
  validateNewPassword,
} from "@/lib/auth/setPassword"
import { drawsLettermark, type TenantChrome } from "@/lib/tenant/chrome"

/**
 * The set-password card, lifted twice: the staff card from IP37:102-139 in the
 * portal's tokens, and the student card from SA37:113-135 in that card's
 * literal hex. One layout; the paint table below is the only difference.
 *
 * Not lifted: the mono "/SET-PASSWORD · …" line (canvas chrome, bundle 60) and
 * the demo chips under the card. The student bad-token states take the staff
 * card's layout and copy (bundle 60 SET-PASSWORD) in the student hex.
 *
 * The Q7 lines sit where the forgot cards draw them: under the error line,
 * above the button. The canvas draws no busy state for "Set password", so a
 * press in flight shows nothing; the page ignores a second one.
 */

const PAINT = {
  // IP37: the portal's tokens, pinned light under .qhub-portal.
  staff: {
    ground: "url('/portal-login-bg.jpg') center/cover no-repeat",
    // Geist comes from .qhub-portal's stack, as on the staff sign-in.
    font: undefined,
    card: "var(--card)",
    txt: "var(--txt)",
    sub: "var(--txt3)",
    faint: "var(--txt4)",
    panel: "var(--panel)",
    border: "var(--line-strong)",
    accent: "var(--accent)",
    neg: "var(--neg)",
    warn: "var(--warn)",
    doneBg: "var(--good-bg)",
    tick: "var(--accent)",
    doneTxt: "var(--txt2)",
  },
  // SA37: literal hex; the Q7 colours are the student canvas's light --neg/--warn.
  student: {
    ground: "url('/student-login-bg.jpg') center/cover no-repeat",
    font: "Geist, sans-serif",
    card: "#FFFFFF",
    txt: "#151C26",
    sub: "#7A8490",
    faint: "#A4ACB6",
    panel: "#F5F7FA",
    border: "#DFE4EA",
    accent: "#1D5FBF",
    neg: "#B4553C",
    warn: "#8A6A22",
    doneBg: "#E9F4EC",
    tick: "#25784A",
    doneTxt: "#3E4753",
  },
} as const

export function SetPasswordCard({
  audience,
  state,
  institution,
  chrome,
  line,
  done,
  onSubmit,
  onSignIn,
  onFreshLink,
}: {
  audience: "staff" | "student"
  state: SetPasswordTokenState
  /** Named in the student sub-line only; the staff one names no school. */
  institution: string
  /** The staff card's identity block; null draws none. */
  chrome: Pick<TenantChrome, "school" | "host" | "lettermark"> | null
  /** A Q7 line from the last submit, or null. */
  line: "FAILED" | "TOO_MANY" | null
  done: boolean
  onSubmit: (password: string) => void
  onSignIn: () => void
  onFreshLink: () => void
}) {
  const p = PAINT[audience]
  const [p1, setP1] = useState("")
  const [p2, setP2] = useState("")
  const [error, setError] = useState("")

  // IP37:2195-2199: once set, the button goes to sign in.
  const go = () => {
    if (done) return onSignIn()

    const refusal = validateNewPassword(p1, p2)
    setError(refusal ?? "")
    if (refusal === null) onSubmit(p1)
  }

  const input: CSSProperties = {
    width: "100%",
    boxSizing: "border-box",
    background: p.panel,
    border: `1px solid ${p.border}`,
    borderRadius: 10,
    padding: "11px 13px",
    fontSize: 13.5,
    color: p.txt,
    fontFamily: "inherit",
    outline: "none",
  }
  const label: CSSProperties = { fontSize: 12, color: p.sub }
  const sub: CSSProperties = {
    fontSize: 12.5,
    color: p.sub,
    margin: "5px 0 18px",
  }
  const button: CSSProperties = {
    display: "block",
    width: "100%",
    background: p.accent,
    color: "#fff",
    textAlign: "center",
    fontSize: 13.5,
    fontWeight: 500,
    padding: "12px 0",
    borderRadius: 11,
    cursor: "pointer",
    border: "none",
    fontFamily: "inherit",
  }
  const bad = state === "VALID" ? null : badCopy(state)

  return (
    <div
      className={audience === "staff" ? "qhub-portal" : undefined}
      data-theme="light"
      style={{
        // The sign-in cards' ground, at the same 80% (PortalSignIn).
        zoom: 0.8,
        ["--zoom" as string]: 0.8,
        minHeight: "calc(100vh / var(--zoom))",
        background: p.ground,
        fontFamily: p.font,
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

      {audience === "staff" && chrome !== null && (
        <div
          style={{
            position: "absolute",
            top: 26,
            left: 32,
            display: "flex",
            alignItems: "center",
            gap: 12,
          }}
        >
          {/* The sign-in cards' rule: no initials, no tile. */}
          {drawsLettermark(chrome) && (
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 11,
                background: "rgba(255,255,255,.94)",
                color: "#0E2A55",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 15,
                fontWeight: 700,
                letterSpacing: ".02em",
                boxShadow: "0 8px 24px rgba(8,12,18,.3)",
              }}
            >
              {chrome.lettermark}
            </div>
          )}
          <div>
            <div
              style={{
                fontSize: 15,
                fontWeight: 600,
                color: "#fff",
                textShadow: "0 1px 8px rgba(8,12,18,.5)",
              }}
            >
              {chrome.school}
            </div>
            <div
              className="portal-mono"
              style={{
                fontSize: 11,
                color: "rgba(255,255,255,.85)",
                textShadow: "0 1px 6px rgba(8,12,18,.5)",
              }}
            >
              {chrome.host}
            </div>
          </div>
        </div>
      )}

      <div style={{ width: 400, position: "relative" }}>
        <div
          style={{
            background: p.card,
            boxShadow: "0 40px 100px rgba(8,12,18,.45)",
            padding: "32px 32px 28px",
            color: p.txt,
          }}
        >
          {bad === null ? (
            <>
              <div style={TITLE}>{COPY.title}</div>
              <div style={{ ...sub, lineHeight: 1.5 }}>
                {audience === "staff"
                  ? staffSubLine()
                  : studentSubLine(institution)}
              </div>

              <div style={{ ...label, marginBottom: 6 }}>{COPY.newLabel}</div>
              <input
                type="password"
                value={p1}
                onChange={(e) => {
                  setP1(e.target.value)
                  setError("")
                }}
                placeholder={COPY.placeholder}
                autoComplete="new-password"
                style={input}
              />
              <div style={{ ...label, margin: "12px 0 6px" }}>
                {COPY.againLabel}
              </div>
              <input
                type="password"
                value={p2}
                onChange={(e) => {
                  setP2(e.target.value)
                  setError("")
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") go()
                }}
                placeholder={COPY.placeholder}
                autoComplete="new-password"
                style={input}
              />

              {error !== "" && (
                <div style={{ fontSize: 12, color: p.neg, marginTop: 10 }}>
                  {error}
                </div>
              )}
              {line !== null && (
                <div
                  style={{
                    fontSize: 12,
                    color: line === "FAILED" ? p.neg : p.warn,
                    marginTop: 10,
                    lineHeight: 1.55,
                  }}
                >
                  {RECOVERY_LINES[line]}
                </div>
              )}

              {done && (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 9,
                    background: p.doneBg,
                    borderRadius: 10,
                    padding: "10px 13px",
                    marginTop: 12,
                  }}
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke={p.tick}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M20 6L9 17l-5-5" />
                  </svg>
                  <div
                    style={{ fontSize: 12, color: p.doneTxt, lineHeight: 1.5 }}
                  >
                    {COPY.done}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={go}
                style={{ ...button, marginTop: 18 }}
              >
                {done ? COPY.goToSignIn : COPY.set}
              </button>
            </>
          ) : (
            <>
              <div style={TITLE}>{bad.title}</div>
              <div style={{ ...sub, lineHeight: 1.6 }}>{bad.body}</div>
              <button
                type="button"
                onClick={state === "USED" ? onSignIn : onFreshLink}
                style={button}
              >
                {bad.cta}
              </button>
            </>
          )}

          <div
            style={{
              fontSize: 11.5,
              color: p.faint,
              marginTop: 14,
              lineHeight: 1.5,
            }}
          >
            {COPY.footer}
          </div>
        </div>
      </div>
    </div>
  )
}

const TITLE: CSSProperties = {
  fontSize: 19,
  fontWeight: 600,
  letterSpacing: "-0.015em",
}
