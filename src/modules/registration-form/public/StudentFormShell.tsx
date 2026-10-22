import "@/modules/registration-form/public/registration-form-tokens.css"

import type { PublicBrand } from "./types"

/**
 * THE PAGE A STUDENT LANDS ON — S9B.2, canvas `Registration Form.dc.html:28`,
 * `:35-45`, `:48-53`.
 *
 * ===================================================================
 * SERVER COMPONENTS, BECAUSE NOTHING HERE IS INTERACTIVE
 * ===================================================================
 * The header draws the school's identity and the notice card draws a sentence.
 * Neither has state, a handler or an effect, so neither needs to reach the
 * browser as JavaScript — and the notice path is the whole page for three of
 * the four states.
 *
 * ===================================================================
 * EVERY STYLE IS THE CANVAS'S, INLINE, BECAUSE THE CANVAS'S ARE
 * ===================================================================
 * The drawn page styles inline against the ported tokens rather than through
 * utility classes, and lifting it verbatim is the instruction. Reaching for
 * Tailwind here would mean re-deciding every value in a different vocabulary,
 * which is where drift starts.
 */

/** The brand the header draws, with the canvas's own fallbacks applied. */
export type StudentFormChrome = {
  /** `brandV.brand` — `B.color || "#1D5FBF"` (`:206`). */
  color: string
  logoUrl: string | null
  school: string
  /** The lettermark drawn when there is no logo. */
  short: string
  title: string
}

/**
 * The header's values, or null when there is nothing to draw one from.
 *
 * THE FALLBACKS ARE THE CANVAS'S, each one taken from `brandV` (`:206`): the
 * brand colour falls back to #1D5FBF, and `school`, `short` and `title` are
 * drawn as the empty string rather than as a placeholder, because the canvas
 * interpolates them bare. A school that has not set a title gets a header with
 * no title, which is what was drawn.
 */
export function chromeFor(
  brand: PublicBrand | null,
  school: string | null,
  short: string | null
): StudentFormChrome | null {
  if (brand === null) {
    return null
  }

  return {
    color: brand.color ?? "#1D5FBF",
    logoUrl: brand.logoUrl,
    school: school ?? "",
    short: short ?? "",
    title: brand.title ?? "",
  }
}

/** The branded bar above the card — canvas `:35-45`. */
export function StudentFormHeader({ chrome }: { chrome: StudentFormChrome }) {
  return (
    <div style={{ background: chrome.color, color: "#fff" }}>
      <div
        style={{
          maxWidth: 880,
          margin: "0 auto",
          padding: "22px 20px 26px",
          display: "flex",
          alignItems: "center",
          gap: 14,
        }}
      >
        {chrome.logoUrl === null ? (
          <div
            style={{
              width: 52,
              height: 52,
              flex: "0 0 52px",
              borderRadius: 12,
              background: "rgba(255,255,255,.95)",
              color: chrome.color,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 15,
              fontWeight: 700,
              letterSpacing: ".02em",
            }}
          >
            {chrome.short}
          </div>
        ) : (
          <div
            role="img"
            aria-label={`${chrome.school} logo`}
            style={{
              width: 52,
              height: 52,
              flex: "0 0 52px",
              borderRadius: 12,
              background: `#fff url("${chrome.logoUrl}") center / 86% no-repeat`,
            }}
          />
        )}

        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 12, opacity: 0.85, letterSpacing: ".02em" }}>
            {chrome.school}
          </div>
          <div
            style={{
              fontSize: 21,
              fontWeight: 600,
              letterSpacing: "-0.015em",
              marginTop: 2,
              lineHeight: 1.25,
              textWrap: "pretty",
            }}
          >
            {chrome.title}
          </div>
        </div>
      </div>
    </div>
  )
}

/**
 * One of the three not-open cards — canvas `:48-53`.
 *
 * `margin-top:-12px` IS THE CANVAS'S and is what lifts the card over the
 * brand bar's bottom edge. It is kept even when there is no header above it,
 * because the alternative is a second variant nobody drew.
 */
export function StudentFormNotice({
  title,
  body,
}: {
  title: string
  body: string
}) {
  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 18,
        boxShadow: "var(--shadow-card)",
        padding: "28px 24px",
        marginTop: -12,
        textAlign: "center",
      }}
    >
      <div style={{ fontSize: 18, fontWeight: 600 }}>{title}</div>
      <div
        style={{
          fontSize: 13.5,
          color: "var(--txt2)",
          marginTop: 8,
          lineHeight: 1.6,
        }}
      >
        {body}
      </div>
    </div>
  )
}

/** The page's ground and column — canvas `:28` and `:46`. */
export function StudentFormShell({
  chrome,
  children,
}: {
  chrome: StudentFormChrome | null
  children: React.ReactNode
}) {
  return (
    <div
      className="qhub-register"
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {chrome === null ? null : <StudentFormHeader chrome={chrome} />}

      <div
        style={{
          flex: 1,
          width: "100%",
          maxWidth: 880,
          margin: "0 auto",
          padding: "0 16px 40px",
        }}
      >
        {children}
      </div>
    </div>
  )
}
