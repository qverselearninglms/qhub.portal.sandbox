"use client"

import { useMemo, useState } from "react"

import {
  useInstitutionFeatures,
  useSetFeature,
} from "@/modules/platform-controls/hooks/use-controls"
import { envelopeMessage } from "@/lib/api-error"
import type { InstitutionFeature } from "@/modules/platform-controls/types"

/**
 * The line under the title, as drawn (MI:7095, 7119).
 *
 * "{on} of {all} on" left the reader to infer what was being counted from a
 * bare preposition; the draft counts features and says so, and says in the
 * same breath that a switch here is immediate and recorded.
 */
export function featuresEnabledLine(on: number, all: number): string {
  return `${on} of ${all} features enabled · changes apply immediately and are logged`
}

/**
 * The badge on a state that differs from what the catalogue intended
 * (MI:7119) — so somebody can tell a deliberate exception from the default
 * without opening the catalogue. Null when the state is the default one.
 *
 * Drawn in mixed case: the switch's own state shouts, the default it departs
 * from does not. The shipped badge uppercased both halves, which read as two
 * states of equal weight.
 */
export function nonDefaultBadge(
  feature: Pick<InstitutionFeature, "enabled" | "defaultEnabled">
): string | null {
  if (feature.enabled === feature.defaultEnabled) return null

  return feature.enabled ? "ON · default off" : "OFF · default on"
}

/**
 * The prerequisite note at the end of a row (MI:7122).
 *
 * The catalogue declares dependencies by key, and the draft prints the names —
 * the same reason the server's refusals name labels rather than keys: nothing
 * else on this screen writes a key down, so `live_classes` would be the one
 * place an operator has to translate. Falls back to the key when the
 * catalogue carries no entry for it, which is the honest thing to show.
 */
export function dependencyNote(
  dependencies: readonly string[],
  labels: ReadonlyMap<string, string>
): string | null {
  if (dependencies.length === 0) return null

  return `needs ${dependencies.map((key) => labels.get(key) ?? key).join(", ")}`
}

/**
 * Feature flags for one institution, lifted from the draft.
 *
 * The dependency graph is enforced server-side — enabling refuses while a
 * prerequisite is off, disabling refuses while a dependent is on — and the
 * refusal comes back as a sentence naming what is missing. That message is
 * shown as-is rather than reworded, because the server knows which feature
 * blocked it and this screen does not.
 */
