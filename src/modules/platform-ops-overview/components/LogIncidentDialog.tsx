"use client"

import { useState } from "react"

import { useInstitutions } from "@/modules/institutions/hooks/use-institutions"
import { useOpenIncident } from "@/modules/platform-ops-overview/hooks/use-ops-overview"

/**
 * The severities the draft offers, as the segmented control drawn beside the
 * title input (MI:4182-4188) and in the canvas tones (SEVC, MI:5361).
 *
 * The key is what the API validates (PlatformIncident::SEVERITIES); the label
 * is what the canvas prints. The one-line glosses this list used to carry
 * ("Students cannot work", "Badly degraded", "Noticeable, not blocking") are
 * in no canvas and are gone with the block of cards that held them.
 */
const SEVERITIES: Array<{
  key: string
  label: string
  tone: string
  bg: string
}> = [
  { key: "SEV1", label: "SEV-1", tone: "var(--neg)", bg: "var(--neg-bg)" },
  { key: "SEV2", label: "SEV-2", tone: "var(--warn)", bg: "var(--warn-bg)" },
  { key: "SEV3", label: "SEV-3", tone: "var(--txt3)", bg: "var(--panel)" },
]

/**
 * What POST /platform/incidents is asked for. Exported so the payload can be
 * read in a test without a DOM.
 *
 * No detail field: the free-text "what is known so far" box this dialog used
 * to carry is in no canvas, and the incident's running account is written as
 * updates once it is open.
 */
export function incidentPayload(form: {
  title: string
  severity: string
  platformWide: boolean
  tenantIds: number[]
}) {
  return {
    title: form.title.trim(),
    severity: form.severity,
    isPlatformWide: form.platformWide,
    // Platform-wide is a different kind of incident, not "every institution
    // listed" — the chips go, rather than being expanded into a list.
    tenantIds: form.platformWide ? [] : form.tenantIds,
  }
}

/**
 * Open a platform incident, lifted from the draft (MI:4175-4205).
 *
 * Opening one is not a private note: affected institutions see a banner in
 * their own console while it is open, which is what the footer says and why
 * Platform-wide is a chip that has to be picked rather than the default —
 * telling every university that something is broken when it affects two of
 * them costs trust that is hard to earn back.
 */
