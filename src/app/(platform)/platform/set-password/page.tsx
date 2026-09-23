"use client"

import { useRouter, useSearchParams } from "next/navigation"
import { Suspense, useState } from "react"

import { PlatformEnrolment } from "@/app/(platform)/platform/set-password/PlatformEnrolment"
import { envelopeMessage } from "@/lib/api-error"
import {
  isEnrolmentHandoff,
  platformSetPasswordCopy,
  setPasswordAndStartEnrolment,
  setPasswordCardStage,
  type PlatformPasswordSetResult,
} from "@/lib/auth/platformSetPassword"

/**
 * Where an invitation or reset link lands.
 *
 * This is the design's "Welcome to QHub" card, rendered at the point in the
 * flow where it can actually work: the link carries a single-use token, and
 * the token is what proves the person owns the address. Collecting a password
 * against a bare email address — which is what the draft's card does on the
 * sign-in screen — would let anyone take over any account.
 *
 * Setting the password does not open the console on its own (D15a). An
 * account with no authenticator walks from here into enrolment, then its
 * recovery codes, then the console; one that has an authenticator goes to
 * sign in, where it is asked for its code.
 */

const C = {
  ink: "#141A22",
  body: "#5A6472",
  bodyStrong: "#3E4753",
  label: "#8A93A0",
  accent: "#1D5FBF",
  field: "#F5F7FA",
  fieldBorder: "#DCE1E8",
  negText: "#C2453A",
  negBg: "#FBEBE9",
  okText: "#25784A",
  okBg: "#E9F4EC",
  infoBg: "#EDF3FC",
} as const

const MIN_LENGTH = 8

const fieldStyle: React.CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  background: C.field,
  border: `1px solid ${C.fieldBorder}`,
  padding: "12px 14px",
  fontSize: 14,
  color: C.ink,
  // No inline `outline`: the ruled ring — "2px accent outline, 2px offset"
  // (bundle 65 ruling #8, README:1418-1419) — is a stylesheet rule in
  // platform-tokens.css, and an inline outline beats it outright. One object, 2
  // fields, one deletion.
  fontFamily: "inherit",
}

const labelStyle: React.CSSProperties = {
  fontSize: 11,
  letterSpacing: ".07em",
  color: C.label,
  marginTop: 22,
  marginBottom: 7,
}

const cardStyle: React.CSSProperties = {
  position: "relative",
  width: 400,
  background: "#FFFFFF",
  boxShadow: "0 40px 100px rgba(8,12,18,.45)",
  padding: "34px 34px 30px",
  color: C.ink,
}

