"use client"

import { useState } from "react"
import { useSearchParams } from "next/navigation"

import { usePlatformPermissions } from "@/lib/auth/platform-permissions"
import { useInstitution } from "@/modules/institutions/hooks/use-institutions"
import {
  RegistrationFormHostProvider,
  consoleHost,
} from "@/modules/registration-form/host"
import { CONSOLE_TAB_KEYS } from "@/modules/registration-form/components/registration-form-shell"
import { RegistrationFormScreen } from "@/modules/registration-form/components/RegistrationFormScreen"
import {
  CHOOSE_AN_INSTITUTION,
  REGFORM_PANE_TITLE,
  REGFORM_TENANT_PARAM,
  tenantIdFromParam,
} from "@/modules/platform-regform/signpost"
import {
  InstitutionPicker,
  type PickableSchool,
} from "@/modules/platform-shared/InstitutionPicker"

/**
 * THE CONSOLE'S REGISTRATION-FORM BUILDER — B141 §1, and the full-screen route
 * the institution drawer's pane signposts to.
 *
 * ===================================================================
 * THE SAME SCREEN THE SCHOOL'S REGISTRY USES
 * ===================================================================
 * §1.2: "One screen on two hosts. Parameterise the data layer by host and
 * mount the same components." So this page mounts `RegistrationFormScreen` —
 * the registry's own — and the only things it supplies are the three facts
 * that differ: which host, which tabs, and whether this operator may write.
 *
 * WHY A FULL SCREEN rather than a drawer pane: B143 §1's corrected reason is
 * size — the builder needs the full width. It is seven panes deep (six here),
 * with its own inspector and preview.
 *
 * ===================================================================
 * THE HEADER IS THE CANVAS'S OWN, A CRUMB AND A TITLE
 * ===================================================================
 * This screen is in NO view map — it is reached per school from the drawer,
 * not from the console's sidebar — so there is no sidebar subtitle written for
 * it and none is invented. `PlatformFeeCollectionPage` made the same choice
 * for the same reason, and the crumb is plain text because the console has no
 * back affordance anywhere: the sidebar is the way back.
 *
 * "Open full screen ↗" IS DELIBERATELY ABSENT. B94 §12 puts that link on
 * drawer tabs only, so here it would be a link from a page to itself.
 */
export default function PlatformRegistrationFormPage() {
  const params = useSearchParams()
  const linked = tenantIdFromParam(params.get(REGFORM_TENANT_PARAM))

  const { can } = usePlatformPermissions()

  /*
   * ONE SCHOOL BY ID, not the whole estate filtered — the picker holds its own
   * pool for matching, and that pool is paged, so a school past the first page
   * would not be in it and the drawer's link would silently do nothing.
   */
  const named = useInstitution(linked ?? 0)

  /*
   * THE LINKED SCHOOL IS DERIVED, NOT SEEDED INTO STATE. An effect calling
   * `setPicked` once the read landed renders twice — once with nothing picked
   * — and this repo's lint refuses it outright
   * (`react-hooks/set-state-in-effect`). So `picked` holds only what somebody
   * chose HERE, and it wins.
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
          {school !== null && (
            <div style={{ fontSize: 12, color: "var(--txt3)" }}>
              Institutions › {school.name}
            </div>
          )}

          <div
            style={{
              fontSize: 22,
              fontWeight: 600,
              letterSpacing: "-0.02em",
              marginTop: 4,
            }}
          >
            {REGFORM_PANE_TITLE}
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

      {school !== null ? (
        /*
         * THE PROVIDER IS WHAT MAKES THE MOUNT THE CONSOLE'S. Every hook
         * inside reads the host from it: the requests go to
         * `/platform/tenants/{id}/registration-forms/...` and every cache key
         * carries `tenant:{id}`, so one school's draft can never answer for
         * another. Keyed on the school's id so switching schools remounts the
         * tree rather than reusing a subscription bound to the old one.
         *
         * `mayWrite` IS THE GRANT, NOT THE RESPONSE FIELD. The read answers a
         * `mayWrite` of its own and it is `true` for every tenant — a gate
         * whose predicate cannot flip reads as protection and is not one.
         * `regforms.manage` is what all fifteen write routes are gated on, and
         * SUPPORT holds `regforms.read` without it.
         */
        <RegistrationFormHostProvider
          key={school.id}
          host={consoleHost(school.id)}
        >
          <RegistrationFormScreen
            mayWrite={can("regforms.manage")}
            visibleTabs={CONSOLE_TAB_KEYS}
            /*
             * B139 §6e — the console uploads a school's admission list until
             * it goes live, and not after. Taken off the institution read this
             * page already makes rather than a second request for the whole
             * go-live checklist.
             *
             * `?? null` while the read is in flight, which resolves to NOT
             * live: the cards show, and the server refuses a late write with
             * its own 409. Defaulting the other way would withhold the upload
             * every time the read was slow, which is the bug this closes.
             */
            schoolIsLive={(named.data?.liveAt ?? null) !== null}
          />
        </RegistrationFormHostProvider>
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
            ? "Opening this school's registration form…"
            : CHOOSE_AN_INSTITUTION}
        </div>
      )}
    </div>
  )
}
