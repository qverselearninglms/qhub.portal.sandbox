"use client"

import type { EstateInstitution } from "@/modules/platform-observability/types"

/**
 * Which of the two drawn audiences is on (anAudSeg, MI:7368).
 *
 * The console's stored audience has a third value, CATEGORY, which no longer
 * has a control: the canvas draws "All institutions" and "Select institutions"
 * and nothing else. A category announcement written before this composer is
 * edited as the institutions it currently resolves to, which is the same reach
 * written down rather than re-derived.
 */
export type AudienceChoice = "ALL" | "SELECTED"

/** The segment, in the drawn order and the drawn words (MI:7368). */
export const AUDIENCE_SEGMENT: Array<{
  value: AudienceChoice
  label: string
}> = [
  { value: "ALL", label: "All institutions" },
  { value: "SELECTED", label: "Select institutions" },
]

/**
 * How many tenant cards the picker draws.
 *
 * Eight, because the note under them says so — "The eight largest tenants are
 * shown when targeting" (MI:7375) — and a note that promises eight over a grid
 * of forty is a lie about what is on the screen.
 */
export const TARGET_CARDS = 8

/** One drawn tenant card: a name over "{learners} learners · {country}". */
export type AudienceTenant = {
  id: number
  name: string
  /** Learners, from the estate rollup's students field. */
  learners: number
}

/**
 * How far an audience reaches.
 *
 * Both numbers are nullable and null means unmeasured, not zero: the estate
 * rollup answers a moment after the composer opens, and "0 institutions" while
 * it is in flight is a claim nobody made.
 */
export type Reach = {
  institutions: number | null
  learners: number | null
}

/** The estate's tenants as cards, largest first. */
export function estateTenants(
  institutions: EstateInstitution[]
): AudienceTenant[] {
  return [...institutions]
    .sort((a, b) => b.students - a.students || a.name.localeCompare(b.name))
    .map((i) => ({ id: i.id, name: i.name, learners: i.students }))
}

/** The eight the note promises. */
export function largestTenants(tenants: AudienceTenant[]): AudienceTenant[] {
  return tenants.slice(0, TARGET_CARDS)
}

/**
 * What the chosen audience reaches, counted the way the sentence states it.
 *
 * Institutions come from the choice itself — a targeted send reaches exactly
 * the tenants picked. Learners are summed off the estate rollup, and an id the
 * rollup does not carry makes the tally unmeasured rather than short: a total
 * quietly missing an institution reads as a smaller send than it is.
 */
export function reachOf(
  audience: AudienceChoice,
  tenantIds: number[],
  estate: AudienceTenant[],
  fleet: Reach
): Reach {
  if (audience === "ALL") return fleet

  const learners = tenantIds.reduce<number | null>((total, id) => {
    const tenant = estate.find((t) => t.id === id)

    return total === null || tenant === undefined
      ? null
      : total + tenant.learners
  }, 0)

  return { institutions: tenantIds.length, learners }
}

/**
 * "118 institutions · ~1.24M learners" — the middle of both drawn sentences,
 * the audience note and the composer's footer (MI:7375, MI:7387).
 *
 * The approximation mark is on the fleet-wide figure only, as drawn: a
 * rollup of every institution is a round number, a handful of picked ones is
 * the sum of what each reported.
 */
export function reachText(audience: AudienceChoice, reach: Reach): string {
  const learners =
    reach.learners === null
      ? "—"
      : (audience === "ALL" ? "~" : "") + compact(reach.learners)

  return `${reach.institutions ?? "—"} institutions · ${learners} learners`
}

/** The note under the segment (anAudNote, MI:7375). */
export function audienceNote(audience: AudienceChoice, reach: Reach): string {
  if (audience === "ALL") {
    return `Fleet-wide · ${reachText(audience, reach)}. The eight largest tenants are shown when targeting.`
  }

  const learners = reach.learners === null ? "—" : compact(reach.learners)

  return `${reach.institutions ?? 0} selected · ${learners} learners`
}

