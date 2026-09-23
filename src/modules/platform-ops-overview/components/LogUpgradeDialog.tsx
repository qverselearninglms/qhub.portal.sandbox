"use client"

import { useState } from "react"

import { instantFromDatetimeLocalWat } from "@/lib/datetime"
import { useLogUpgrade } from "@/modules/platform-ops-overview/hooks/use-ops-overview"

/** The components an upgrade can touch, as drawn (luCompChips, MI:5921). */
const COMPONENTS = [
  "Core",
  "Media",
  "Analytics",
  "Exports",
  "Identity",
  "Integrations",
]

/**
 * How far a rollout reaches, as drawn (luRollSeg, MI:5925).
 *
 * The keys are the values the API validates (PlatformUpgrade::SCOPES). They
 * used to read SELECTED and CANARY here, which is what "Cohort" and "Single
 * tenant" were called before the console named them; the central migration
 * 2026_09_20_000005 renamed the stored rows to match, so sending the old two
 * now gets a 422.
 */
export const ROLLOUT: Array<{ key: string; label: string }> = [
  { key: "FLEET_WIDE", label: "Fleet-wide" },
  { key: "COHORT", label: "Cohort" },
  { key: "SINGLE_TENANT", label: "Single tenant" },
]

const WHEN: Array<{ key: string; label: string }> = [
  { key: "ROLLING_OUT", label: "Rolling out" },
  { key: "SCHEDULED", label: "Scheduled" },
]

/**
 * What POST /platform/upgrades is asked for. Exported so the payload can be
 * read in a test without a DOM.
 */
export function upgradePayload(form: {
  title: string
  component: string
  version: string
  scope: string
  status: string
  scheduledFor: string
}) {
  return {
    title: form.title.trim(),
    component: form.component,
    version: form.version.trim() === "" ? null : form.version.trim(),
    rolloutScope: form.scope,
    status: form.status,
    // Read on the WAT clock the upgrades table shows it back on, never the
    // browser's or the server's zone (bundle 63 ruling 8).
    scheduledFor:
      form.status === "SCHEDULED"
        ? instantFromDatetimeLocalWat(form.scheduledFor)
        : null,
  }
}

/**
 * Log an upgrade, lifted from the draft.
 *
 * Recorded here and posted to affected tenants' consoles when it starts
 * rolling out — which is why the rollout scope is asked for rather than
 * assumed: "fleet-wide" reaches every institution at once.
 */
export function LogUpgradeDialog({ onClose }: { onClose: () => void }) {
  const log = useLogUpgrade()

  const [title, setTitle] = useState("")
  const [version, setVersion] = useState("")
  const [component, setComponent] = useState<string | null>(null)
  const [scope, setScope] = useState("FLEET_WIDE")
  const [status, setStatus] = useState("ROLLING_OUT")
  const [scheduledFor, setScheduledFor] = useState("")

  const ready = title.trim() !== "" && component !== null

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
        aria-label="Log upgrade"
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
          Log upgrade
        </div>
        <div style={{ fontSize: 12.5, color: "var(--txt3)", marginTop: 4 }}>
          Tracked here and posted to affected tenants&apos; consoles when it
          starts rolling out.
        </div>

        <Label>UPGRADE</Label>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Grade export batching improvements"
            maxLength={200}
            style={{ ...field, flex: 1, minWidth: 0 }}
          />
          <input
            value={version}
            onChange={(e) => setVersion(e.target.value)}
            placeholder="v1.0.0"
            maxLength={40}
            className="qhub-mono"
            style={{ ...field, width: 90 }}
          />
        </div>

        <Label>COMPONENT</Label>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {COMPONENTS.map((c) => (
            <Chip
              key={c}
              on={component === c}
              onClick={() => setComponent(c)}
              label={c}
            />
          ))}
        </div>

        <div style={{ display: "flex", gap: 24, marginTop: 18 }}>
          <div>
            <div style={miniLabel}>ROLLOUT</div>
            <Segmented options={ROLLOUT} value={scope} onChange={setScope} />
          </div>

          <div>
            <div style={miniLabel}>WHEN</div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Segmented options={WHEN} value={status} onChange={setStatus} />
              {status === "SCHEDULED" && (
                <input
                  type="datetime-local"
                  value={scheduledFor}
                  onChange={(e) => setScheduledFor(e.target.value)}
                  style={{ ...field, width: 190 }}
                />
              )}
            </div>
          </div>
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
            Scheduled upgrades can be announced from the Announcements module.
          </div>

          <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
            <button type="button" onClick={onClose} style={ghost}>
              Cancel
            </button>
            <button
              type="button"
              disabled={!ready || log.isPending}
              onClick={() =>
                log.mutate(
                  upgradePayload({
                    title,
                    component: component as string,
                    version,
                    scope,
                    status,
                    scheduledFor,
                  }),
                  { onSuccess: () => onClose() }
                )
              }
              style={{
                border: "1px solid var(--accent)",
                background: "var(--accent)",
                color: "#fff",
                fontSize: 12.5,
                fontWeight: 500,
                padding: "8px 16px",
                borderRadius: 10,
                cursor: ready && !log.isPending ? "pointer" : "not-allowed",
                opacity: ready && !log.isPending ? 1 : 0.55,
                fontFamily: "inherit",
                whiteSpace: "nowrap",
              }}
            >
              {log.isPending ? "Logging…" : "Log upgrade"}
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
  // platform-tokens.css, and an inline outline beats it outright. One object, 3
  // fields, one deletion.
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

const miniLabel: React.CSSProperties = {
  fontSize: 11,
  letterSpacing: ".07em",
  color: "var(--txt4)",
  marginBottom: 8,
}

function Label({ children }: { children: React.ReactNode }) {
  return <div style={{ ...miniLabel, marginTop: 20 }}>{children}</div>
}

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
        // The drawn COMPONENT pill (MI:4219-4222), the same shape the
        // incident dialog's AFFECTED row draws.
        borderRadius: 999,
        cursor: "pointer",
        fontFamily: "inherit",
        color: on ? "var(--accent)" : "var(--txt2)",
        background: on ? "var(--accent-soft)" : "transparent",
        border: `1px solid ${on ? "var(--accent)" : "var(--line-strong)"}`,
      }}
    >
      {label}
    </button>
  )
}

function Segmented({
  options,
  value,
  onChange,
}: {
  options: Array<{ key: string; label: string }>
  value: string
  onChange: (key: string) => void
}) {
  return (
    <div
      style={{
        display: "flex",
        background: "var(--panel)",
        borderRadius: 11,
        padding: 3,
        width: "fit-content",
      }}
    >
      {options.map((o) => {
        const on = value === o.key

        return (
          <button
            key={o.key}
            type="button"
            onClick={() => onChange(o.key)}
            style={{
              fontSize: 12.5,
              fontWeight: on ? 600 : 500,
              color: on ? "var(--txt)" : "var(--txt3)",
              background: on ? "var(--card)" : "transparent",
              boxShadow: on ? "var(--shadow-card)" : "none",
              padding: "7px 14px",
              borderRadius: 9,
              border: "none",
              cursor: "pointer",
              fontFamily: "inherit",
              whiteSpace: "nowrap",
            }}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
