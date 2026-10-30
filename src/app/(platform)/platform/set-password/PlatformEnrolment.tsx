"use client"

import { useRouter } from "next/navigation"
import QRCode from "qrcode"
import { useEffect, useState } from "react"

import {
  acknowledgeRecoveryCodes,
  enrolmentAfterVerify,
  enrolmentCanVerify,
  enrolmentCodeInput,
  enrolmentStepFromStart,
  PLATFORM_ENROL_CODE_LABEL,
  PLATFORM_ENROL_CODE_PLACEHOLDER,
  PLATFORM_ENROL_MANUAL_LABEL,
  PLATFORM_ENROL_SUBLINE,
  PLATFORM_ENROL_SUBLINE_SIGNIN,
  PLATFORM_ENROL_TITLE,
  PLATFORM_ENROL_VERIFY_BUTTON,
  PLATFORM_MFA_CODE_NAME,
  PLATFORM_RECOVERY_DONE_BUTTON,
  PLATFORM_RECOVERY_TITLE,
  PLATFORM_RECOVERY_WARNING,
  verifyPlatformEnrolment,
  type PlatformEnrolmentStart,
  type PlatformEnrolmentStep,
} from "@/lib/auth/platformSetPassword"
import type { MfaEnrolment } from "@/modules/platform-settings/types"

/**
 * The staff card's enrolment walk (D15a, MI43:113-136): "Enrol your
 * authenticator", then "Your recovery codes", then the console.
 *
 * Its own file so the sign-in card can walk into the same steps when a
 * sign-in is answered with an enrolment token; a page file may export
 * nothing but the page.
 */

const C = {
  ink: "#141A22",
  body: "#5A6472",
  label: "#8A93A0",
  accent: "#1D5FBF",
  field: "#F5F7FA",
  negText: "#C2453A",
  negBg: "#FBEBE9",
} as const

const MONO = "var(--font-mono), 'Geist Mono', monospace"

/**
 * Which walk reached the step. The steps are the same either way; only the
 * sub-line differs, because "Your password is set." is true of one walk and
 * not the other.
 */
export type PlatformEnrolmentFrom = "set-password" | "signin"

const subline = (from: PlatformEnrolmentFrom): string =>
  from === "signin" ? PLATFORM_ENROL_SUBLINE_SIGNIN : PLATFORM_ENROL_SUBLINE

const titleStyle: React.CSSProperties = {
  fontSize: 21,
  fontWeight: 600,
  letterSpacing: "-0.02em",
}

const actionStyle: React.CSSProperties = {
  marginTop: 14,
  background: C.accent,
  color: "#fff",
  textAlign: "center",
  fontSize: 13.5,
  fontWeight: 600,
  letterSpacing: ".04em",
  padding: "13px 0",
  cursor: "pointer",
  border: "none",
  width: "100%",
  fontFamily: "inherit",
}

/** MI43:113-127. */
export function EnrolAuthenticatorStep({
  enrolment,
  qrImage,
  code,
  onCodeChange,
  onVerify,
  canVerify,
  error,
  onBackToSignin,
  from = "set-password",
}: {
  enrolment: MfaEnrolment | null
  /** The QR, drawn in this browser from the otpauth URI. */
  qrImage: string | null
  code: string
  onCodeChange: (value: string) => void
  onVerify: () => void
  /** A whole code, a begun enrolment, and nothing already in flight. */
  canVerify: boolean
  error: string | null
  /** Set once this enrolment cannot go on: the way back is to sign in. */
  onBackToSignin: (() => void) | null
  /** The walk that reached here; decides the sub-line only. */
  from?: PlatformEnrolmentFrom
}) {
  return (
    <>
      <div style={titleStyle}>{PLATFORM_ENROL_TITLE}</div>
      <div
        style={{ fontSize: 13, color: C.body, marginTop: 5, lineHeight: 1.6 }}
      >
        {subline(from)}
      </div>

      <div
        style={{
          display: "flex",
          gap: 16,
          alignItems: "center",
          marginTop: 14,
        }}
      >
        <div
          style={{
            width: 104,
            height: 104,
            background: "#F0F3F7",
            padding: 8,
            flex: "0 0 104px",
            boxSizing: "border-box",
          }}
        >
          {qrImage && (
            // eslint-disable-next-line @next/next/no-img-element -- a data: URL drawn in this browser; next/image has nothing to optimise
            <img
              src={qrImage}
              alt="Scan this with your authenticator app"
              width={88}
              height={88}
              style={{ display: "block", width: 88, height: 88 }}
            />
          )}
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 11, color: C.label }}>
            {PLATFORM_ENROL_MANUAL_LABEL}
          </div>
          <div
            style={{
              fontFamily: MONO,
              fontSize: 12,
              color: C.ink,
              marginTop: 4,
              wordBreak: "break-all",
            }}
          >
            {enrolment?.manualEntry}
          </div>
        </div>
      </div>

      <div style={{ fontSize: 12, color: C.body, margin: "14px 0 6px" }}>
        {PLATFORM_ENROL_CODE_LABEL}
      </div>
      <input
        value={code}
        onChange={(e) => onCodeChange(enrolmentCodeInput(e.target.value))}
        onKeyDown={(e) => e.key === "Enter" && canVerify && onVerify()}
        placeholder={PLATFORM_ENROL_CODE_PLACEHOLDER}
        inputMode="numeric"
        autoComplete="one-time-code"
        /*
          B144 §G6's last clause: the accessible name on EVERY console MFA
          code box is "Authenticator code". This box announced its visible
          label instead, which §G6 has just turned into a whole sentence
          ending in a full stop — a screen reader would read the instruction
          where the other three boxes give it a name.
        */
        aria-label={PLATFORM_MFA_CODE_NAME}
        style={{
          width: "100%",
          boxSizing: "border-box",
          background: C.field,
          border: "1px solid #DFE4EA",
          padding: "11px 13px",
          fontFamily: MONO,
          fontSize: 15,
          letterSpacing: ".3em",
          color: C.ink,
          // No inline `outline`: the ruled ring — "2px accent outline, 2px
          // offset" (bundle 65 ruling #8, README:1418-1419) — is a stylesheet
          // rule in platform-tokens.css, and an inline outline beats it
          // outright.
        }}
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

      <button
        type="button"
        onClick={onVerify}
        disabled={!canVerify}
        style={{ ...actionStyle, cursor: canVerify ? "pointer" : "default" }}
      >
        {PLATFORM_ENROL_VERIFY_BUTTON}
      </button>

      {onBackToSignin && (
        <button
          type="button"
          onClick={onBackToSignin}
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
      )}
    </>
  )
}