/**
 * A card's second line: "{learners} learners · {country}" (MI:3943).
 *
 * No region or country is recorded against a tenant anywhere in the platform —
 * not on the tenant record, not in the rollup — so it is left unmeasured here
 * for the same reason the estate list's REGION column is, rather than filled
 * with a guess.
 */
export function tenantSub(tenant: AudienceTenant): string {
  return `${tenant.learners.toLocaleString()} learners · —`
}

/** 1.24M rather than 1,240,000 — the console's own compact figure. */
export function compact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`
  if (n >= 10_000) return `${(n / 1000).toFixed(1)}k`

  return n.toLocaleString()
}

/**
 * Who an announcement goes to, with the answer shown before it is sent.
 *
 * The live tally is the point of this component. "All institutions" is one
 * click away from reaching the whole estate, and an operator should see how
 * many schools and how many learners that is while choosing, not discover the
 * blast radius afterwards.
 */
export function AudiencePicker({
  audience,
  tenantIds,
  tenants,
  reach,
  onChange,
  disabled,
}: {
  audience: AudienceChoice
  tenantIds: number[]
  /** The cards to draw — the eight largest tenants. */
  tenants: AudienceTenant[]
  /** What the current choice reaches, for the note. */
  reach: Reach
  onChange: (next: { audience: AudienceChoice; tenantIds: number[] }) => void
  disabled?: boolean
}) {
  return (
    <div>
      <div
        style={{
          display: "flex",
          background: "var(--panel)",
          borderRadius: 11,
          padding: 3,
          width: "fit-content",
        }}
      >
        {AUDIENCE_SEGMENT.map((option) => {
          const on = audience === option.value

          return (
            <button
              key={option.value}
              type="button"
              disabled={disabled}
              onClick={() =>
                onChange({
                  audience: option.value,
                  tenantIds: option.value === "SELECTED" ? tenantIds : [],
                })
              }
              style={{
                fontSize: 12.5,
                fontWeight: on ? 600 : 400,
                color: on ? "var(--txt)" : "var(--txt3)",
                background: on ? "var(--card)" : "transparent",
                boxShadow: on ? "var(--shadow-sm)" : "none",
                padding: "7px 14px",
                borderRadius: 9,
                border: "none",
                cursor: disabled === true ? "default" : "pointer",
                fontFamily: "inherit",
              }}
            >
              {option.label}
            </button>
          )
        })}
      </div>

      {audience === "SELECTED" && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 8,
            marginTop: 10,
          }}
        >
          {tenants.map((tenant) => {
            const on = tenantIds.includes(tenant.id)

            return (
              <button
                key={tenant.id}
                type="button"
                disabled={disabled}
                aria-pressed={on}
                onClick={() =>
                  onChange({
                    audience,
                    tenantIds: on
                      ? tenantIds.filter((id) => id !== tenant.id)
                      : [...tenantIds, tenant.id],
                  })
                }
                style={{
                  border: `1px solid ${on ? "var(--accent)" : "var(--line-strong)"}`,
                  background: on ? "var(--accent-soft)" : "transparent",
                  borderRadius: 11,
                  padding: "10px 13px",
                  cursor: disabled === true ? "default" : "pointer",
                  textAlign: "left",
                  fontFamily: "inherit",
                }}
              >
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 500,
                    color: on ? "var(--accent)" : "var(--txt)",
                  }}
                >
                  {tenant.name}
                </div>
                <div
                  style={{
                    fontSize: 11.5,
                    color: "var(--txt4)",
                    marginTop: 2,
                  }}
                >
                  {tenantSub(tenant)}
                </div>
              </button>
            )
          })}
        </div>
      )}

      <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 8 }}>
        {audienceNote(audience, reach)}
      </div>
    </div>
  )
}
