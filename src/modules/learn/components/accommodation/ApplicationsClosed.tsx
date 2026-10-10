"use client"

import { APPLICATIONS_NOT_OPEN } from "@/modules/learn/data/accommodationClosed"
import { AccCard } from "@/modules/learn/components/accommodation/controls"

/**
 * "Applications aren't open" — the single card at `Student App.dc.html`:1270.
 *
 * Pure and control-free: the canvas draws no button on this card, so there is
 * nothing here for a student to do and no handler to take.
 *
 * NO CLASSES TO PORT — the canvas's three elements here are styled with inline
 * `style` attributes and name no class, and the two custom properties they read
 * (`--card`, `--shadow-card`, `--txt2`) are in `learn-tokens.css`.
 */
export function ApplicationsClosed({
  text,
}: {
  /**
   * `acClosedText` (accommodation.js:673), or null when the sentence cannot be
   * composed from what is served — a null cycle, a cycle with no session name,
   * or a missing open/close date. The heading above it is a literal and is
   * drawn either way, because "Applications aren't open" is true in every phase
   * this card appears in.
   */
  text: string | null
}) {
  return (
    <AccCard>
      <div style={{ fontSize: 15, fontWeight: 600 }}>
        {APPLICATIONS_NOT_OPEN}
      </div>

      {text === null ? null : (
        <div
          style={{
            fontSize: 13,
            color: "var(--txt2)",
            marginTop: 6,
            lineHeight: 1.6,
          }}
        >
          {text}
        </div>
      )}
    </AccCard>
  )
}
