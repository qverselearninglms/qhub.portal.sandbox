"use client"

import { useState } from "react"

import {
  InstitutionPicker,
  type PickableSchool,
} from "@/modules/platform-shared/InstitutionPicker"
import { WebsiteBuilder } from "@/modules/platform-websites/components/WebsiteBuilder"

/**
 * The console's Websites view — B114, and the full-screen route the
 * institution drawer's Website pane signposts to (B132 §3).
 *
 * THE TITLE AND SUBTITLE ARE THE CANVAS'S OWN, verbatim from the view map at
 * `Marketing Intelligence.dc.html:8468`, whose third element points the view at
 * `Website Builder.dc.html` — so the console nav entry IS the builder, which is
 * what this route mounts.
 *
 * "OPEN FULL SCREEN ↗" IS DELIBERATELY ABSENT, as on Settlements. B94 §12 rules
 * that link onto drawer tabs only and off the console sidebar views — "they are
 * already full screen" — and B106 re-confirms it closed. Lifting it here would
 * be a link from a page to itself.
 *
 * THE PICKER IS §C1's TYPEAHEAD and the shared control, the same choice
 * `PlatformSettlementsPage` made and for the same reason: B106 §C1 rules the
 * control to a combobox over the canvas's plain `<select>`.
 *
 * NOTHING PICKED IS A REAL STATE AND IS DRAWN AS ONE. Unlike Settlements there
 * is no estate-wide website to fall back to — a site belongs to exactly one
 * school — so the body is a sentence until a school is chosen rather than an
 * empty builder with no tenant.
 */
export default function PlatformWebsitesPage() {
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
            Websites
          </div>
          <div style={{ fontSize: 13, color: "var(--txt3)", marginTop: 2 }}>
            Each school&apos;s public website: template, colour theme, sections,
            domain and publishing. Apply now and Student login link to the
            registration form and the LMS.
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
          <div style={{ width: 260, maxWidth: "100%" }}>
            <InstitutionPicker picked={school} onPick={setSchool} />
          </div>
        </div>
      </div>

      {school ? (
        <WebsiteBuilder tenantId={school.id} />
      ) : (
        <div
          style={{
            background: "var(--card)",
            border: "1px solid var(--line)",
            borderRadius: 10,
            boxShadow: "var(--shadow-card)",
            padding: 18,
            fontSize: 13,
            color: "var(--txt3)",
          }}
        >
          Choose a school to edit its website.
        </div>
      )}
    </div>
  )
}
