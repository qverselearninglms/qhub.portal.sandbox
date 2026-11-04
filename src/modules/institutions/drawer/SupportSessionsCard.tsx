"use client"

import {
  SUPPORT_SESSION_COLUMNS,
  SUPPORT_SESSION_HEADS,
  supportDuration,
  supportDurationColor,
  supportWhen,
  supportWho,
  type SupportSessionRow,
} from "./support-sessions"

/**
 * Support sessions — the Audit tab's second drawn card (MI:3768-3790).
 *
 * The drawn subtitle is a promise, not a label: "always visible to the
 * tenant". The same rows are served to the institution's own portal from the
 * same endpoint, so what an operator reads here is what the school reads
 * there, and nothing on this card is ours to hide.
 */
export function SupportSessionsCard({
  sessions,
}: {
  sessions: SupportSessionRow[]
}) {
  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 18,
        boxShadow: "var(--shadow-card)",
        padding: "16px 22px",
        marginBottom: 16,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: "var(--txt)" }}>
          Support sessions
        </div>
        <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>
          QHub staff inside this institution&apos;s portal — always visible to
          the tenant
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: SUPPORT_SESSION_COLUMNS,
          columnGap: 14,
          padding: "12px 2px 8px",
          fontSize: 10,
          letterSpacing: ".09em",
          color: "var(--txt4)",
        }}
      >
        {SUPPORT_SESSION_HEADS.map((head) => (
          <div key={head}>{head}</div>
        ))}
      </div>

      {sessions.map((s) => (
        <div
          key={s.id}
          style={{
            display: "grid",
            gridTemplateColumns: SUPPORT_SESSION_COLUMNS,
            columnGap: 14,
            alignItems: "center",
            padding: "9px 2px",
            fontSize: 12.5,
            borderTop: "1px solid var(--line2)",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 7,
              fontWeight: 500,
              color: "var(--txt)",
            }}
          >
            {s.live && (
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: 999,
                  background: "var(--neg)",
                  flex: "0 0 auto",
                }}
                title="Live now"
              />
            )}
            {supportWho(s)}
          </div>
          <div
            style={{
              color: "var(--txt3)",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
            title={s.reason}
          >
            {s.reason}
          </div>
          <div style={{ color: "var(--txt4)", fontSize: 11.5 }}>
            {supportWhen(s)}
          </div>
          <div
            className="qhub-mono"
            style={{ fontSize: 11, color: supportDurationColor(s) }}
          >
            {supportDuration(s)}
          </div>
        </div>
      ))}
    </div>
  )
}
