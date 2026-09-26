"use client"

import { useRef, useState } from "react"

import {
  drawsHost,
  drawsLettermark,
  SIGN_IN_TILE_INK,
  signInErrorLine,
  type TenantChrome,
} from "@/lib/tenant/chrome"
import { SessionEndedBanner } from "@/lib/session/SessionEndedBanner"
import { useSessionEndBanner } from "@/lib/session/useSessionTimeout"
import {
  askForFreshInvitation,
  FRESH_INVITATION,
  freshInvitationLabel,
  NO_REFUSAL,
  plainRefusal,
  renewalSlot,
  renewalStillApplies,
  type SignInRefusal,
} from "@/modules/portal/data/auth"

/**
 * Staff sign-in, lifted from the bundle 25 canvas as the presentation layer
 * over the real authentication call.
 *
 * Two rules from Design carry with the layout, and both change what the canvas
 * did rather than how it looks.
 *
 * The role comes from the session, never from the address. The canvas decided
 * it by pattern-matching the email, which would let anyone pick their own
 * permissions by typing a different one.
 *
 * An unknown email must not reveal whether the account exists — same card,
 * same timing, generic copy. The canvas greeted the account by name, which
 * turns this form into a directory of who works here. So the identity card
 * echoes what was typed rather than anything the server knows, and there is no
 * account lookup behind the first step at all: a request whose response must
 * be identical either way is a request worth not making. The delay is fixed
 * for the same reason — timing is a side channel.
 *
 * Whether a real account exists is therefore only ever settled by the password
 * submit, and its failure copy is deliberately generic.
 */

const STEP_DELAY_MS = 420

/** The card's footer, IP37:85, extracted by script. */
const FOOTER = {
  before:
    "Accounts are created by your institution admin — there is no self-signup. ",
  link: "Forgot your password?",
  after: " A reset link goes to your work email.",
} as const

