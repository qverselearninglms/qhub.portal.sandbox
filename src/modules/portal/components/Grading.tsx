"use client"

import { useState } from "react"

import { useDelayed } from "@/modules/portal/useDelayed"
import {
  GRADE_SCALE,
  initialsOf,
  type GradebookRow,
  type GradeStatus,
  type GradeTone,
} from "@/modules/portal/seed"

/**
 * Grading, lifted from the bundle 35 canvas and its bundle 36 follow-on.
 *
 * Seven columns. Attendance, discussions and quizzes came out when Design
 * ruled on them: the schema keeps one combined CA figure, so the three-way
 * split was a division nobody recorded.
 *
 * Two sentences carry the screen. Marks are continuous assessment plus exam,
 * bounded by the programme's scheme — the weights are caps, not multipliers,
 * so CA and exam show their denominators and the total is their plain sum.
 * And the release is the registry's, once a semester. The lecturer's own half
 * — entering a mark and submitting it — has no control on this screen yet, so
 * the footer says so rather than claiming it.
 *
 * The manual-grading queue this card used to carry was withdrawn in bundle 35
 * — there is no assessment subsystem behind it, and Design chose no
 * placeholder over a card about work nobody is doing.
 */

const GRID = "minmax(0,1.6fr) 90px 100px 100px 80px 70px 120px"

/** Tones by the band's position in its own scale, never by its letter. */
const GRADE_TONE: Record<GradeTone, { color: string; background: string }> = {
  top: { color: "var(--accent)", background: "var(--accent-soft)" },
  fail: { color: "var(--neg)", background: "var(--neg-bg)" },
  plain: { color: "var(--txt2)", background: "var(--panel)" },
  none: { color: "var(--txt4)", background: "var(--panel)" },
}

const STATUS_TONE: Record<GradeStatus, { color: string; background: string }> =
  {
    PUBLISHED: { color: "var(--accent)", background: "var(--accent-soft)" },
    APPROVED: { color: "var(--accent)", background: "var(--good-bg)" },
    RETURNED: { color: "var(--neg)", background: "var(--neg-bg)" },
    SUBMITTED: { color: "var(--warn)", background: "var(--warn-bg)" },
    DRAFT: { color: "var(--txt4)", background: "var(--panel)" },
  }

