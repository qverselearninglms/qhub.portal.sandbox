"use client"

/**
 * The week ahead, lifted from the bundle 25 canvas (Q106).
 *
 * The calendar's empty copy lives here rather than on a screen of its own —
 * this card IS where a student looks for what is coming, so it is where the
 * absence of a published calendar has to be said.
 */

import {
  TableError,
  TableSkeleton,
} from "@/modules/learn/components/TableStates"
import type { WeekRow } from "@/modules/learn/data/week"
import { KIND_ICON, KIND_TONE } from "@/modules/learn/types"

export function ThisWeek({
  rows,
  loading = false,
  failed = false,
  onRetry,
}: {
  rows: WeekRow[]
  loading?: boolean
  failed?: boolean
  onRetry?: () => void
}) {
  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 20,
        boxShadow: "var(--shadow-card)",
        padding: "18px 22px",
      }}
    >
      <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 12 }}>
        This week
      </div>

      {loading && <TableSkeleton columns="38px 34px 1fr" textColumn={2} />}
      {!loading && failed && <TableError onRetry={onRetry ?? (() => {})} />}

      {/* Q101's calendar copy. An institution with no published calendar is
          the ordinary case, not a failure — which is why this is its own
          state and not the error one. */}
      {!loading && !failed && rows.length === 0 && (
        <div
          style={{
            padding: "22px 4px",
            textAlign: "center",
            fontSize: 13,
            color: "var(--txt4)",
          }}
        >
          No academic calendar has been published for this session yet.
        </div>
      )}

      {!loading &&
        !failed &&
        rows.map((r, i) => {
          const [tileBg, tileTone] = KIND_TONE[r.kind]
          const dayColor = r.today ? "var(--neg)" : "var(--txt4)"

          return (
            <div
              key={i}
              style={{
                display: "flex",
                gap: 14,
                padding: "11px 0",
                borderBottom: "1px solid var(--line)",
                alignItems: "center",
              }}
            >
              <div style={{ width: 38, textAlign: "center", flex: "0 0 38px" }}>
                <div
                  className="learn-mono"
                  style={{ fontSize: 10, color: dayColor }}
                >
                  {r.month}
                </div>
                <div style={{ fontSize: 16, fontWeight: 600, color: dayColor }}>
                  {r.day}
                </div>
              </div>

              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  background: tileBg,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flex: "0 0 34px",
                }}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke={tileTone}
                  strokeWidth={1.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d={KIND_ICON[r.kind]} />
                </svg>
              </div>

              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 500 }}>{r.title}</div>
                <div
                  style={{
                    fontSize: 11.5,
                    color: "var(--txt4)",
                    marginTop: 2,
                  }}
                >
                  {r.meta}
                </div>
              </div>

              {r.badge !== undefined && (
                <span
                  className="learn-mono"
                  style={{
                    fontSize: 9.5,
                    letterSpacing: ".07em",
                    padding: "4px 10px",
                    borderRadius: 999,
                    color: r.badge.tone,
                    background: r.badge.background,
                    flex: "0 0 auto",
                  }}
                >
                  {r.badge.text}
                </span>
              )}
            </div>
          )
        })}
    </div>
  )
}
