"use client"

import { useState } from "react"
import { useSearchParams } from "next/navigation"

import { useInstitution } from "@/modules/institutions/hooks/use-institutions"
import { CouldNotMatchCard } from "@/modules/platform-fee-collection/components/CouldNotMatchCard"
import { FeeCollectionPanel } from "@/modules/platform-fee-collection/components/FeeCollectionPanel"
import { PaymentApiCard } from "@/modules/platform-fee-collection/components/PaymentApiCard"
import {
  tenantIdFromParam,
  COLLECTION_PANE_TITLE,
  COLLECTION_TENANT_PARAM,
} from "@/modules/platform-fee-collection/signpost"
import {
  InstitutionPicker,
  type PickableSchool,
} from "@/modules/platform-shared/InstitutionPicker"

/**
 * The console's Fee collection view — `Fee Collection.dc.html`'s console half,
 * and the full-screen route the institution drawer's Fee collection pane
 * signposts to (B132 §3).
 *
 * ===================================================================
 * THE CONSOLE BRANCH, WHICH IS THE ONLY BRANCH THIS ROUTE IS
 * ===================================================================
 * The canvas serves one file to two audiences and tells them apart by
 * `?as=portal`: the bursary's own screen takes the crumb "Bursary" and the
 * paid-list upload, and the console's takes "Institutions › {school}" and
 * does not. The drawer opens it as `as=console` (MI:7578), so this route is
 * that branch — there is no school-side page here, and the school's own
 * portal is where its bursary uploads a list.
 *
 * ===================================================================
 * THE HEADER IS THE CANVAS'S OWN, WHICH IS A CRUMB AND A TITLE
 * ===================================================================
 * Websites draws a title and a subtitle because MI's view map (:8468) writes
 * one for it. This screen is in NO view map — it is reached per school from the
 * drawer, not from the console's sidebar — so the only header drawn for it is
 * the one on the screen itself (:26): the crumb, then "Fee collection". That is
 * what this lifts, rather than writing a sidebar subtitle nobody drew.
 *
 * "OPEN FULL SCREEN ↗" IS DELIBERATELY ABSENT, as on Websites and Settlements.
 * B94 §12 puts that link on drawer tabs only — "they are already full screen" —
 * so lifting it here would be a link from a page to itself.
 *
 * THE PICKER IS §C1's TYPEAHEAD and the shared control, the same choice
 * `PlatformWebsitesPage` and `PlatformSettlementsPage` made: B106 §C1 rules the
 * control to a combobox over the canvas's plain `<select>`.
 */
export default function PlatformFeeCollectionPage() {
  const params = useSearchParams()
  const linked = tenantIdFromParam(params.get(COLLECTION_TENANT_PARAM))

  /*
   * ONE SCHOOL BY ID, not the whole estate filtered — the picker holds its own
   * pool for matching, and that pool is paged, so a school past the first page
   * would not be in it and the drawer's link would silently do nothing.
   */
  const named = useInstitution(linked ?? 0)

  /*
   * THE LINKED SCHOOL IS DERIVED, NOT SEEDED INTO STATE. An effect that called
   * `setPicked` once the read landed renders twice — once with nothing picked —
   * and this repo's lint refuses it outright (`react-hooks/set-state-in-effect`).
   * So `picked` holds only what somebody chose HERE, and it wins.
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
          {/* :26, and :142 for its words — drawn only once there is a school
              to name, because the crumb IS the school's name. */}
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
            {COLLECTION_PANE_TITLE}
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
          THE SCREEN'S CARDS, in the canvas's own order and at its own gap
          (`:25`, 14px). Each card decides for itself whether it is drawn:
          the mode card always, the payment-API card in API mode (`:174`),
          and the couldn't-match card only when something was refused
          (`:203`).

          THREE READS OR ONE? One. All three call `useFeeCollection(tenantId)`
          and react-query serves them from the same cache entry, so the cards
          stay independent — each knows its own drawn condition — without the
          page threading a payload down to them.

          The paid-list card (`:60-69`) is deliberately not here: the user's
          ruling of 2026-10-26 puts the upload, the template download and the
          couldn't-match actions in the SCHOOL'S portal behind
          `payments.manage`, which is also why this file's own docblock says
          there is no school-side page on this route.
        */
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <FeeCollectionPanel tenantId={school.id} short={school.shortName} />
          <PaymentApiCard tenantId={school.id} short={school.shortName} />
          <CouldNotMatchCard tenantId={school.id} />
        </div>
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
            ? "Opening this school's fee collection…"
            : "Choose a school to see how its fees are collected."}
        </div>
      )}
    </div>
  )
}
