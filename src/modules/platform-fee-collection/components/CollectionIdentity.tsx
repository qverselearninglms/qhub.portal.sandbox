"use client"

import { MODE_PILLS, modeLine } from "@/modules/platform-fee-collection/drawn"
import type { CollectionMode } from "@/modules/platform-fee-collection/types"

/**
 * WHO COLLECTS THIS SCHOOL'S FEES — the pill the card's header carries
 * (`Fee Collection.dc.html:29`) and the sentence under it (:31).
 *
 * ===================================================================
 * SHARED BECAUSE IT IS ONE STATEMENT MADE IN TWO PLACES
 * ===================================================================
 * The full screen draws the pill in its header and the sentence under its mode
 * chips; the institution drawer's Fee collection pane draws the same two as the
 * thing its "Open full screen ↗" link leads to. Two copies of a mode pill is
 * two answers to "whose money is this", and the one in the pane an operator
 * glances at would be the one to go stale — the argument `SiteIdentity` records
 * for the Website pane.
 *
 * The full screen keeps its own controls: the three mode chips, the bursary
 * account, the ways to pay and the access fee all WRITE, and the pane is a
 * signpost.
 */

/** `modePill` (:29) — the mono, letter-spaced chip beside the card's title. */
export function CollectionPill({ mode }: { mode: CollectionMode }) {
  const pill = MODE_PILLS[mode]

  return (
    <span
      style={{
        fontFamily: "var(--font-mono), 'Geist Mono', monospace",
        fontSize: 9.5,
        letterSpacing: ".07em",
        padding: "4px 10px",
        borderRadius: 999,
        color: pill.color,
        background: pill.background,
        whiteSpace: "nowrap",
      }}
    >
      {pill.text}
    </span>
  )
}

/**
 * The mode line and the pill, in the order the signpost's card lays them out —
 * the facts first and the state at the end, as `SiteIdentity` does.
 */
export function CollectionIdentity({
  mode,
  short,
}: {
  mode: CollectionMode
  short: string
}) {
  return (
    <>
      <div
        style={{
          flex: 1,
          minWidth: 0,
          fontSize: 13,
          color: "var(--txt2)",
          lineHeight: 1.6,
        }}
      >
        {modeLine(mode, short)}
      </div>

      <CollectionPill mode={mode} />
    </>
  )
}
