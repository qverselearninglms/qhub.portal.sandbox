"use client"

/**
 * The gradebook as the student sees it, lifted from the bundle 35 canvas.
 *
 * The lecturer's mirror: four columns, not six. Attendance, discussions and
 * quizzes came out — the schema keeps one combined CA figure, so the split was
 * a division nobody recorded. CA and exam carry their scheme's denominators
 * because they are marks out of a cap, not percentages.
 *
 * The total is an em-dash until it exists, not a running average — a partial
 * average read as a final mark is how somebody concludes they have failed a
 * course they have not sat the exam for. Marks appear when the registry
 * publishes the semester, which is the only moment anything is released.
 */

export type GradeStat = {
  label: string
  value: string
  delta: string
  tone: "txt" | "warn"
}

/** Tone by the band's position in its own scale, never by its letter. */
export type GradeTone = "top" | "fail" | "plain" | "none"

export type GradeRow = {
  code: string
  title: string
  /** "22/30" — a mark out of the scheme's cap, not a percentage. */
  ca: string
  /** An em-dash until it exists. */
  exam: string
  total: string
  grade: string
  tone: GradeTone
}

const GRADE_TONE: Record<GradeTone, { color: string; background: string }> = {
  top: { color: "var(--accent)", background: "var(--accent-soft)" },
  fail: { color: "var(--neg)", background: "var(--neg-bg)" },
  plain: { color: "var(--txt2)", background: "var(--panel)" },
  none: { color: "var(--txt4)", background: "var(--panel)" },
}

import {
  TableError,
  TableSkeleton,
} from "@/modules/learn/components/TableStates"

const GRID = "90px minmax(0,1.6fr) 100px 100px 80px 70px"

export function Grades({
  stats,
  rows,
  term,
  loading = false,
  failed = false,
  onRetry,
}: {
  stats: GradeStat[]
  rows: GradeRow[]
  /** "Grades — 2026/2027 · 1st semester" */
  term: string
  /**
   * The three data states are three different claims and must not be
   * confused: still fetching, failed, and genuinely nothing. A failed request
   * rendered as the empty state tells the reader they have no grades.
   */
  loading?: boolean
  failed?: boolean
  onRetry?: () => void
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div
        style={{
          background: "var(--card)",
          borderRadius: 20,
          padding: 4,
          boxShadow: "var(--shadow-card)",
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
        }}
      >
        {stats.map((k, i) => (
          <div
            key={k.label}
            style={{
              padding: "16px 20px",
              borderRight:
                i === stats.length - 1 ? "none" : "1px solid var(--line)",
            }}
          >
            <div
              style={{
                fontSize: 12.5,
                color: "var(--txt3)",
                marginBottom: 6,
              }}
            >
              {k.label}
            </div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
              <div
                style={{
                  fontSize: 21,
                  fontWeight: 600,
                  letterSpacing: "-0.02em",
                  color: k.tone === "warn" ? "var(--warn)" : "var(--txt)",
                }}
              >
                {k.value}
              </div>
              <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>
                {k.delta}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div
        style={{
          background: "var(--card)",
          borderRadius: 20,
          boxShadow: "var(--shadow-card)",
          padding: "20px 22px",
        }}
      >
        <div style={{ fontSize: 15, fontWeight: 600 }}>{term}</div>
        {/* The weights and the rule, above the table rather than under it. */}
        <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 3 }}>
          Continuous assessment plus exam, weighted by your programme&apos;s
          grading scheme — marks appear when the registry publishes the
          semester&apos;s results
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: GRID,
            columnGap: 14,
            padding: "16px 0 10px",
            fontSize: 10.5,
            letterSpacing: ".09em",
            color: "var(--txt4)",
          }}
        >
          <div>CODE</div>
          <div>COURSE</div>
          <div>CA</div>
          <div>EXAM</div>
          <div>TOTAL</div>
          <div>GRADE</div>
        </div>

        {/* Loading and error replace the BODY only — never the header above,
            never the subtitle. */}
        {loading && <TableSkeleton columns={GRID} />}
        {!loading && failed && <TableError onRetry={onRetry ?? (() => {})} />}

        {!loading &&
          !failed &&
          rows.map((r) => {
            const complete = r.grade !== "—"

            return (
              <div
                key={r.code}
                style={{
                  display: "grid",
                  gridTemplateColumns: GRID,
                  columnGap: 14,
                  alignItems: "center",
                  padding: "12px 0",
                  borderTop: "1px solid var(--line2)",
                  fontSize: 12.5,
                }}
              >
                <div className="learn-mono" style={{ fontSize: 11.5 }}>
                  {r.code}
                </div>
                <div
                  style={{
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {r.title}
                </div>
                <div className="learn-mono" style={{ color: "var(--txt2)" }}>
                  {r.ca}
                </div>
                <div className="learn-mono" style={{ color: "var(--txt2)" }}>
                  {r.exam}
                </div>
                <div
                  className="learn-mono"
                  style={{ fontWeight: complete ? 600 : 400 }}
                >
                  {r.total}
                </div>
                <div>
                  <span
                    className="learn-mono"
                    style={{
                      fontSize: 10.5,
                      letterSpacing: ".05em",
                      padding: "4px 9px",
                      borderRadius: 999,
                      ...GRADE_TONE[r.tone],
                    }}
                  >
                    {r.grade}
                  </span>
                </div>
              </div>
            )
          })}

        {/* Who releases a mark, and what to do about one that looks wrong —
            drawn under the table (SA:970) and absent here until now, so the
            screen recorded a mark without saying whose decision it was. */}
        <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 12 }}>
          Results are released by the registry once per semester — if a mark
          looks wrong, message the lecturer from the course page; every release
          is logged.
        </div>
      </div>
    </div>
  )
}
