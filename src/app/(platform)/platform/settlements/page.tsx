"use client"

import { useState } from "react"

import { SettlementsTab } from "@/modules/institutions/drawer/SettlementsTab"
import {
  InstitutionPicker,
  type PickableSchool,
} from "@/modules/platform-shared/InstitutionPicker"

/**
 * The console's Settlements & revenue view (MI:277-280 in the nav,
 * MI:2041-2052 for the pane).
 *
 * THE CANVAS DRAWS THIS PANE AS AN IFRAME over `Settlements.dc.html`
 * (MI:2052), parameterised by the school the picker above it chose. A
 * console route is not an embed, so what the iframe stands for is the real
 * component — and the component is the one the institution drawer already
 * mounts.
 *
 * ===================================================================
 * THE HEADER — S7.4, and the two halves of it that are rulings
 * ===================================================================
 * The title and subtitle are the canvas's own, verbatim from the view map
 * at MI:8352. Three of the four entries in that map have no route and no
 * grant yet, so only this one is lifted.
 *
 * "OPEN FULL SCREEN ↗" IS DELIBERATELY ABSENT. The canvas draws it
 * (MI:2046) because the pane is an iframe and the link escapes the embed.
 * B94 §12 rules it onto drawer tabs only and off the console sidebar
 * views — "they are already full screen" — and B106 re-confirms that
 * closed. Lifting it here would be a link from a page to itself.
 *
 * THE PICKER IS §C1's TYPEAHEAD, NOT THIS CANVAS'S `<select>`. MI:2045
 * draws a plain select labelled "Institution"; B106 §C1 rules the control
 * to a typeahead combobox and points at the one drawn in Settlements. The
 * ruling is the authority, so the shared control is what sits here.
 *
 * ===================================================================
 * NOTHING PICKED IS THE REAL INITIAL STATE
 * ===================================================================
 * `SettlementsTab` without a tenant renders the estate revenue read, which
 * is estate-wide by construction — so an operator arriving here sees the
 * whole estate and narrows to a school by choosing one. The canvas picker
 * always holds a school because its demo always has one; here the absence
 * is a state that happens, and it is drawn as the control's own
 * placeholder rather than as a second treatment nobody specified.
 */
export default function PlatformSettlementsPage() {
  const [school, setSchool] = useState<PickableSchool | null>(null)

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* MI:2041-2043 */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              fontSize: 22,
              fontWeight: 600,
              letterSpacing: "-0.02em",
            }}
          >
            Settlements &amp; revenue
          </div>
          <div style={{ fontSize: 13, color: "var(--txt3)", marginTop: 2 }}>
            Monthly remittance statements per school, Qverse revenue across all
            schools, and each school&apos;s waivers, discount codes and late
            fees.
          </div>
        </div>

        <div
          style={{
            marginLeft: "auto",
            display: "flex",
            alignItems: "center",
            gap: 8,
            flexWrap: "wrap",
          }}
        >
          <span style={{ fontSize: 12.5, color: "var(--txt3)" }}>
            Institution
          </span>
          {/* The drawn select is 260px wide; the typeahead takes its place
              and its width. */}
          <div style={{ width: 260, maxWidth: "100%" }}>
            <InstitutionPicker picked={school} onPick={setSchool} />
          </div>
        </div>
      </div>

      <SettlementsTab
        tenantId={school?.id}
        shortName={school?.shortName}
        schoolName={school?.name}
      />
    </div>
  )
}
