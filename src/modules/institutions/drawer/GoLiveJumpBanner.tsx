"use client"

/**
 * B206 §3 — WHERE THE OPERATOR CAME FROM, AND HOW TO GET BACK.
 *
 * A cross-tab jump drops someone on a tab they did not choose, looking for a
 * card they were not reading. This says which row sent them and offers the
 * way back, so the jump is a move rather than a teleport.
 *
 * ===================================================================
 * OUTSIDE THE SCROLL CONTAINER, ABOVE IT (B207 ask 6)
 * ===================================================================
 * "Outside and above the scroll container, as the first child of a column
 * wrapper." Not sticky inside the body, and not drawn per tab.
 *
 * Inside the body it would scroll away exactly when it is wanted — the
 * operator is being sent somewhere unfamiliar, and the thing that explains
 * why would leave the screen on the first flick. Sticky inside the body would
 * keep it, at the cost of overlapping whatever it is pinned over. Above the
 * body it simply stays, and the body shortens by its height.
 *
 * ONLY FOR A CROSS-TAB JUMP. A row fixed on Overview never raises this: the
 * operator did not leave, the card is in view, and it has a ring on it.
 */

export type GoLiveJumpOrigin = {
  /**
   * WHICH SCHOOL the jump was made from.
   *
   * Carried because the drawer is not remounted when the open school changes,
   * so without it a banner raised for one school would hang over another's
   * tab, naming a row that is not theirs. One of ask 6's four clears.
   */
  schoolId: number
  /** The row that sent them, in the server's own words. */
  row: string
  /** The tab they were sent to, by its menu label. */
  area: string
}

export function GoLiveJumpBanner({
  origin,
  onBack,
}: {
  origin: GoLiveJumpOrigin
  onBack: () => void
}) {
  return (
    <div
      role="status"
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        background: "var(--accent-soft)",
        border: "1px solid var(--accent-brd)",
        borderRadius: 12,
        padding: "10px 14px",
        // Aligned with the body's own 26px side padding below it, so the
        // banner and the cards it sits over share one left edge.
        margin: "16px 26px 0",
      }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontSize: 10,
            letterSpacing: ".09em",
            color: "var(--accent)",
            fontWeight: 600,
          }}
        >
          GO-LIVE CHECKLIST
        </div>

        {/*
         * The drawn sentence, not a paraphrase of it. Its second half is the
         * load-bearing half: an operator who has just been sent to another tab
         * reasonably wonders whether they also have to come back and tick
         * something. They do not — the checklist reads its state from the
         * server — and this is the only place that says so.
         *
         * THE TWO QUOTE GLYPHS DIFFER ON PURPOSE: the row is wrapped in curly
         * quotes and "it&apos;s" takes a straight apostrophe, which is how the
         * sentence is drawn and what the module already does elsewhere.
         */}
        <div
          style={{
            fontSize: 12.5,
            color: "var(--txt2)",
            marginTop: 2,
            lineHeight: 1.45,
          }}
        >
          Finish “{origin.row}” here in {origin.area}. The row ticks itself once
          it&apos;s met.
        </div>
      </div>

      <button
        type="button"
        onClick={onBack}
        style={{
          flex: "none",
          fontSize: 12.5,
          fontWeight: 500,
          color: "var(--accent)",
          background: "var(--card)",
          border: "1px solid var(--accent-brd)",
          borderRadius: 9,
          padding: "7px 12px",
          cursor: "pointer",
          whiteSpace: "nowrap",
        }}
      >
        ← Back to checklist
      </button>
    </div>
  )
}