export function FeatureFlagsTab({ tenantId }: { tenantId: number }) {
  const [query, setQuery] = useState("")
  const [refusal, setRefusal] = useState<string | null>(null)

  const { data: features, isPending } = useInstitutionFeatures(tenantId)
  const setFeature = useSetFeature(tenantId)

  const categories = useMemo(() => {
    const matching = (features ?? []).filter(
      (f) =>
        !query.trim() ||
        f.label.toLowerCase().includes(query.toLowerCase()) ||
        f.key.toLowerCase().includes(query.toLowerCase())
    )

    const grouped = new Map<string, InstitutionFeature[]>()

    for (const f of matching) {
      grouped.set(f.category, [...(grouped.get(f.category) ?? []), f])
    }

    return [...grouped.entries()]
  }, [features, query])

  const onCount = (features ?? []).filter((f) => f.enabled).length

  // Keys are what the catalogue declares a dependency by; names are what the
  // row shows.
  const labels = new Map<string, string>(
    (features ?? []).map((f) => [f.key, f.label])
  )

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 20,
        boxShadow: "var(--shadow-card)",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "16px 22px 0",
          flexWrap: "wrap",
        }}
      >
        <div style={{ fontSize: 15, fontWeight: 600, color: "var(--txt)" }}>
          Feature flags
        </div>
        <div style={{ fontSize: 12, color: "var(--txt3)" }}>
          {featuresEnabledLine(onCount, features?.length ?? 0)}
        </div>

        <div
          style={{
            marginLeft: "auto",
            display: "flex",
            alignItems: "center",
            gap: 8,
            background: "var(--panel)",
            border: "1px solid var(--line-strong)",
            borderRadius: 10,
            padding: "7px 12px",
            width: 220,
          }}
        >
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="var(--txt4)"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a feature…"
            aria-label="Find a feature"
            style={{
              flex: 1,
              minWidth: 0,
              background: "transparent",
              // Drawn borderless inside the bordered search box, so the ruled
              // ring — "2px accent outline, 2px offset" (bundle 65 ruling #8,
              // README:1418-1419) — is the only focus state this field has, and
              // the inline `outline: "none"` that sat here beat it outright.
              // The border stays gone; the defeat does not.
              border: "none",
              fontSize: 12.5,
              color: "var(--txt)",
              fontFamily: "inherit",
            }}
          />
        </div>
      </div>

      {refusal && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            margin: "12px 22px 0",
            background: "var(--warn-bg)",
            border: "1px solid var(--warn)",
            borderRadius: 11,
            padding: "10px 14px",
            fontSize: 12.5,
            color: "var(--txt)",
          }}
        >
          {refusal}
          <button
            type="button"
            onClick={() => setRefusal(null)}
            aria-label="Dismiss"
            style={{
              marginLeft: "auto",
              color: "var(--txt3)",
              background: "none",
              border: "none",
              padding: "0 4px",
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            ✕
          </button>
        </div>
      )}

      {isPending && (
        <div style={{ padding: "22px", fontSize: 13, color: "var(--txt3)" }}>
          Loading…
        </div>
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "0 26px",
          padding: "14px 22px 20px",
        }}
      >
        {categories.map(([category, feats]) => (
          <div
            key={category}
            style={{
              padding: "10px 0",
              borderBottom: "1px solid var(--line2)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  letterSpacing: ".03em",
                  color: "var(--txt)",
                }}
              >
                {category}
              </div>
              <div style={{ fontSize: 11, color: "var(--txt4)" }}>
                {/*
                  `N / M`, SPACE-SLASH-SPACE AND NO TRAILING WORD — `onN` is
                  `… .length + " / " + c2.feats.length` (canvas:8015). The
                  spaces were squeezed out and " on" appended, so a category
                  read `3/5 on` where it was drawn `3 / 5`. This tab is
                  otherwise one of the most faithful in the drawer, which is
                  what made a two-change string worth naming.
                */}
                {feats.filter((f) => f.enabled).length} / {feats.length}
              </div>
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 7,
                marginTop: 8,
              }}
            >
              {feats.map((f) => (
                <div
                  key={f.key}
                  style={{ display: "flex", alignItems: "center", gap: 10 }}
                >
                  <button
                    type="button"
                    role="switch"
                    aria-checked={f.enabled}
                    aria-label={f.label}
                    onClick={() =>
                      setFeature.mutate(
                        { key: f.key, enabled: !f.enabled },
                        {
                          onError: (e) =>
                            setRefusal(
                              envelopeMessage(e, "That change was refused.")
                            ),
                          onSuccess: () => setRefusal(null),
                        }
                      )
                    }
                    style={{
                      position: "relative",
                      width: 34,
                      height: 18,
                      flex: "0 0 34px",
                      borderRadius: 999,
                      background: f.enabled
                        ? "var(--accent)"
                        : "var(--line-strong)",
                      border: "none",
                      padding: 0,
                      cursor: "pointer",
                      transition: "background .15s",
                    }}
                  >
                    <span
                      style={{
                        position: "absolute",
                        top: 2,
                        left: f.enabled ? 18 : 2,
                        width: 14,
                        height: 14,
                        borderRadius: 999,
                        background: "#fff",
                        transition: "left .15s",
                        boxShadow: "0 1px 3px rgba(8,12,18,.3)",
                      }}
                    />
                  </button>

                  <div style={{ fontSize: 12.5, color: "var(--txt2)" }}>
                    {f.label}
                  </div>

                  {nonDefaultBadge(f) && (
                    <span
                      style={{
                        fontSize: 9,
                        fontWeight: 600,
                        letterSpacing: ".06em",
                        color: "var(--series2)",
                        background: "var(--warn-bg)",
                        padding: "2px 7px",
                        borderRadius: 6,
                        whiteSpace: "nowrap",
                      }}
                    >
                      {nonDefaultBadge(f)}
                    </span>
                  )}

                  {dependencyNote(f.dependencies, labels) && (
                    <div
                      style={{
                        marginLeft: "auto",
                        fontSize: 10.5,
                        color: "var(--txt4)",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {dependencyNote(f.dependencies, labels)}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
