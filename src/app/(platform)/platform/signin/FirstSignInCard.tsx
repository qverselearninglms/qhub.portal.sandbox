"use client"

/**
 * The console sign-in's first-run card, "Welcome to QHub" (MI43:92-108):
 * the invited address in, a single-use link out.
 *
 * It never sets a password. Collecting one against a bare address would let
 * anybody take over any account; the link is what proves the person owns the
 * address, and the password is set on the page it opens.
 *
 * The answer is the same whether or not the address was invited, so the sent
 * state stays on this card and says nothing about who has an account.
 *
 * Its own file so the card can be rendered in a test; a page file may export
 * nothing but the page.
 */

// Straight from the design's palette.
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
  infoBg: "#EDF3FC",
} as const

const linkStyle: React.CSSProperties = {
  fontSize: 12.5,
  color: C.accent,
  cursor: "pointer",
  background: "none",
  border: "none",
  padding: 0,
  fontFamily: "inherit",
  display: "block",
}

export function FirstSignInCard({
  email,
  onEmailChange,
  invalid,
  sent,
  busy,
  onSend,
  onBack,
}: {
  email: string
  onEmailChange: (value: string) => void
  /** The address did not look like one (MI43:103-105). */
  invalid: boolean
  /** The link was asked for. The card keeps its title (MI43:94-98). */
  sent: boolean
  busy: boolean
  onSend: () => void
  onBack: () => void
}) {
  return (
    <>
      <div
        style={{
          fontSize: 21,
          fontWeight: 600,
          letterSpacing: "-0.02em",
        }}
      >
        Welcome to QHub
      </div>

      {sent ? (
        <>
          {/*
            The reset card's sent words (MI43:78), not this card's canvas
            line (MI43:95, "24 hours"): this card sends the 60-minute reset
            link (D15c, Q1). Canvas correction requested from Design as D-09.
          */}
          <div
            style={{
              fontSize: 13,
              color: C.bodyStrong,
              lineHeight: 1.6,
              marginTop: 14,
              background: C.infoBg,
              padding: "12px 14px",
            }}
          >
            If that address belongs to a QHub account, a reset link is on its
            way. It expires in 60 minutes and works once. Nothing is revealed
            about whether the account exists.
          </div>
          <button
            type="button"
            onClick={onBack}
            style={{ ...linkStyle, marginTop: 14 }}
          >
            ← Back to sign in
          </button>
        </>
      ) : (
        <>
          <div style={{ fontSize: 13, color: C.body, marginTop: 5 }}>
            First sign-in — tell us the invited address and we send a single-use
            link where you set your password.
          </div>
          <div
            style={{
              fontSize: 11,
              letterSpacing: ".07em",
              color: C.label,
              marginTop: 22,
              marginBottom: 7,
            }}
          >
            INVITED EMAIL
          </div>
          <input
            value={email}
            onChange={(e) => onEmailChange(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && onSend()}
            placeholder="you@qhub.io"
            style={{
              width: "100%",
              boxSizing: "border-box",
              background: C.field,
              border: `1px solid ${C.fieldBorder}`,
              padding: "12px 14px",
              fontSize: 14,
              color: C.ink,
              // No inline `outline`: the ruled ring — "2px accent outline, 2px
              // offset" (bundle 65 ruling #8, README:1418-1419) — is a
              // stylesheet rule in platform-tokens.css, and an inline outline
              // beats it outright.
              fontFamily: "inherit",
            }}
            aria-label="Invited email"
          />
          {invalid && (
            <div
              style={{
                fontSize: 12.5,
                color: C.negText,
                background: C.negBg,
                padding: "9px 12px",
                marginTop: 12,
              }}
            >
              That doesn&apos;t look like an email address.
            </div>
          )}
          <div style={{ fontSize: 12, color: C.label, marginTop: 12 }}>
            The response is the same whether or not the address is invited —
            this screen never confirms who has an account.
          </div>
          {/* D15c's name for it; the canvas still says "Send set-password link" (D-09). */}
          <button
            type="button"
            onClick={onSend}
            disabled={busy}
            style={{
              marginTop: 16,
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
            Send my setup link
          </button>
          <button
            type="button"
            onClick={onBack}
            style={{ ...linkStyle, marginTop: 16 }}
          >
            ← Back to sign in
          </button>
        </>
      )}
    </>
  )
}