/** MI43:130-135. The codes exist here once; nothing can show them again. */
export function RecoveryCodesStep({
  codes,
  onDone,
}: {
  codes: string[]
  onDone: () => void
}) {
  return (
    <>
      <div style={titleStyle}>{PLATFORM_RECOVERY_TITLE}</div>
      <div
        style={{
          fontSize: 13,
          color: "#B4553C",
          marginTop: 5,
          lineHeight: 1.6,
          fontWeight: 500,
        }}
      >
        {PLATFORM_RECOVERY_WARNING}
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 6,
          background: C.field,
          padding: "14px 16px",
          marginTop: 12,
          fontFamily: MONO,
          fontSize: 12,
          color: C.ink,
        }}
      >
        {codes.map((c) => (
          <div key={c}>{c}</div>
        ))}
      </div>
      <button type="button" onClick={onDone} style={actionStyle}>
        {PLATFORM_RECOVERY_DONE_BUTTON}
      </button>
    </>
  )
}

/**
 * The walk itself, from a begun enrolment to the console.
 *
 * `password` is the one just proved, kept only until the console session is
 * made from it. The recovery codes show whether or not that session opened;
 * without one, the button takes the console's own sign-in instead.
 */
export function PlatformEnrolment({
  enrolmentToken,
  start,
  password,
  onBackToSignin,
  from = "set-password",
}: {
  enrolmentToken: string
  start: PlatformEnrolmentStart
  password: string
  onBackToSignin: () => void
  /** The walk that reached here; decides the sub-line only. */
  from?: PlatformEnrolmentFrom
}) {
  const router = useRouter()

  const [code, setCode] = useState("")
  const [busy, setBusy] = useState(false)
  // Every change of step comes from lib/auth: enrolmentStepFromStart, then
  // enrolmentAfterVerify. Neither holds a destination, so nothing here leaves
  // the page before the codes are acknowledged.
  const [step, setStep] = useState<PlatformEnrolmentStep>(() =>
    enrolmentStepFromStart(start)
  )
  const [qr, setQr] = useState<{ uri: string; dataUrl: string } | null>(null)

  const uri = start.enrolment?.uri ?? null

  // Drawn here from the otpauth URI: the secret never leaves this browser to
  // become an image somewhere else. Keyed by the URI it was drawn from, so it
  // can never be shown against another enrolment.
  useEffect(() => {
    if (!uri) return

    let cancelled = false

    void QRCode.toDataURL(uri, {
      margin: 0,
      width: 176,
      color: { dark: "#141A22", light: "#F0F3F7" },
    })
      .then((dataUrl) => {
        if (!cancelled) setQr({ uri, dataUrl })
      })
      .catch(() => {
        // The box stays empty. The secret beside it is the drawn way in
        // without a QR: "Can't scan? Enter this secret by hand:".
      })

    return () => {
      cancelled = true
    }
  }, [uri])

  const canVerify = enrolmentCanVerify(step, code, busy)

  const verify = async () => {
    if (!canVerify) return

    setBusy(true)
    // An open step, so this only clears the last refusal while the code is
    // checked.
    setStep({ stage: "enrol", ended: false, error: null })

    const next = enrolmentAfterVerify(
      await verifyPlatformEnrolment({ enrolmentToken, code, password })
    )

    setBusy(false)
    if (next.stage === "codes") setCode("")
    setStep(next)
  }

  if (step.stage === "codes") {
    const { sessionOpened } = step

    return (
      <RecoveryCodesStep
        codes={step.recoveryCodes}
        onDone={() => acknowledgeRecoveryCodes(router, sessionOpened)}
      />
    )
  }

  return (
    <EnrolAuthenticatorStep
      enrolment={start.enrolment}
      qrImage={qr && qr.uri === uri ? qr.dataUrl : null}
      code={code}
      onCodeChange={setCode}
      onVerify={() => void verify()}
      canVerify={canVerify}
      error={step.error}
      onBackToSignin={step.ended ? onBackToSignin : null}
      from={from}
    />
  )
}
