import { tabLabel } from "@/modules/institutions/drawer/DrawerMenu"
import type {
  GoLiveClause,
  GoLiveJump,
} from "@/modules/institutions/drawer/go-live-jumps"

/**
 * B206 §2 / B207 ask 8 — WHAT THE JUMP ICON LOOKS LIKE AND SAYS.
 *
 * Pure, because every interesting thing about this icon is a string or a token
 * chosen from two arms, and none of it needs a DOM to be wrong.
 *
 * ===================================================================
 * TWO GLYPHS, BECAUSE TWO ROWS DO NOT TRAVEL
 * ===================================================================
 * Rows 2 and 13 are fixed on Overview, where the checklist already is. B206 §2
 * gave every row the up-and-right arrow and the words "Go to {Area}", which on
 * those two promises a journey that does not happen. B207 ask 8 rules a
 * separate treatment: a down arrow, and words that say "below" rather than
 * "go".
 *
 * Both targets sit below the go-live card on Overview, so "below" is always
 * true. If either card is ever moved above it, this is the function that has
 * to change, and `jump.sameTab` is the flag to branch on.
 *
 * ===================================================================
 * THE MET ARM IS `state === "done"`, NOT `state !== "todo"`
 * ===================================================================
 * The canvas tests `x[1] === true` — strictly met — so an UNAVAILABLE row
 * ("—", a clause the server could not evaluate) takes the SAME loud arm as an
 * unmet one. That is deliberate: an unknown is a thing to go and look at, not
 * a thing to quieten. Writing this as `state !== "todo"` would invert exactly
 * that row and nothing else, which is the kind of mistake no screenshot shows.
 */
export type GoLiveIcon = {
  /** §2's accessible name. */
  label: string
  /** §2's tooltip. */
  tooltip: string
  /** Which arrow: the travelling one, or the one that points down the page. */
  glyph: "up-right" | "down"
  color: string
  background: string
  borderColor: string
}

/** The two paths, at the canvas's own stroke of 2.2 on a 24-box. */
export const GLYPH_PATHS: Record<GoLiveIcon["glyph"], string> = {
  "up-right": "M7 17L17 7M9 7h8v8",
  down: "M12 5v14M6 13l6 6 6-6",
}

export function goLiveIcon(
  clause: GoLiveClause,
  jump: GoLiveJump,
  state: "done" | "todo" | "unavailable"
): GoLiveIcon {
  const area = tabLabel(jump.tab)
  const here = jump.sameTab === true
  const met = state === "done"

  return {
    label: here
      ? `Jump to the ${area} card to finish: ${clause.label}`
      : `Go to ${area} to finish: ${clause.label}`,
    tooltip: here ? `Jump to ${area} below` : `Open ${area}`,
    glyph: here ? "down" : "up-right",
    color: met ? "var(--txt4)" : "var(--accent)",
    background: met ? "transparent" : "var(--accent-soft)",
    borderColor: met ? "var(--line)" : "var(--accent-brd)",
  }
}
