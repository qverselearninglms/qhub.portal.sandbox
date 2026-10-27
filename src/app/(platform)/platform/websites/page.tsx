"use client"

import { useState } from "react"
import { useSearchParams } from "next/navigation"

import { useInstitution } from "@/modules/institutions/hooks/use-institutions"
import {
  InstitutionPicker,
  type PickableSchool,
} from "@/modules/platform-shared/InstitutionPicker"
import { WebsiteBuilder } from "@/modules/platform-websites/components/WebsiteBuilder"
import {
  tenantIdFromParam,
  WEBSITE_TENANT_PARAM,
} from "@/modules/platform-websites/signpost"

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
 *
 * `?tenant=` SEEDS THE PICKER, for the drawer's signpost (B132 §3). An
 * operator who followed "Open full screen ↗" from one institution's Website
 * pane has already named the school; asking them to find it again in a
 * typeahead would be asking twice. Nothing else about the view changes — it is
 * still a builder for whichever school is picked, and the picker is still the
 * only way to change which.
 */
export default function PlatformWebsitesPage() {
  const params = useSearchParams()
  const linked = tenantIdFromParam(params.get(WEBSITE_TENANT_PARAM))

  /*
   * ONE SCHOOL BY ID, not the whole estate filtered.
   *
   * `InstitutionPicker` holds the pool for its own matching, but reading it
   * here to resolve one id would make this view wait on a list it does not
   * draw — and the pool is paged, so a school past the first page would not be
   * in it and the link would silently do nothing.
   */
  const named = useInstitution(linked ?? 0)

  /*
   * THE LINKED SCHOOL IS DERIVED, NOT SEEDED INTO STATE.
   *
   * The obvious shape is an effect that calls `setSchool` once the read lands,
   * and this repo's lint refuses it outright (`react-hooks/set-state-in-effect`)
   * — rightly, because it renders once with nothing picked and once with the
   * school, and the first of those draws the empty state at a school the
   * operator already named.
   *
   * So `picked` holds only what somebody chose HERE, and it wins. An operator
   * who follows the link and then picks a different school stays on their
   * choice, which an effect guarded on emptiness would also have managed — but
   * this way there is no second render and no state to keep in step with a URL
   * this view never rewrites.
   */
  const [picked, setPicked] = useState<PickableSchool | null>(null)

  const school: PickableSchool | null =
    picked ??
    (named.data === undefined
      ? null
      : {
          id: named.data.id,
          name: named.data.name,
          slug: named.data.slug,
          // Never null from the server: it resolves `tenants.short_name`, else
          // the capitals of the name, else the name cut to twenty. The
          // fallback is for the TYPE, not for a case that occurs.
          shortName: named.data.shortName ?? named.data.name,
        })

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
            <InstitutionPicker picked={school} onPick={setPicked} />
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
          {/* A link still resolving is not "choose a school": the operator
              already chose one, and that sentence would read as though their
              click had been dropped. */}
          {linked !== null && named.isPending
            ? "Opening this school's website…"
            : "Choose a school to edit its website."}
        </div>
      )}
    </div>
  )
}
