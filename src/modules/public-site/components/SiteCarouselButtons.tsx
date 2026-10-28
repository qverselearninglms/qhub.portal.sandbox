"use client"

import {
  NEXT_CHEVRON,
  NEXT_LABEL,
  PREVIOUS_CHEVRON,
  PREVIOUS_LABEL,
} from "../drawn"
import { INK } from "./site-ink"

/**
 * THE PREVIOUS / NEXT PAIR — canvas:111 (news), :120 (announcements),
 * :140 (training), :151 (testimonials).
 *
 * ===================================================================
 * DRAWN AS A `div`, SHIPPED AS A `button`
 * ===================================================================
 * The canvas writes each arrow as
 *
 *     <div onClick="{{ b.prev }}" aria-label="Previous" style="width:38px;
 *       height:38px; border:1.5px solid …; border-radius:6px; display:flex;
 *       align-items:center; justify-content:center; cursor:pointer;
 *       font-size:16px;">‹</div>
 *
 * and these are real `<button>`s here for two reasons that are not visual.
 * This repo's clickable-elements sweep walks every `.tsx` under `src/modules`
 * and `src/app` and holds a clickable `div`/`span`/`li`/`tr`/`td` to a named
 * list — a clickable div here reddens it. And a school's public page is the
 * one surface in the product a visitor cannot sign in to ask for help with,
 * so a control a keyboard cannot reach has no fallback at all.
 *
 * ===================================================================
 * THE FIVE PROPERTIES THAT UNDO THE UA BUTTON
 * ===================================================================
 * A `<button>` does not inherit what a `<div>` inherits, so reproducing the
 * drawing takes five declarations the canvas did not need to write:
 *
 *   `background`   — the UA default is a grey fill. Three of the four call
 *                    sites draw NO background (the arrow is transparent over
 *                    the section), and testimonials draws `#fff` (canvas:151).
 *                    So it is a prop whose default is the canvas's silence.
 *   `color`        — the glyph takes the section's colour by inheritance in
 *                    the canvas: `#1E2633` on the light sections, `#fff` on
 *                    the dark ones, which is the same value as the border in
 *                    all four. One `edge` drives both, as it does in the
 *                    markup.
 *   `fontFamily`   — UA buttons use the system face. The page is Geist
 *                    (canvas:23) and the glyphs are part of the drawing.
 *   `padding: 0`   — the UA pads; the 38×38 box does not.
 *   `boxSizing`    — `border-box`, which the canvas sets globally
 *                    (`* { box-sizing:border-box }`, canvas:17) and which
 *                    makes the 1.5px border fit inside 38px rather than add
 *                    to it.
 *
 * NO `outline` IS SET, in either direction. The repo's two focus-ring sweeps
 * hold the count of inline `outline` defeats at a flat zero across
 * `src/modules` and `src/app`, and a public page's arrows are exactly the
 * controls that ruling exists for.
 */
export function SiteCarouselButtons({
  onDark,
  background,
  onPrevious,
  onNext,
}: {
  /** The dark sections (`b.c.dark` ground): a `#fff` edge, as canvas:120. */
  onDark?: boolean
  /** canvas:151's `background:#fff`. Omitted everywhere else. */
  background?: string
  onPrevious: () => void
  onNext: () => void
}) {
  const edge = onDark ? "#fff" : INK

  const shell = {
    width: 38,
    height: 38,
    border: `1.5px solid ${edge}`,
    borderRadius: 6,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    cursor: "pointer",
    fontSize: 16,
    /* The five above. */
    background,
    color: edge,
    fontFamily: "inherit",
    padding: 0,
    boxSizing: "border-box",
  } as const

  return (
    <>
      <button
        type="button"
        aria-label={PREVIOUS_LABEL}
        onClick={onPrevious}
        style={shell}
      >
        {PREVIOUS_CHEVRON}
      </button>
      <button
        type="button"
        aria-label={NEXT_LABEL}
        onClick={onNext}
        style={shell}
      >
        {NEXT_CHEVRON}
      </button>
    </>
  )
}
