"use client"

import { useState } from "react"

import {
  answerText,
  attemptFullyMarked,
  canSave,
  clampScore,
  markedLabel,
  rowMeta,
  title,
  unmarkedCount,
} from "@/modules/portal/data/marking"
import type { WireMarkingRow } from "@/services/markingApi"

/**
 * The marking queue, lifted from the bundle 28 canvas (Q125).
 *
 * It was withdrawn in bundle 34 "until a submission exists" — and a card that
 * had nothing to hold would have been a promise the product could not keep.
 * Submissions exist now, so it is back, in bundle 34's own chrome: the
 * --series2 left bar, above the roster.
 *
 * One row per written ANSWER, because one reading is what each needs. Releasing
 * the paper is per ATTEMPT, because that is the unit a student is shown — so
 * the release control waits on every written answer of the attempt, not just
 * the row it sits on.
 *
 * Marked rows stay. A marker wants to see what they just did, and a row that
 * vanishes on save makes the list jump under the cursor. They leave when the
 * paper is released, which is the act that finishes them.
 */

export function MarkingQueue({
  rows,
  onSave,
  onRelease,
  saving,
  loading = false,
  failed = false,
  onRetry,
}: {
  rows: WireMarkingRow[]
  onSave: (row: WireMarkingRow, score: number) => void
  onRelease: (row: WireMarkingRow) => void
  /** `${attemptId}:${questionId}` of the row whose mark is in flight. */
  saving: string | null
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
        borderLeft: "3px solid var(--series2)",
      }}
    >
      <div style={{ fontSize: 15, fontWeight: 600 }}>
        {title(unmarkedCount(rows))}
      </div>
      <div style={{ fontSize: 12, color: "var(--txt3)", margin: "2px 0 6px" }}>
        Written answers waiting on you · a paper releases to its student only
        when every written answer is marked
      </div>

      {loading && (
        <div
          style={{ padding: "16px 0 8px", fontSize: 13, color: "var(--txt4)" }}
        >
          Loading…
        </div>
      )}

      {!loading && failed && (
        <div
          style={{ padding: "16px 0 8px", fontSize: 13, color: "var(--txt4)" }}
        >
          The queue could not be loaded.{" "}
          <button
            type="button"
            onClick={onRetry}
            style={{
              background: "none",
              border: "none",
              padding: 0,
              font: "inherit",
              color: "var(--accent)",
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </div>
      )}

      {!loading && !failed && rows.length === 0 && (
        <div
          style={{ padding: "16px 0 8px", fontSize: 13, color: "var(--txt4)" }}
        >
          Nothing is waiting — written answers appear here the moment a paper
          with them is submitted.
        </div>
      )}

      {!loading &&
        !failed &&
        rows.map((row) => (
          <Row
            key={`${row.attemptId}:${row.questionId}`}
            row={row}
            releasable={attemptFullyMarked(rows, row.attemptId)}
            saving={saving === `${row.attemptId}:${row.questionId}`}
            onSave={onSave}
            onRelease={onRelease}
          />
        ))}
    </div>
  )
}

function Row({
  row,
  releasable,
  saving,
  onSave,
  onRelease,
}: {
  row: WireMarkingRow
  releasable: boolean
  saving: boolean
  onSave: (row: WireMarkingRow, score: number) => void
  onRelease: (row: WireMarkingRow) => void
}) {
  // Seeded from the mark already given, so re-opening the queue shows what was
  // entered rather than an empty box beside a MARKED pill.
  const [score, setScore] = useState(
    row.score === null ? "" : String(row.score)
  )

  const valid = canSave(score, row.points)

  return (
    <div
      style={{
        padding: "12px 0 14px",
        borderBottom: "1px solid var(--line)",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          fontSize: 12.5,
        }}
      >
        <span style={{ fontWeight: 600 }}>{row.student.name}</span>
        <span
          className="portal-mono"
          style={{ fontSize: 10.5, color: "var(--txt4)" }}
        >
          {row.student.matric}
        </span>
        <span
          className="portal-mono"
          style={{ fontSize: 11, color: "var(--txt3)" }}
        >
          {rowMeta(row)}
        </span>
        <span
          className="portal-mono"
          style={{
            marginLeft: "auto",
            fontSize: 10.5,
            color: "var(--txt4)",
          }}
        >
          out of {row.points}
        </span>
      </div>

      <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 8 }}>
        {row.prompt}
      </div>

      <div
        style={{
          background: "var(--panel)",
          borderRadius: 11,
          padding: "11px 14px",
          fontSize: 13,
          lineHeight: 1.6,
          color: "var(--txt)",
          marginTop: 8,
          // A student's essay is theirs, newlines included. Collapsing it into
          // one paragraph is a different piece of writing from the one they
          // submitted, and it is being read to be marked.
          whiteSpace: "pre-wrap",
        }}
      >
        {answerText(row)}
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginTop: 10,
        }}
      >
        <input
          value={score}
          onChange={(e) => setScore(clampScore(e.target.value, row.points))}
          placeholder={`0–${row.points}`}
          inputMode="numeric"
          aria-label={`Score out of ${row.points} for ${row.student.name}`}
          className="portal-mono"
          style={{
            width: 74,
            background: "var(--panel)",
            border: "1px solid var(--line-strong)",
            borderRadius: 9,
            padding: "8px 11px",
            fontSize: 12.5,
            color: "var(--txt)",
            outline: "none",
            textAlign: "center",
          }}
        />

        <button
          type="button"
          disabled={!valid || saving}
          onClick={() => onSave(row, Number(score))}
          style={{
            background: valid ? "var(--accent)" : "var(--line-strong)",
            color: valid ? "#fff" : "var(--txt4)",
            border: "none",
            fontFamily: "inherit",
            fontSize: 12,
            fontWeight: 500,
            padding: "8px 15px",
            borderRadius: 9,
            cursor: valid && !saving ? "pointer" : "default",
            whiteSpace: "nowrap",
          }}
        >
          {saving ? "Saving…" : "Save mark"}
        </button>

        {/* Releasing is the attempt's act, not this row's: a paper with three
            essays is three rows, and it goes out once. Toned off until every
            written answer on it is marked — the server refuses a premature
            release anyway, and a refusal should not be the first a lecturer
            hears of it. No tooltip explaining the tone: the card's own
            sub-line states the rule, and inventing a second sentence for it
            here would be copy nobody drew.

            Bundle 50 renamed this from "Return to student". It was never a
            return: nothing reopens a submitted attempt, and the word promised
            a revise-and-resubmit that does not exist anywhere in the stack. */}
        <button
          type="button"
          disabled={!releasable}
          onClick={() => onRelease(row)}
          style={{
            border: "1px solid var(--line-strong)",
            background: "transparent",
            color: releasable ? "var(--txt2)" : "var(--txt4)",
            fontFamily: "inherit",
            fontSize: 12,
            fontWeight: 500,
            padding: "8px 14px",
            borderRadius: 9,
            cursor: releasable ? "pointer" : "default",
            whiteSpace: "nowrap",
          }}
        >
          Release to student
        </button>

        {row.score !== null && (
          <span
            className="portal-mono"
            style={{
              marginLeft: "auto",
              fontSize: 10,
              letterSpacing: ".06em",
              padding: "4px 10px",
              borderRadius: 999,
              color: "var(--accent)",
              background: "var(--accent-soft)",
            }}
          >
            {markedLabel(row.score, row.points)}
          </span>
        )}
      </div>
    </div>
  )
}
