"use client"

import type { ReactNode } from "react"

/**
 * A drawer pane's embedded screen — B132 §3's fourth element.
 *
 * ===================================================================
 * THE CANVAS'S IFRAME, TRANSLATED
 * ===================================================================
 * `Marketing Intelligence.dc.html` draws every screen-bearing drawer tab the
 * same way: a signpost row, then
 *
 *   <iframe src="{{ dSiteSrc }}" style="display:block; width:100%;
 *           height:calc(100vh - 230px); border:0; border-radius:14px;
 *           background:var(--bg);">
 *
 * — at `:3414` (Streaming), `:3424` (Fee collection), `:3432` (Website),
 * `:3440` (Programmes), `:3448` (Academic calendar), `:3456` (Settlements),
 * `:3464` (Registration form) and `:3472` (Fees & contract). EIGHT tabs, one
 * box, identical bytes — `grep -c "calc(100vh - 230px)"` over the canvas
 * answers 8, which is where that count comes from rather than from reading
 * the block and counting by eye.
 *
 * On a canvas an iframe is the only way to show another drawn screen. In
 * production the screen is a component, so what has to be translated is the
 * BOX — and the box is load-bearing, not decoration. It is what stops a tall
 * screen from growing the drawer's own scroll until the signpost row and the
 * tab menu scroll away above it. `height: calc(100vh - 230px)` is the drawn
 * value; `overflow: auto` is what the iframe gave for free.
 *
 * ===================================================================
 * WHY A COMPONENT AND NOT A STYLE OBJECT
 * ===================================================================
 * Four panes need it and a fifth will. A copied style block is four places
 * for `230px` to drift to `220px`, and the drift is invisible in review —
 * every copy still looks like a scrolling box.
 *
 * `label` names the region for a screen reader, which the iframe's own
 * `title` attribute did on the canvas ("Fee collection", "Website",
 * "Registration form builder"). A scrollable region with no name is one a
 * keyboard user lands in without being told what it is.
 */
export function EmbeddedScreen({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <div
      role="region"
      aria-label={label}
      /*
       * `tabIndex={0}` because the region SCROLLS. A keyboard user who cannot
       * focus it cannot scroll it, and everything inside a drawer pane this
       * tall is reachable only by scrolling. Browsers do not make a scrollable
       * div focusable on their own.
       */
      tabIndex={0}
      style={{
        display: "block",
        width: "100%",
        height: "calc(100vh - 230px)",
        overflow: "auto",
        border: 0,
        borderRadius: 14,
        background: "var(--bg)",
        /*
         * The canvas's iframe has no padding because the framed page carries
         * its own. A native embed has none, so the drawn screens would start
         * flush against the rounded corner.
         */
        padding: 14,
      }}
    >
      {children}
    </div>
  )
}
