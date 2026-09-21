"use client"

/**
 * The three most recent released marks, lifted from the bundle 25 canvas
 * (Q106's three-column row, second card).
 *
 * "Released by the registry each semester" is the whole of what this card
 * shows: a mark a lecturer has entered and a head of department approved is
 * not on it, because the student has not been told about it yet. The card is a
 * short view of the Grades tab, not a second source for it.
 */

import type { GradeTone } from "@/modules/learn/components/Grades"
import {
  TableError,
  TableSkeleton,
} from "@/modules/learn/components/TableStates"

export type LatestMark = {
  code: string
  /** The course, not an assessment — see the note in the mapper. */
  what: string
  /** "65", or an em dash where the total is not recorded. */
  mark: string
  tone: GradeTone
}

const TONE: Record<GradeTone, string> = {
  top: "var(--accent)",
  fail: "var(--neg)",
  plain: "var(--txt)",
  none: "var(--txt4)",
}

/**
 * The skeleton's grid, mirroring the row above it: the code column's own
 * 62px basis, the course taking the rest, and the mark's short mono figure.
 */
const SKELETON = "62px 1fr 34px"

export function LatestMarks({
  marks,
  onAllGrades,
  loading = false,
  failed = false,
  onRetry,
}: {
  marks: LatestMark[]
  onAllGrades: () => void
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
      <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 2 }}>
        Latest marks
      </div>
      <div style={{ fontSize: 11.5, color: "var(--txt4)", marginBottom: 10 }}>
        Released by the registry each semester · logged
      </div>

      {/* Q100: loading and error replace the BODY only — never the heading,
          never the sub-line, never the link below. A card that is still
          fetching, or one whose fetch failed, must not say the registry has
          released nothing: that is a claim about the student's marks. */}
      {loading && <TableSkeleton columns={SKELETON} />}
      {!loading && failed && <TableError onRetry={onRetry ?? (() => {})} />}

      {/* No empty state is drawn for this card. A student with nothing
          released yet gets the heading, its sub-line and the link — which is
          honest emptiness, and better than copy nobody wrote. Reported. */}
      {!loading &&
        !failed &&
        marks.map((m, i) => (
          <div
            key={i}
            style={{
              display: "flex",
              alignItems: "baseline",
              gap: 9,
              padding: "8px 0",
              borderBottom: "1px solid var(--line)",
              fontSize: 12.5,
            }}
          >
            <div
              className="learn-mono"
              style={{ fontSize: 11, color: "var(--txt3)", flex: "0 0 62px" }}
            >
              {m.code}
            </div>
            <div
              style={{
                color: "var(--txt2)",
                minWidth: 0,
                flex: 1,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {m.what}
            </div>
            <div
              className="learn-mono"
              style={{ fontSize: 12, fontWeight: 600, color: TONE[m.tone] }}
            >
              {m.mark}
            </div>
          </div>
        ))}

      <button
        type="button"
        onClick={onAllGrades}
        style={{
          fontSize: 12,
          color: "var(--accent)",
          marginTop: 10,
          cursor: "pointer",
          background: "transparent",
          border: "none",
          padding: 0,
          fontFamily: "inherit",
        }}
      >
        All grades →
      </button>
    </div>
  )
}
