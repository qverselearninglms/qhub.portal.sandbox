"use client"

import "@/modules/portal/components/portal-tokens.css"

import { useState, type CSSProperties } from "react"

import type { SetPasswordPurpose } from "@/lib/auth/backendAuth"
import { RECOVERY_LINES, type RecoveryLine } from "@/lib/auth/recovery"
import {
  badCopy,
  CHECK_FAILED_COPY,
  SET_PASSWORD_COPY as COPY,
  setButtonLabel,
  validCardCopy,
  validateNewPassword,
  type SetPasswordView,
} from "@/lib/auth/setPassword"
import {
  drawsHost,
  drawsLettermark,
  SIGN_IN_TILE_INK,
  type TenantChrome,
} from "@/lib/tenant/chrome"

/**
 * The set-password card, lifted twice: the staff card from IP38:101-150 in the
 * portal's tokens, and the student card from SA38:118-157 in that card's
 * literal hex. One layout; the paint table below is the only difference.
 *
 * Not lifted: the mono "/SET-PASSWORD · …" line (canvas chrome, bundle 60) and
 * the demo chips under the card. A student's expired link is SA38's own card
 * (bundle 62 ruling 5); the other student bad-token states take the staff
 * card's layout and copy (bundle 60 SET-PASSWORD) in the student hex.
 *
 * The Q7 lines sit UNDER the button (bundle 62 ruling 3). While a submit is
 * pending the button reads "Setting…" and is disabled (6b). A check that could
 * not be made shows the can't-check line and Retry in the bad-state layout
 * (6a), which has no title.
 *
 * The words over the form come from the purpose (validCardCopy): the staff
 * card greets an invitation with IP39:116-117's own title and sub-line. Only
 * those two lines move — the labels, the placeholder, the button, the success
 * line and the footer are one drawing for both purposes.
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
  purpose,
  institution,
  chrome,
  line,
  done,
  pending,
  onSubmit,
  onRetry,
  onSignIn,
  onFreshLink,
}: {
  audience: "staff" | "student"
  state: Exclude<SetPasswordView["state"], "CHECKING">
  /**
   * Why the link exists, from the check. It picks the words over the form —
   * the invitation card (IP39:116-117) or the reset one — and nothing else.
   */
  purpose: SetPasswordPurpose
  /** The tenant's name, in both sub-lines (bundle 62 rulings 1 and 2). */
  institution: string
  /** The staff card's identity block; null draws none. */
  chrome: Pick<TenantChrome, "school" | "host" | "lettermark"> | null
  /** A Q7 line from the last submit, or null. */
  line: RecoveryLine | null
  done: boolean
  /** A submit or a Retry in flight: its button is disabled. */
  pending: boolean
  onSubmit: (password: string) => void
  onRetry: () => void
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
  const bad =
    state === "VALID" || state === "CHECK_FAILED"
      ? null
      : badCopy(state, audience)
  const valid = validCardCopy(audience, institution, purpose)
  // The student expired card (SA38:125-129) draws no footer; every other state
  // keeps it (IP38:139, SA38:147).
  const footer = bad?.layout !== "STUDENT_EXPIRED"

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
          {/* The sign-in cards' rule: no initials, no tile. The initials take
              the accent (bundle 62 ruling 7), as on the sign-in tiles. */}
          {drawsLettermark(chrome) && (
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 11,
                background: "rgba(255,255,255,.94)",
                color: SIGN_IN_TILE_INK,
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
            {/* With no primary domain the address line collapses (bundle 62
                ruling 6e). */}
            {drawsHost(chrome) && (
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
            )}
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
          {state === "CHECK_FAILED" ? (
            <>
              {/* 6a: the bad-state layout's line and button, untitled. */}
              <div style={{ ...sub, lineHeight: 1.6 }}>
                {CHECK_FAILED_COPY.body}
              </div>
              <button
                type="button"
                onClick={onRetry}
                disabled={pending}
                style={button}
              >
                {CHECK_FAILED_COPY.retry}
              </button>
            </>
          ) : bad === null ? (
            <>
              <div style={TITLE}>{valid.title}</div>
              <div style={{ ...sub, lineHeight: 1.5 }}>{valid.subLine}</div>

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
                disabled={pending}
                style={{ ...button, marginTop: 18 }}
              >
                {setButtonLabel(done, pending)}
              </button>

              {/* Q7, under the submit (bundle 62 ruling 3). */}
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
            </>
          ) : bad.layout === "STUDENT_EXPIRED" ? (
            <>
              {/* SA38:125-129. */}
              <div style={TITLE}>{bad.title}</div>
              <div style={{ ...sub, margin: "5px 0 4px", lineHeight: 1.6 }}>
                {bad.body}
              </div>
              <button
                type="button"
                onClick={bad.to === "SIGN_IN" ? onSignIn : onFreshLink}
                style={{ ...button, marginTop: 16 }}
              >
                {bad.cta}
              </button>
            </>
          ) : (
            <>
              <div style={TITLE}>{bad.title}</div>
              <div style={{ ...sub, lineHeight: 1.6 }}>{bad.body}</div>
              <button
                type="button"
                onClick={bad.to === "SIGN_IN" ? onSignIn : onFreshLink}
                style={button}
              >
                {bad.cta}
              </button>
            </>
          )}

          {footer && (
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
          )}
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