export function PortalSignIn({
  chrome,
  emailPlaceholder,
  initialEmail = "",
  onSignIn,
  onForgot,
  onRenewed,
}: {
  /**
   * The institution over the photograph (IP37:54-60), from the tenant record.
   * Null when no institution is resolved: then the identity block is not
   * drawn at all, rather than a school that is not this one, and the error
   * slot says the address belongs to no school (bundle 62 ruling 6c).
   */
  chrome: Pick<TenantChrome, "school" | "host" | "lettermark"> | null
  /**
   * On the institution's staff email-domain rule (D12), or the drawn fallback
   * when none is set — never the tenant host.
   */
  emailPlaceholder: string
  /** The address to show again on returning from the forgot card. */
  initialEmail?: string
  /** Resolves to the refusal to show, or null when the session is established. */
  onSignIn: (email: string, password: string) => Promise<SignInRefusal | null>
  /** Opens the forgot card with what was typed (IP37:2219). */
  onForgot: (email: string) => void
  /**
   * A fresh invitation was asked for and the API took the request: land on
   * the Ask sent card with this address (bundle 65 ruling 1; IP42:2250).
   */
  onRenewed: (email: string) => void
}) {
  const [step, setStep] = useState<"email" | "pass">("email")
  const [email, setEmail] = useState(initialEmail)
  const [password, setPassword] = useState("")
  // The error slot's line, and — for the expired invitation only — the
  // address the fresh-invitation action renews for (bundle 64), and whether
  // an ask for it failed (bundle 65 ruling 2).
  const [refusal, setRefusal] = useState<SignInRefusal>(NO_REFUSAL)
  const error = refusal.line
  const slot = renewalSlot(refusal)
  const [busy, setBusy] = useState(false)

  // One renewal at a time. The ref is what ignores a second press in the same
  // tick; the state reads "Asking…" on the control and disables it meanwhile
  // (bundle 65 ruling 3).
  const renewing = useRef(false)
  const [renewBusy, setRenewBusy] = useState(false)
  // The refusal on the card right now, read when a renewal's answer comes
  // back: it applies while the card still offers the action for the same
  // address (renewalStillApplies). Kept beside the state by every write
  // rather than during render.
  const shown = useRef<SignInRefusal>(NO_REFUSAL)
  const show = (next: SignInRefusal) => {
    shown.current = next
    setRefusal(next)
  }

  // Bundle 32: the first character of what was typed, and nothing more.
  // Splitting the local part into initials would infer a name from an
  // address, which is a shape of disclosure even when it discloses no fact.
  const initials = (email.trim()[0] ?? "?").toUpperCase()

  const errorLine = signInErrorLine(error, chrome)

  /**
   * Why the last session ended, read here because this is the screen the ruling
   * draws the banner on (bundle 46 §"Bundle 71": "EXPIRED: on the sign-in
   * screen, a top banner"). Read, not consumed — the record is taken on the next
   * sign-in, by the page, which is what returns this person to the screen they
   * were on and hands their drafts back to the composers that own them.
   */
  const expired = useSessionEndBanner("portal")

  const submit = async () => {
    if (busy) return

    if (step === "email") {
      if (email.indexOf("@") <= 0) {
        show(plainRefusal("Enter your work email."))
        return
      }
      show(NO_REFUSAL)
      setBusy(true)
      // Fixed, not measured: a lookup that took longer for real accounts
      // would leak exactly what the generic copy is there to withhold.
      await new Promise((r) => setTimeout(r, STEP_DELAY_MS))
      setBusy(false)
      setStep("pass")
      return
    }

    if (password.length < 4) {
      show(plainRefusal("Enter your password to continue."))
      return
    }

    setBusy(true)
    // A new attempt takes the last refusal's action away with its line.
    show(NO_REFUSAL)
    const answer = await onSignIn(email.trim(), password)
    setBusy(false)
    if (answer !== null) show(answer)
  }

  const askAgain = async (asked: SignInRefusal) => {
    if (asked.renewFor === null) return

    const answer = await askForFreshInvitation(asked.renewFor, {
      inFlight: renewing,
      busy: setRenewBusy,
      stillShowing: () => renewalStillApplies(shown.current, asked),
    })

    if (answer.type === "sent") onRenewed(answer.email)
    if (answer.type === "refused") show(answer.refusal)
  }

  return (
    <div
      className="qhub-portal"
      data-theme="light"
      style={{
        /*
         * 80% — the production render, as the console already does.
         *
         * `zoom`, not `transform: scale()`: zoom re-lays-out at the new size so
         * everything inside still measures and wraps correctly, where scale
         * would shrink a full-size layout and leave the page the wrong shape.
         *
         * The portal behind it renders at the same 80% (PortalShell), so the
         * scale doesn't change once staff are in.
         */
        zoom: 0.8,
        // The same factor, readable by calc(). Viewport units resolve BEFORE
        // the zoom and are then scaled by it, so a bare 100vh would paint four
        // fifths of the screen and leave a band of nothing under the image.
        ["--zoom" as string]: 0.8,
        minHeight: "calc(100vh / var(--zoom))",
        background: "url('/portal-login-bg.jpg') center/cover no-repeat",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        position: "relative",
      }}
    >
      {/*
        What the last session left, if it ended on its own: the reason and the
        screen to come back to (IP:217-222). Fixed to the top of the window,
        above the wash and the card — and true of the sign-in card whichever
        step it is on, so it is chrome over it rather than a step inside it.
      */}
      <SessionEndedBanner {...expired} />

      <div
        style={{
          position: "absolute",
          inset: 0,
          background: "rgba(10,14,26,.28)",
        }}
      />

      {chrome !== null && (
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
          {/* IP37:55's white tile, with the institution's own initials. A
              name with no significant word has none, and no empty tile. The
              initials take the accent (bundle 62 ruling 7). */}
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
            {/* The address links actually use (Q13). With no primary domain
                the line collapses (bundle 62 ruling 6e). */}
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
            background: "var(--card)",
            boxShadow: "0 40px 100px rgba(8,12,18,.45)",
            padding: "32px 32px 28px",
          }}
        >
          <div
            style={{
              fontSize: 19,
              fontWeight: 600,
              letterSpacing: "-0.015em",
              color: "var(--txt)",
            }}
          >
            Staff sign in
          </div>
          <div
            style={{
              fontSize: 12.5,
              color: "var(--txt3)",
              margin: "5px 0 20px",
              lineHeight: 1.5,
            }}
          >
            The institution portal for registry staff and lecturers. Students
            use the student app.
          </div>

          <Label>Work email</Label>
          <input
            value={email}
            onChange={(e) => {
              setEmail(e.target.value)
              // Editing the address invalidates the step it opened.
              setStep("email")
              setPassword("")
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") void submit()
            }}
            placeholder={emailPlaceholder}
            autoComplete="username"
            style={FIELD}
          />

          {step === "pass" && (
            <div
              style={{
                animation: "ipReveal .45s cubic-bezier(.2,.8,.25,1) both",
                // The slide has to clip, but `overflow: hidden` clips at the
                // PADDING box, and the ruled ring is painted 2px outside the
                // border box and is itself 2px wide - it occupies 2-4px of
                // clearance, so 4px is the room it needs. Without it the
                // password field below loses its left, right and bottom
                // strokes: it is `width: 100%` / border-box, so its border box
                // spans this wrapper's full content width, and it is the last
                // child. That field carried `outline: "none"` before this
                // slice, so the ring is the only focus paint it has. Each
                // inset is cancelled by its matching negative margin, so the
                // laid-out geometry is byte-for-byte what it was.
                overflow: "hidden",
                paddingInline: 4,
                marginInline: -4,
                paddingBottom: 4,
                marginBottom: -4,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  background: "var(--accent-soft)",
                  border: "1px solid var(--accent-brd)",
                  borderRadius: 11,
                  padding: "10px 13px",
                  marginTop: 12,
                }}
              >
                <div
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 999,
                    background: "var(--accent)",
                    color: "#fff",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 11,
                    fontWeight: 600,
                    flex: "0 0 30px",
                  }}
                >
                  {initials}
                </div>
                <div style={{ minWidth: 0 }}>
                  {/* An echo of the address, not a greeting by name: the
                      card must read the same for an account that does not
                      exist. Name and role come from the session after auth
                      succeeds — never before. */}
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 600,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {email}
                  </div>
                  <div style={{ fontSize: 11.5, color: "var(--txt3)" }}>
                    Enter the password for this account to continue.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setStep("email")
                    setPassword("")
                    // lgBack (IP42:2267) clears the line and the action.
                    show(NO_REFUSAL)
                  }}
                  style={{
                    marginLeft: "auto",
                    fontSize: 11.5,
                    color: "var(--txt3)",
                    cursor: "pointer",
                    border: "none",
                    background: "transparent",
                    fontFamily: "inherit",
                    whiteSpace: "nowrap",
                  }}
                >
                  Not you?
                </button>
              </div>

              <Label style={{ margin: "14px 0 6px" }}>Password</Label>
              <input
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void submit()
                }}
                type="password"
                placeholder="••••••••"
                autoComplete="current-password"
                style={FIELD}
              />
            </div>
          )}

          {errorLine !== "" && (
            <div
              style={{
                fontSize: 12,
                color: "var(--neg)",
                marginTop: 10,
                lineHeight: 1.55,
              }}
            >
              {errorLine}
            </div>
          )}

          {/* IP42:84-85 — a failed ask: this line INSTEAD of the action and
              its sub-line, with the expired sentence kept above (ruling 2). */}
          {slot === "failed" && (
            <div
              style={{
                fontSize: 12,
                color: "var(--neg)",
                marginTop: 8,
                lineHeight: 1.55,
              }}
            >
              {FRESH_INVITATION.failed}
            </div>
          )}

          {/* IP42:88-91 — under the expired-invitation refusal only. A real
              button (IP42:89): "Asking…" and disabled while the ask is out
              (ruling 3), the accent focus ring from the keyboard (ruling 8). */}
          {slot === "action" && (
            <>
              <button
                type="button"
                className="portal-focus-ring"
                aria-busy={renewBusy}
                disabled={renewBusy}
                onClick={() => void askAgain(refusal)}
                style={{
                  display: "inline-block",
                  fontSize: 12,
                  fontWeight: 500,
                  color: "var(--accent)",
                  border: "1px solid var(--accent-brd)",
                  borderRadius: 9,
                  padding: "7px 13px",
                  marginTop: 8,
                  cursor: "pointer",
                  background: "transparent",
                  fontFamily: "inherit",
                  textAlign: "start",
                }}
              >
                {freshInvitationLabel(renewBusy)}
              </button>
              <div
                style={{
                  fontSize: 11,
                  color: "var(--txt4)",
                  marginTop: 6,
                }}
              >
                {FRESH_INVITATION.sub}
              </div>
            </>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={() => void submit()}
            style={{
              width: "100%",
              background: "var(--accent)",
              color: "#fff",
              textAlign: "center",
              fontSize: 13.5,
              fontWeight: 500,
              padding: "12px 0",
              borderRadius: 11,
              cursor: busy ? "default" : "pointer",
              marginTop: 18,
              border: "none",
              fontFamily: "inherit",
              opacity: busy ? 0.7 : 1,
            }}
          >
            {busy ? "…" : step === "email" ? "Continue" : "Sign in"}
          </button>

          <div
            style={{
              fontSize: 11.5,
              color: "var(--txt4)",
              marginTop: 14,
              lineHeight: 1.5,
            }}
          >
            {FOOTER.before}
            <button
              type="button"
              onClick={() => onForgot(email)}
              style={{
                color: "var(--accent)",
                cursor: "pointer",
                border: "none",
                background: "transparent",
                padding: 0,
                font: "inherit",
              }}
            >
              {FOOTER.link}
            </button>
            {FOOTER.after}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 7,
            marginTop: 16,
            fontSize: 11.5,
            color: "rgba(255,255,255,.9)",
            textShadow: "0 1px 6px rgba(8,12,18,.5)",
          }}
        >
          Powered by
          {/* eslint-disable-next-line @next/next/no-img-element -- supplied GIF artwork, used verbatim */}
          <img
            src="/brand/qverse-lockup-color-white.gif"
            alt="Qverse"
            style={{ height: 16, width: "auto" }}
          />
        </div>
      </div>
    </div>
  )
}

function Label({
  style,
  children,
}: {
  style?: React.CSSProperties
  children: React.ReactNode
}) {
  return (
    <div
      style={{
        fontSize: 12,
        color: "var(--txt3)",
        marginBottom: 6,
        ...style,
      }}
    >
      {children}
    </div>
  )
}

const FIELD: React.CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  background: "var(--panel)",
  border: "1px solid var(--line-strong)",
  borderRadius: 10,
  padding: "11px 13px",
  fontSize: 13.5,
  color: "var(--txt)",
  fontFamily: "inherit",
}
