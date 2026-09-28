"use client"

import { useState } from "react"

import { SessionEndedBanner } from "@/lib/session/SessionEndedBanner"
import { useSessionEndBanner } from "@/lib/session/useSessionTimeout"
import {
  drawsHost,
  drawsLettermark,
  SIGN_IN_TILE_INK,
  signInErrorLine,
  type TenantChrome,
} from "@/lib/tenant/chrome"
import { STUDENT_SIGN_IN_FOOTER as FOOTER } from "@/modules/learn/data/auth"

/**
 * What the matric field shows before the student has typed. SA:65 draws
 * "UNILAG/2023/41207" there.
 *
 * That is seed data, like every other unilag string on the canvas (README D12
 * FALLBACK) — but unlike the staff card's email placeholder there is no tenant
 * setting to read in its place. GET /tenant/public serves the name, the short
 * name, the lettermark, the staff email-domain rule and the link host, and
 * none of them says how this institution numbers its students. An example
 * rebuilt from the lettermark would still invent the year, the separator and
 * the serial, and a format that is not this school's is worse than no example
 * at all. So the placeholder names what the field wants and no institution —
 * the shape the staff fallback already takes ("you@your school's domain").
 */
export const STUDENT_MATRIC_PLACEHOLDER = "Your matric number"

/**
 * Student sign-in, lifted from the bundle 25 canvas as the presentation layer
 * over the real authentication call.
 *
 * Students sign in with a matric number rather than an email, which is the one
 * identifier every enrolled student is certain to have and to remember.
 *
 * The canvas paints this screen in literal hex rather than tokens because it
 * is always light — it sits on a photograph — and that is kept: it removes any
 * chance of the app's dark theme reaching a card that was never designed for
 * it.
 *
 * Unlike the portal's, this form is single-step, so there is no identity card
 * to leak an account's existence. The failure copy is still deliberately
 * generic: a wrong password and an unknown matric number read the same.
 */