export function Grading({
  gradebook,
  courses,
  caps,
  loading = false,
}: {
  gradebook: GradebookRow[]
  /** The courses actually present, so a chip never matches nothing. */
  courses: string[]
  /** The scheme's own caps, empty when the page mixes schemes. */
  caps: { k: string; v: string }[]
  loading?: boolean
}) {
  const slowLoad = useDelayed(loading)

  const [course, setCourse] = useState("All")

  const shown = gradebook.filter((g) => course === "All" || g.course === course)

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Q28: the strip wraps rather than sharing a row with the chips. It
          was drawn for three chips, and chips now come from the rows present —
          a lecturer on eight offerings gets nine and used to overrun. */}
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            background: "var(--panel)",
            borderRadius: 10,
            padding: 3,
            gap: 2,
          }}
        >
          {["All", ...courses].map((c) => {
            const on = course === c

            return (
              <button
                key={c}
                type="button"
                onClick={() => setCourse(c)}
                style={{
                  fontSize: 12,
                  fontWeight: on ? 600 : 400,
                  color: on ? "var(--txt)" : "var(--txt3)",
                  background: on ? "var(--card)" : "transparent",
                  boxShadow: on ? "var(--shadow-sm)" : "none",
                  padding: "6px 12px",
                  borderRadius: 8,
                  cursor: "pointer",
                  border: "none",
                  fontFamily: "inherit",
                }}
              >
                {c}
              </button>
            )
          })}
        </div>
      </div>

      <div
        style={{
          background: "var(--card)",
          borderRadius: 20,
          boxShadow: "var(--shadow-card)",
          padding: "20px 22px",
        }}
      >
        {/* Q28: the caps and band rule live in the card header now. The caps
            are this institution's own numbers rather than a constant, because
            a cap is what each component is entered out of. */}
        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            gap: 16,
            flexWrap: "wrap",
          }}
        >
          <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 2 }}>
            Gradebook
          </div>
          <div
            style={{
              marginLeft: "auto",
              display: "flex",
              gap: 16,
              alignItems: "baseline",
              flexWrap: "wrap",
            }}
          >
            {caps.map((w) => (
              <div key={w.k} style={{ fontSize: 12, color: "var(--txt3)" }}>
                {w.k}{" "}
                <span style={{ fontWeight: 600, color: "var(--txt)" }}>
                  {w.v}
                </span>
              </div>
            ))}
            <div
              className="portal-mono"
              style={{ fontSize: 10.5, color: "var(--txt4)" }}
            >
              {GRADE_SCALE}
            </div>
          </div>
        </div>
        <div style={{ fontSize: 12, color: "var(--txt3)", marginBottom: 14 }}>
          Continuous assessment plus exam, bounded by the programme&apos;s
          grading scheme — the letter derives from the total
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: GRID,
            columnGap: 12,
            padding: "8px 4px",
            borderBottom: "1px solid var(--line-strong)",
            fontSize: 10.5,
            letterSpacing: ".09em",
            color: "var(--txt4)",
            fontWeight: 600,
          }}
        >
          <div>STUDENT</div>
          <div>COURSE</div>
          <div>CA</div>
          <div>EXAM</div>
          <div>TOTAL</div>
          <div>GRADE</div>
          <div>STATUS</div>
        </div>

        {/* Bundle 33's rule: blank while the request is in flight, and a
            single centred "Loading…" once it passes the threshold. */}
        {slowLoad && (
          <div
            style={{
              padding: "26px 4px",
              fontSize: 13,
              color: "var(--txt4)",
              textAlign: "center",
            }}
          >
            Loading…
          </div>
        )}

        {shown.map((g, i) => (
          <div
            key={`${g.matric}-${i}`}
            style={{
              display: "grid",
              gridTemplateColumns: GRID,
              columnGap: 12,
              alignItems: "center",
              padding: "11px 4px",
              fontSize: 13,
              borderBottom: "1px solid var(--line)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 9,
                minWidth: 0,
              }}
            >
              <div
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 999,
                  background: "var(--accent-soft)",
                  color: "var(--accent)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 10,
                  fontWeight: 600,
                  flex: "0 0 26px",
                }}
              >
                {initialsOf(g.name)}
              </div>
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontWeight: 500,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {g.name}
                </div>
                <div
                  className="portal-mono"
                  style={{ fontSize: 10, color: "var(--txt4)" }}
                >
                  {g.matric}
                </div>
              </div>
            </div>

            <div className="portal-mono" style={{ fontSize: 11.5 }}>
              {g.course}
            </div>
            <div
              className="portal-mono"
              style={{ fontSize: 12, color: "var(--txt3)" }}
            >
              {g.ca}
            </div>
            <div
              className="portal-mono"
              style={{ fontSize: 12, color: "var(--txt3)" }}
            >
              {g.exam}
            </div>
            <div
              className="portal-mono"
              style={{ fontSize: 12.5, fontWeight: 600 }}
            >
              {g.total}
            </div>
            <div>
              <span
                className="portal-mono"
                style={{
                  fontSize: 10.5,
                  fontWeight: 500,
                  padding: "3px 10px",
                  borderRadius: 999,
                  ...GRADE_TONE[g.tone],
                }}
              >
                {g.grade}
              </span>
            </div>
            <div>
              {/* The reason travels with the pill: a returned mark that does
                  not say why is the same dead end as no pill at all. */}
              <span
                className="portal-mono"
                title={g.remarks ?? undefined}
                style={{
                  fontSize: 9,
                  letterSpacing: ".07em",
                  padding: "3px 8px",
                  borderRadius: 999,
                  ...STATUS_TONE[g.status],
                }}
              >
                {g.status}
              </span>
            </div>
          </div>
        ))}

        {/* Design's interim wording for Q44: the canvas footer says "You enter
            and submit marks", and no cell on this screen enters one yet. Until
            the editable CA/EXAM cells and the per-course submit action ship,
            this sentence must not describe a capability the surface lacks. */}
        <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 12 }}>
          Marks enter through the registry; the head of department approves; the
          registry releases the semester&apos;s results — every step is logged,
          none is automatic.
        </div>
      </div>
    </div>
  )
}
