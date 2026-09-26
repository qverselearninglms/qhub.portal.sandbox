"use client"

/**
 * The banner an ended session leaves on the sign-in screen.
 *
 * Design of record: bundle 46, drawn identically in all three canvases —
 * "Marketing Intelligence.dc.html":199-204, "Institution Portal.dc.html":217-222,
 * "Student App.dc.html":173-178. One component for the same reason the warning
 * is one: the three blocks are the same block.
 *
 * README §"Bundle 71": "on the sign-in screen, a top banner (warn dot)". It
 * names the reason and the screen, and it is deliberately DISTINCT from the
 * wrong-password and revoked-session copy — this is not a refusal, nothing was
 * lost, and the only thing being asked for is a second sign-in. The absolute
 * cap uses this same banner, with "Your session reached its {8|12}-hour limit"
 * (./policy's `sessionExpiredTitle` decides which sentence).
 *
 * It sits OVER the card rather than inside it: fixed to the top of the
 * viewport, centred, as drawn. A sign-in card has five states already
 * (signin/mfa/enrol/forgot/invite) and this is true of all of them, so it is
 * chrome above the card and not a sixth state inside it.
 *
 * `max-width` is drawn in two of the three canvases (IP:218, SA:174) and not in
 * the console's (MI:200). It is kept: on any window wide enough to hold the
 * 460px banner it does nothing at all, and on one that is not, its absence is
 * a banner hanging off the side of the screen.
 */

import { type SessionEndBannerVals } from "./useSessionTimeout"

export type SessionEndedBannerProps = Pick<
  SessionEndBannerVals,
  "sxExpOn" | "sxExpTitle" | "sxExpBody"
>

export function SessionEndedBanner({
  sxExpOn,
  sxExpTitle,
  sxExpBody,
}: SessionEndedBannerProps) {
  if (!sxExpOn) return null

  return (
    <div
      // Announced, not interrupted: the card below is what the person came
      // here to use, and this explains why they are looking at it.
      role="status"
      style={{
        position: "fixed",
        top: 22,
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 95,
        width: 460,
        maxWidth: "calc(100vw - 32px)",
        background: "var(--surface-solid)",
        border: "1px solid var(--line-strong)",
        borderRadius: 14,
        boxShadow: "var(--shadow-pop)",
        padding: "13px 16px",
        display: "flex",
        gap: 11,
        alignItems: "flex-start",
        color: "var(--txt)",
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: 8,
          height: 8,
          borderRadius: 999,
          background: "var(--warn)",
          marginTop: 5,
          flex: "0 0 8px",
        }}
      />
      <div>
        <div style={{ fontSize: 13, fontWeight: 600 }}>{sxExpTitle}</div>
        <div
          style={{
            fontSize: 12,
            color: "var(--txt3)",
            marginTop: 3,
            lineHeight: 1.55,
          }}
        >
          {sxExpBody}
        </div>
      </div>
    </div>
  )
}
