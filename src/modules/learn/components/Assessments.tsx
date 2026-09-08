"use client"

/**
 * Every quiz and exam on the course, lifted from the bundle 25 canvas.
 *
 * Attempts are stated per row — "1 of 2 attempts used · best kept" — because
 * how many tries remain, and which one counts, is the question somebody asks
 * before starting, not after. Q104: when nothing counts attempts, the line is
 * absent rather than zeroed. "0 of 0 attempts used" is a claim; a missing line
 * is the truth.
 *
 * The EXAM pill came off in Q104 because it was drawn for a kind nothing
 * produced — Moodle has an assignment module and a quiz module and no exam
 * module — so the tone described rows that could not arrive. Q104 also stated
 * the mechanism for its return: drive `kind` off the row. A source exists now
 * (papers authored in QHub carry QUIZ or EXAM), so the pill is back, in the
 * tone it was originally drawn in.
 */

import {
  TableEmpty,
  TableError,
  TableSkeleton,
} from "@/modules/learn/components/TableStates"

export type Assessment = {
  kind: "QUIZ" | "EXAM" | "ASSIGNMENT"
  title: string
  meta: string
  /**
   * "1 of 2 attempts used · best kept". Absent when nothing counts attempts —
   * the column disappears with it rather than rendering a zero.
   */
  attempts?: string
  /** "13/20 · 65%", "submitted", or an em dash when nothing is marked yet. */
  mark: string
  /**
   * What KIND of thing the mark is, which is what its tone says.
   *
   * Q128 made this three-way. "—" and "13/20 · 65%" were the only two states
   * a boolean could tell apart, and a submitted-but-unmarked paper is neither
   * of them: it is not unmeasured, because the student sat it, and it is not
   * measured, because nobody has marked it. The canvas draws it in the accent
   * — the tone of something in progress — between the two.
   */
  markTone: "none" | "submitted" | "marked"
  /** Present only when the attempt can be started or resumed. */
  cta?: string
  badge?: { text: string; tone: "accent" | "warn" }
  /**
   * Which paper this row is, and which attempt it can go back into.
   *
   * Neither is rendered — they exist so the CTA acts on the row it is ON. The
   * page used to find the paper by matching its TITLE, which starts the wrong
   * one of two papers sharing a name. Moodle rows carry neither, exactly as
   * they already carry no `cta`.
   */
  paperId?: number
  resumeAttemptId?: number
}

/** The mark's own colour, per what kind of thing it is. */
const MARK: Record<Assessment["markTone"], string> = {
  none: "var(--txt4)",
  submitted: "var(--accent)",
  marked: "var(--txt)",
}

/** Pill tone and ground per kind: [colour, background]. */
const PILL: Record<Assessment["kind"], [string, string]> = {
  QUIZ: ["var(--accent)", "var(--accent-soft)"],
  EXAM: ["var(--neg)", "var(--neg-bg)"],
  ASSIGNMENT: ["var(--series2)", "var(--warn-bg)"],
}

export function Assessments({
  rows,
  onStart,
  loading = false,
  failed = false,
  onRetry,
}: {
  rows: Assessment[]
  onStart: (row: Assessment) => void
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
        padding: "20px 22px",
      }}
    >
      {loading && <TableSkeleton columns="repeat(4, 1fr)" />}
      {!loading && failed && <TableError onRetry={onRetry ?? (() => {})} />}
      {!loading && !failed && rows.length === 0 && (
        <TableEmpty>
          Nothing is due — assignments and quizzes appear here when your
          lecturers set them.
        </TableEmpty>
      )}

      {!loading &&
        !failed &&
        rows.map((a, i) => (
          <div
            key={i}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 13,
              padding: "13px 0",
              borderBottom: "1px solid var(--line)",
            }}
          >
            {/* Three tones, three different things to do about it. An exam
                is drawn in the negative tone — not because it is bad, but
                because it is the one you cannot retake. Q109 gives an
                assignment its own; a quiz keeps the accent. */}
            <span
              className="learn-mono"
              style={{
                fontSize: 9.5,
                letterSpacing: ".07em",
                padding: "4px 9px",
                borderRadius: 999,
                flex: "0 0 auto",
                color: PILL[a.kind][0],
                background: PILL[a.kind][1],
              }}
            >
              {a.kind}
            </span>

            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 13.5, fontWeight: 500 }}>{a.title}</div>
              <div
                style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 2 }}
              >
                {a.meta}
              </div>
            </div>

            {a.attempts !== undefined && (
              <div
                className="learn-mono"
                style={{
                  fontSize: 10.5,
                  color: "var(--txt3)",
                  flex: "0 0 auto",
                }}
              >
                {a.attempts}
              </div>
            )}

            <div
              className="learn-mono"
              style={{
                fontSize: 12,
                fontWeight: 500,
                color: MARK[a.markTone],
              }}
            >
              {a.mark}
            </div>

            {a.cta !== undefined && (
              <button
                type="button"
                onClick={() => onStart(a)}
                style={{
                  background: "var(--accent)",
                  color: "#fff",
                  border: "none",
                  fontSize: 12,
                  fontWeight: 500,
                  fontFamily: "inherit",
                  padding: "8px 15px",
                  borderRadius: 9,
                  cursor: "pointer",
                }}
              >
                {a.cta}
              </button>
            )}

            {a.badge !== undefined && (
              <span
                className="learn-mono"
                style={{
                  fontSize: 9.5,
                  letterSpacing: ".07em",
                  padding: "4px 10px",
                  borderRadius: 999,
                  color:
                    a.badge.tone === "warn" ? "var(--warn)" : "var(--accent)",
                  background:
                    a.badge.tone === "warn"
                      ? "var(--warn-bg)"
                      : "var(--accent-soft)",
                }}
              >
                {a.badge.text}
              </span>
            )}
          </div>
        ))}
    </div>
  )
}