function SetPasswordCard() {
  const router = useRouter()
  const params = useSearchParams()
  const token = params.get("token") ?? ""
  const copy = platformSetPasswordCopy(params.get("purpose"))

  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<PlatformPasswordSetResult | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    if (!token) {
      setError(
        "This link is missing its token. Use the link from your email exactly as it was sent."
      )
      return
    }
    if (password.length < MIN_LENGTH) {
      setError(`Choose a password of at least ${MIN_LENGTH} characters.`)
      return
    }
    if (password !== confirm) {
      setError("Those two passwords do not match.")
      return
    }

    setError(null)
    setBusy(true)

    try {
      setDone(
        await setPasswordAndStartEnrolment({
          token,
          password,
          passwordConfirmation: confirm,
        })
      )
    } catch (e) {
      setError(
        envelopeMessage(
          e,
          "That link has already been used or has expired. Ask for a new one from the sign-in screen."
        )
      )
    } finally {
      setBusy(false)
    }
  }

  // Which face the card shows is decided in lib/auth, where it is tested.
  // The "enrol" stage is exactly an enrolment hand-off; the guard narrows it.
  const stage = setPasswordCardStage(done)

  if (isEnrolmentHandoff(done)) {
    return (
      <div style={cardStyle}>
        <PlatformEnrolment
          enrolmentToken={done.enrolmentToken}
          start={done}
          password={password}
          onBackToSignin={() => router.replace("/platform/signin")}
        />
      </div>
    )
  }

  return (
    <div style={cardStyle}>
      <div style={{ fontSize: 21, fontWeight: 600, letterSpacing: "-0.02em" }}>
        {copy.title}
      </div>

      {stage === "set" ? (
        <>
          <div
            style={{
              fontSize: 13,
              color: C.okText,
              background: C.okBg,
              padding: "12px 14px",
              marginTop: 14,
              lineHeight: 1.6,
            }}
          >
            Your password is set. Every other session on this account has been
            signed out.
          </div>
          <button
            type="button"
            onClick={() => router.replace("/platform/signin")}
            style={{
              marginTop: 20,
              background: C.accent,
              color: "#fff",
              fontSize: 14,
              fontWeight: 500,
              padding: 13,
              textAlign: "center",
              cursor: "pointer",
              border: "none",
              width: "100%",
              fontFamily: "inherit",
            }}
          >
            Go to sign in
          </button>
        </>
      ) : (
        <>
          <div style={{ fontSize: 13, color: C.body, marginTop: 5 }}>
            {copy.subline}
          </div>

          <div style={labelStyle}>CHOOSE A PASSWORD</div>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void submit()}
            placeholder="At least 8 characters"
            autoComplete="new-password"
            aria-label="Choose a password"
            style={fieldStyle}
          />

          <div style={labelStyle}>CONFIRM PASSWORD</div>
          <input
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void submit()}
            placeholder="Type it again"
            autoComplete="new-password"
            aria-label="Confirm password"
            style={fieldStyle}
          />

          {error && (
            <div
              style={{
                fontSize: 12.5,
                color: C.negText,
                background: C.negBg,
                padding: "9px 12px",
                marginTop: 12,
                lineHeight: 1.5,
              }}
            >
              {error}
            </div>
          )}

          {copy.enrolNext && (
            <div style={{ fontSize: 12, color: C.label, marginTop: 12 }}>
              {copy.enrolNext}
            </div>
          )}

          <button
            type="button"
            onClick={() => void submit()}
            disabled={busy}
            style={{
              marginTop: 16,
              background: C.accent,
              color: "#fff",
              fontSize: 14,
              fontWeight: 500,
              padding: 13,
              textAlign: "center",
              cursor: busy ? "default" : "pointer",
              border: "none",
              width: "100%",
              fontFamily: "inherit",
            }}
          >
            {copy.button}
          </button>

          <button
            type="button"
            onClick={() => router.replace("/platform/signin")}
            style={{
              marginTop: 16,
              fontSize: 12.5,
              color: C.accent,
              cursor: "pointer",
              background: "none",
              border: "none",
              padding: 0,
              fontFamily: "inherit",
              display: "block",
            }}
          >
            ← Back to sign in
          </button>
        </>
      )}
    </div>
  )
}

export default function PlatformSetPasswordPage() {
  return (
    <div
      style={{
        // Fills the shell exactly rather than setting its own viewport
        // height: two stacked viewport-height boxes is what put a scrollbar
        // on a page that should never have one.
        height: "100%",
        // The card scrolls inside instead of the page, on a window too short
        // to hold it — clipping it would put the submit button out of reach.
        overflowY: "auto",
        background: "url('/platform/login-bg.jpg') center / cover no-repeat",
        fontFamily: "var(--font-geist), Geist, 'Helvetica Neue', sans-serif",
        display: "flex",
        // Column, so the lockup stacks above the card as drawn.
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: 32,
        boxSizing: "border-box",
        position: "relative",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: "rgba(10,16,28,.22)",
        }}
        aria-hidden="true"
      />

      {/*
        The Qverse lockup, centred above the card at 56px (MI43:71-73), as the
        sign-in page has it. Supplied artwork, never rebuilt as HTML text.
      */}
      {/* eslint-disable-next-line @next/next/no-img-element -- supplied GIF artwork, used verbatim; next/image would resample it */}
      <img
        src="/brand/qverse-lockup-color-white.gif"
        alt="Qverse Technologies"
        height={56}
        style={{
          position: "relative",
          height: 56,
          width: "auto",
          marginBottom: 20,
          filter: "drop-shadow(0 3px 12px rgba(8,12,18,.45))",
        }}
      />

      <Suspense
        fallback={
          <div
            style={{
              position: "relative",
              width: 400,
              background: "#FFFFFF",
              boxShadow: "0 40px 100px rgba(8,12,18,.45)",
              padding: "34px 34px 30px",
              color: C.ink,
              fontSize: 13,
            }}
          >
            <div
              style={{
                background: C.infoBg,
                padding: "12px 14px",
                color: C.bodyStrong,
              }}
            >
              Checking your link…
            </div>
          </div>
        }
      >
        <SetPasswordCard />
      </Suspense>

      <div
        style={{
          position: "absolute",
          bottom: 22,
          left: 0,
          right: 0,
          textAlign: "center",
          fontSize: 11.5,
          color: "rgba(255,255,255,.75)",
          textShadow: "0 1px 6px rgba(8,12,18,.4)",
        }}
      >
        © 2026 Qverse Technologies · access is logged to the platform audit
        trail
      </div>
    </div>
  )
}
