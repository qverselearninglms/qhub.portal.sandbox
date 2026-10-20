"use client"

import { useState } from "react"

import { ProgrammesTab } from "@/modules/platform-programmes/components/ProgrammesTab"
import {
  InstitutionPicker,
  type PickableSchool,
} from "@/modules/platform-shared/InstitutionPicker"

/**
 * The console's Programmes & lecturers view (MI:271-275 in the nav,
 * MI:8354 for the view's own title and subtitle).
 *
 * THE SAME SHAPE AS SETTLEMENTS, deliberately. The canvas draws this pane as
 * an iframe over `Programmes.dc.html` parameterised by the school the picker
 * above it chose; a console route is not an embed, so what the iframe stands
 * for is the real component — and the component is the one the institution
 * drawer mounts too.
 *
 * ===================================================================
 * WHICH CANVAS OWNS THIS HEADER, AND WHY IT IS 22px AND NOT 24px
 * ===================================================================
 * `Programmes.dc.html:30` draws a 24px title "Programmes" above a breadcrumb
 * reading "Institutions › {school}". That is the EMBEDDED screen's own
 * chrome — what the iframe shows inside the drawer. The console VIEW's header
 * is drawn by the console canvas, and MI gives every view the same 22px pair
 * that the shipped Settlements view already uses.
 *
 * So the title and subtitle here are MI:8354's, verbatim, at the console's own
 * size. Taking the embedded screen's 24px and its breadcrumb would make this
 * the only console view with a different title size and the only one with a
 * breadcrumb — a screen that does not match the console it sits in.
 *
 * "OPEN FULL SCREEN ↗" IS DELIBERATELY ABSENT. B94 §12 rules it onto drawer
 * tabs only and off the console sidebar views — "they are already full
 * screen" — and B106 re-confirms that closed.
 *
 * ===================================================================
 * NO TAB ROW YET
 * ===================================================================
 * The canvas draws two tabs, "Programmes" and "Lecturers & teaching load"
 * (`:175`). The second is a different family — the lecturer directory, the
 * teaching-load figures and the add-and-invite flow — and none of it is built.
 * A two-tab row with one tab that does nothing is worse than no row, so the
 * row arrives with the tab it needs. Nothing here has to change for it: the
 * body below is already the Programmes tab as its own component.
 */
export default function PlatformProgrammesPage() {
  const [school, setSchool] = useState<PickableSchool | null>(null)

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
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
            style={{ fontSize: 22, fontWeight: 600, letterSpacing: "-0.02em" }}
          >
            Programmes &amp; lecturers
          </div>
          <div style={{ fontSize: 13, color: "var(--txt3)", marginTop: 2 }}>
            Qverse staff create each school&apos;s programmes, their courses by
            level, and assign a coordinator and lecturers to every course.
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
              and its width, per B106 §C1. */}
          <div style={{ width: 260, maxWidth: "100%" }}>
            <InstitutionPicker picked={school} onPick={setSchool} />
          </div>
        </div>
      </div>

      <ProgrammesTab tenantId={school?.id} />
    </div>
  )
}