export function LogIncidentDialog({ onClose }: { onClose: () => void }) {
  const { data: institutionPage } = useInstitutions()
  const institutions = institutionPage?.data ?? []
  const open = useOpenIncident()

  const [title, setTitle] = useState("")
  const [severity, setSeverity] = useState("SEV2")
  const [platformWide, setPlatformWide] = useState(false)
  const [tenantIds, setTenantIds] = useState<number[]>([])

  const ready = title.trim() !== "" && (platformWide || tenantIds.length > 0)

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 300,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        onClick={onClose}
        style={{
          position: "absolute",
          inset: 0,
          background: "rgba(8,12,18,.45)",
        }}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Log platform incident"
        style={{
          position: "relative",
          width: 560,
          maxWidth: "calc(94vw / var(--zoom))",
          maxHeight: "calc(88vh / var(--zoom))",
          overflow: "auto",
          background: "var(--surface-solid)",
          border: "1px solid var(--line-strong)",
          borderRadius: 18,
          boxShadow: "0 30px 80px rgba(8,12,18,.35)",
          padding: 24,
          color: "var(--txt)",
        }}
      >
        <div
          style={{ fontSize: 17, fontWeight: 600, letterSpacing: "-0.015em" }}
        >
          Log platform incident
        </div>
        <div style={{ fontSize: 12.5, color: "var(--txt3)", marginTop: 4 }}>
          Opens as Investigating, owned by you. Monitoring alarms open SEV-1s
          automatically.
        </div>

        <Label>WHAT IS HAPPENING</Label>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Video delivery failing in the Lagos PoP"
            maxLength={200}
            style={{ ...field, flex: 1, minWidth: 0 }}
          />
          <div style={{ display: "flex", gap: 6 }}>
            {SEVERITIES.map((s) => {
              const on = severity === s.key

              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setSeverity(s.key)}
                  className="qhub-mono"
                  style={{
                    fontSize: 10.5,
                    letterSpacing: ".05em",
                    padding: "9px 11px",
                    borderRadius: 9,
                    cursor: "pointer",
                    color: on ? s.tone : "var(--txt3)",
                    background: on ? s.bg : "transparent",
                    border: `1px solid ${on ? s.tone : "var(--line-strong)"}`,
                  }}
                >
                  {s.label}
                </button>
              )
            })}
          </div>
        </div>

        <Label>AFFECTED</Label>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {/* Platform-wide leads the row, as drawn, and is exclusive of the
              institution chips: the payload drops them when it is on, so a
              chip that stayed lit would be lit for nothing. */}
          <Chip
            on={platformWide}
            onClick={() => {
              setPlatformWide((p) => !p)
              setTenantIds([])
            }}
            label="Platform-wide"
          />
          {institutions.map((i) => (
            <Chip
              key={i.id}
              on={tenantIds.includes(i.id)}
              onClick={() => {
                setPlatformWide(false)
                setTenantIds((prev) =>
                  prev.includes(i.id)
                    ? prev.filter((p) => p !== i.id)
                    : [...prev, i.id]
                )
              }}
              label={i.name}
            />
          ))}
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginTop: 22,
            paddingTop: 16,
            borderTop: "1px solid var(--line)",
            flexWrap: "wrap",
          }}
        >
          <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>
            Affected tenants see a status banner in their console while the
            incident is open.
          </div>

          <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
            <button type="button" onClick={onClose} style={ghost}>
              Cancel
            </button>
            <button
              type="button"
              disabled={!ready || open.isPending}
              onClick={() =>
                open.mutate(
                  incidentPayload({ title, severity, platformWide, tenantIds }),
                  { onSuccess: () => onClose() }
                )
              }
              style={{
                border: `1px solid ${ready ? "var(--accent)" : "var(--line-strong)"}`,
                background: ready ? "var(--accent)" : "var(--line-strong)",
                color: ready ? "#fff" : "var(--txt4)",
                fontSize: 12.5,
                fontWeight: 500,
                padding: "8px 16px",
                borderRadius: 10,
                cursor: ready && !open.isPending ? "pointer" : "not-allowed",
                fontFamily: "inherit",
                whiteSpace: "nowrap",
              }}
            >
              {open.isPending ? "Opening…" : "Open incident"}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

const field: React.CSSProperties = {
  background: "var(--card)",
  border: "1px solid var(--line-strong)",
  borderRadius: 10,
  padding: "10px 13px",
  fontSize: 13,
  color: "var(--txt)",
  // No inline `outline`: the ruled ring — "2px accent outline, 2px offset"
  // (bundle 65 ruling #8, README:1418-1419) — is a stylesheet rule in
  // platform-tokens.css, and an inline outline beats it outright.
  fontFamily: "inherit",
  boxSizing: "border-box",
}

const ghost: React.CSSProperties = {
  border: "1px solid var(--line-strong)",
  background: "transparent",
  color: "var(--txt2)",
  fontSize: 12.5,
  fontWeight: 500,
  padding: "8px 14px",
  borderRadius: 10,
  cursor: "pointer",
  fontFamily: "inherit",
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        fontSize: 11,
        letterSpacing: ".07em",
        color: "var(--txt4)",
        marginTop: 20,
        marginBottom: 8,
      }}
    >
      {children}
    </div>
  )
}

/** The drawn AFFECTED pill (MI:4192-4195). */
function Chip({
  on,
  onClick,
  label,
}: {
  on: boolean
  onClick: () => void
  label: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        fontSize: 12,
        fontWeight: 500,
        padding: "7px 12px",
        borderRadius: 999,
        cursor: "pointer",
        fontFamily: "inherit",
        whiteSpace: "nowrap",
        color: on ? "var(--accent)" : "var(--txt2)",
        background: on ? "var(--accent-soft)" : "transparent",
        border: `1px solid ${on ? "var(--accent)" : "var(--line-strong)"}`,
      }}
    >
      {label}
    </button>
  )
}