export function StudentSignIn({
  chrome,
  initialMatric = "",
  onSignIn,
  onForgot,
}: {
  /**
   * The institution over the photograph (SA37:53-59), from the tenant record.
   * Null when no institution is resolved: then the identity block is not
   * drawn at all, rather than a school that is not this one, and the error
   * slot says the address belongs to no school (bundle 62 ruling 6c).
   */
  chrome: Pick<TenantChrome, "school" | "host" | "lettermark"> | null
  /** The matric number to show again on returning from the forgot card. */
  initialMatric?: string
  /** Resolves to an error message, or null when the session is established. */
  onSignIn: (matric: string, password: string) => Promise<string | null>
  /**
   * Opens the forgot card (SA37:1429). The matric number goes up only so the
   * sign-in card still has it on the way back; the forgot card asks for an
   * email and starts empty.
   */
  onForgot: (matric: string) => void
}) {
  const [matric, setMatric] = useState(initialMatric)
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  const errorLine = signInErrorLine(error, chrome)

  /**
   * Why the last session ended, if it ended on its own (bundle 46 §"Bundle 71":
   * "EXPIRED: on the sign-in screen, a top banner").
   *
   * The student app has no idle timeout and no absolute cap — that is the
   * ruling, not an omission — so the only way this banner appears here is the
   * 30-day refresh window closing, or the session being revoked. Either the
   * client's own clock reached the 30 days first (`refreshDays`, ./lib/session
   * policy) or the server refused to rotate the refresh token; both arrive as
   * the reason `refresh`, and both read "Your session ended — please sign in
   * again", the wording the canvas draws for exactly this app (SA:1503).
   *
   * Read, not consumed: the record is taken on the next sign-in, by the page,
   * which is what returns this student to the screen they were on.
   */
  const expired = useSessionEndBanner("student")

  const submit = async () => {
    if (busy) return

    if (matric.length < 6 || password.length < 4) {
      setError("Enter your matric number and password.")
      return
    }

    setBusy(true)
    setError("")
    const message = await onSignIn(matric.trim(), password)
    setBusy(false)
    if (message !== null) setError(message)
  }

  return (
    <div
      data-theme="light"
      style={{
        /*
         * 80% — the production render, as the console already does.
         *
         * `zoom`, not `transform: scale()`: zoom re-lays-out at the new size so
         * everything inside still measures and wraps correctly, where scale
         * would shrink a full-size layout and leave the page the wrong shape.
         *
         * The app behind it renders at the same 80% (LearnShell), so the
         * scale doesn't change once the student is in.
         */
        zoom: 0.8,
        // The same factor, readable by calc(). Viewport units resolve BEFORE
        // the zoom and are then scaled by it, so a bare 100vh would paint four
        // fifths of the screen and leave a band of nothing under the image.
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
      {/*
        What the last session left: the reason and the screen to come back to
        (SA:173-178). Fixed to the top of the window, above the wash and the
        card — and true of the card whether it is asking for a matric number or
        showing a refusal, so it is chrome over it rather than a state inside it.

        Wrapped in `.qhub-learn` for one reason: the banner is drawn in the
        student app's tokens (--surface-solid, --line-strong, --warn), and this
        card is its own `data-theme="light"` root OUTSIDE the shell, so the
        selector that defines them (learn-tokens.css:27) does not reach here.
        The wrapper defines the tokens and paints nothing itself. The class is
        deliberately not put on the root above, as the portal's card carries
        `qhub-portal`: that would also hand the card the shell's focus-ring rule,
        and these two screens already opt into the same ring by their own class
        (learn-tokens.css:253-291) — one designed surface, two rules painting it.

        Light, because both roots of this screen are fixed light by ruling and a
        dark banner over a light card is the one thing on it at a different
        theme — and `data-theme="light"` is what MAKES it so, not a note that
        it is. The dark token block is `.dark .qhub-learn` (learn-tokens.css),
        an ancestor selector, and next-themes puts `.dark` on <html> for every
        dark-OS device by default (attribute="class", defaultTheme="system",
        enableSystem) — so it reaches in here whatever the card's own root
        says, a descendant selector needing only SOME ancestor to match. That
        block now excludes `:not([data-theme="light"])`, which is the half of
        this that lives in the stylesheet; this attribute is the half that
        lives here, and neither works alone.
      */}
      <div className="qhub-learn" data-theme="light">
        <SessionEndedBanner {...expired} />
      </div>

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
          {/* SA38:54's white tile, with the institution's own initials in
              the accent. A name with no significant word has none, and no
              empty tile. */}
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
                className="learn-mono"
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
            background: "#FFFFFF",
            boxShadow: "0 40px 100px rgba(8,12,18,.45)",
            padding: "32px 32px 28px",
            color: "#151C26",
          }}
        >
          <div
            style={{
              fontSize: 19,
              fontWeight: 600,
              letterSpacing: "-0.015em",
            }}
          >
            Student sign in
          </div>
          {/* Says where staff go, so a lecturer who lands here is redirected
              by the copy rather than by a failed attempt. */}
          <div
            style={{
              fontSize: 12.5,
              color: "#7A8490",
              margin: "5px 0 20px",
              lineHeight: 1.5,
            }}
          >
            Your matric number and portal password. Staff sign in on the
            institution portal.
          </div>

          <div style={{ fontSize: 12, color: "#7A8490", marginBottom: 6 }}>
            Matric number
          </div>
          <input
            value={matric}
            onChange={(e) => setMatric(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void submit()
            }}
            placeholder={STUDENT_MATRIC_PLACEHOLDER}
            autoComplete="username"
            className="learn-mono learn-focus-ring"
            style={{ ...FIELD, fontSize: 12.5 }}
          />

          <div style={{ fontSize: 12, color: "#7A8490", margin: "14px 0 6px" }}>
            Password
          </div>
          <input
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void submit()
            }}
            type="password"
            placeholder="••••••••"
            autoComplete="current-password"
            className="learn-focus-ring"
            style={FIELD}
          />

          {errorLine !== "" && (
            <div style={{ fontSize: 12, color: "#B4553C", marginTop: 10 }}>
              {errorLine}
            </div>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={() => void submit()}
            className="learn-focus-ring"
            style={{
              width: "100%",
              background: "#1D5FBF",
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
            {busy ? "…" : "Sign in"}
          </button>

          <div
            style={{
              fontSize: 11.5,
              color: "#A4ACB6",
              marginTop: 14,
              lineHeight: 1.5,
            }}
          >
            {/* SA37:72 (D1). A real button for the drawn span, with the
                browser's button chrome reset so it reads as the drawn text. */}
            <button
              type="button"
              onClick={() => onForgot(matric)}
              className="learn-focus-ring"
              style={{
                color: "#1D5FBF",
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

const FIELD: React.CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  background: "#F5F7FA",
  border: "1px solid #DFE4EA",
  borderRadius: 10,
  padding: "11px 13px",
  fontSize: 13.5,
  color: "#151C26",
  fontFamily: "inherit",
}
