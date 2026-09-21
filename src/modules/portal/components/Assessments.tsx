"use client"

import type { Assessment } from "@/modules/portal/seed"

/**
 * Quizzes and exams, lifted from the bundle 25 canvas.
 *
 * The subtitle sets the expectation the rest of the marking flow depends on:
 * choice questions auto-mark, short answers and essays land in the grading
 * queue. A lecturer who knows that before building a paper builds a different
 * paper.
 *
 * A DRAFT row is muted (IP:2548-2549): it is the one row on this list that
 * students cannot see, and reading in the warn tone it used to wear made the
 * unsent paper the loudest thing on the screen.
 */

const GRID = "70px minmax(0,1.8fr) 90px 160px 170px 130px 70px 110px"

/** Each status's [text, background], as the canvas tones them (IP:2548-2549). */
export const STATUS: Record<Assessment["status"], [string, string]> = {
  SCHEDULED: ["var(--accent)", "var(--accent-soft)"],
  GRADED: ["var(--txt3)", "var(--panel)"],
  GRADING: ["var(--warn)", "var(--warn-bg)"],
  // Muted, per the canvas's "everything that is not OPEN or SCHEDULED"
  // treatment (IP:2548-2549).
  DRAFT: ["var(--txt4)", "var(--panel)"],
}

export function Assessments({
  assessments,
  onOcr,
  onNew,
  onPublish,
}: {
  assessments: Assessment[]
  onOcr: () => void
  onNew: () => void
  /**
   * Publishes a draft from the list (D-24: "publish is its own act", and the
   * builder is not the only place to perform it — a paper saved as a draft has
   * left the builder behind).
   *
   * Optional because the control is only true where there is somebody to do
   * it: a caller with no publisher draws no action rather than a button that
   * goes nowhere.
   *
   * DO NOT WIRE THIS BEFORE THE SERVER REFUSES A WINDOWLESS PAPER.
   * A draft saved with no availability chip, with "Open now", or with
   * half-picked dates carries `{ label: "Draft", dates: null }`, so it is
   * stored with opens_at and closes_at both null. Assessment::isOpen() reads
   * that pair as open with no end, and nothing closes a published paper
   * afterwards — publishing such a draft straight from this row yields an EXAM
   * that is sittable for ever, which is the Q127 failure the builder's window
   * gate exists to prevent. The builder itself cannot reach it (`windowReady`
   * requires a real opening and closing before Save assessment lights up) and
   * this row carries no dates to gate on: `Assessment` holds `window` as a
   * display label, and `windowLabel` never renders the closing instant at all.
   *
   * The refusal therefore belongs server-side, where every publish path passes
   * through it — AssessmentAuthoringService::publishBlockers(), after the
   * `$unpointed` check and before the closes-before-opens check:
   *
   *     if ($assessment->closes_at === null) {
   *         $blockers[] = 'This assessment has no closing date — pick the day it closes before publishing.';
   *     }
   *
   * That file is W3-ASMT-2's territory, not this slice's, so it is a handoff
   * (see this slice's openIssues). The blocker costs the builder nothing:
   * every paper published from it already carries a closing instant. Whoever
   * wires this prop in src/app/(portal)/portal/page.tsx must land that blocker
   * first and surface its 422 in the refusal box, or send a windowless draft
   * back into the builder's date control instead of publishing it.
   */
  onPublish?: (assessment: Assessment) => void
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
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginBottom: 14,
        }}
      >
        <div>
          <div style={{ fontSize: 15, fontWeight: 600 }}>
            Quizzes &amp; exams
          </div>
          <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
            Choice questions auto-mark · short answers and essays land in your
            grading queue
          </div>
        </div>

        <div style={{ marginLeft: "auto", display: "flex", gap: 10 }}>
          <button
            type="button"
            onClick={onOcr}
            style={{
              border: "1px solid var(--line-strong)",
              color: "var(--txt2)",
              fontSize: 12.5,
              fontWeight: 500,
              padding: "9px 16px",
              borderRadius: 10,
              cursor: "pointer",
              background: "transparent",
              fontFamily: "inherit",
              whiteSpace: "nowrap",
            }}
          >
            Upload typed questions (OCR)
          </button>
          <button
            type="button"
            onClick={onNew}
            style={{
              background: "var(--accent)",
              color: "#fff",
              fontSize: 12.5,
              fontWeight: 500,
              padding: "9px 16px",
              borderRadius: 10,
              cursor: "pointer",
              border: "none",
              fontFamily: "inherit",
              whiteSpace: "nowrap",
            }}
          >
            New quiz or exam
          </button>
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: GRID,
          columnGap: 14,
          padding: "8px 4px",
          borderBottom: "1px solid var(--line-strong)",
          fontSize: 10.5,
          letterSpacing: ".09em",
          color: "var(--txt4)",
          fontWeight: 600,
        }}
      >
        <div>KIND</div>
        <div>TITLE</div>
        <div>COURSE</div>
        <div>QUESTIONS</div>
        <div>WINDOW</div>
        <div>SUBMITTED</div>
        <div>AVG</div>
        <div>STATUS</div>
      </div>

      {/* Q127. The fixture rows are gone, so a lecturer who has written
          nothing sees this rather than a bare header — and it says where to
          go rather than only that there is nothing here. */}
      {assessments.length === 0 && (
        <div
          style={{
            padding: "26px 4px",
            textAlign: "center",
            fontSize: 13,
            color: "var(--txt4)",
          }}
        >
          No papers yet — write one in the builder and it appears here,
          publishable when you&apos;re ready.
        </div>
      )}

      {assessments.map((a) => {
        const [sTone, sBg] = STATUS[a.status]
        const exam = a.kind === "EXAM"

        return (
          <div
            key={a.id}
            style={{
              display: "grid",
              gridTemplateColumns: GRID,
              columnGap: 14,
              alignItems: "center",
              padding: "12px 4px",
              fontSize: 13,
              borderBottom: "1px solid var(--line)",
            }}
          >
            <div>
              {/* An exam reads in the negative tone — it is the one you
                  cannot quietly re-run. */}
              <span
                className="portal-mono"
                style={{
                  fontSize: 9.5,
                  letterSpacing: ".07em",
                  padding: "3px 8px",
                  borderRadius: 999,
                  color: exam ? "var(--neg)" : "var(--accent)",
                  background: exam ? "var(--neg-bg)" : "var(--accent-soft)",
                }}
              >
                {a.kind}
              </span>
            </div>
            <div
              style={{
                fontWeight: 500,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {a.title}
            </div>
            <div className="portal-mono" style={{ fontSize: 11.5 }}>
              {a.course}
            </div>
            <div style={{ fontSize: 12.5, color: "var(--txt3)" }}>
              {a.q} questions · {a.pts} pts
            </div>
            <div style={{ fontSize: 12.5, color: "var(--txt3)" }}>
              {a.window}
              {a.timer !== undefined && a.timer !== "" ? ` · ⏱ ${a.timer}` : ""}
            </div>
            {/* A draft has no submissions and cannot have any until it is
                published, so its SUBMITTED cell carries the act that would
                change that — the same substitution the console's people table
                makes where a row's state rules its value out (IP:630-642), in
                that table's own row-action treatment (IP:635). */}
            {a.status === "DRAFT" && onPublish !== undefined ? (
              <div>
                <button
                  type="button"
                  onClick={() => onPublish(a)}
                  style={{
                    fontSize: 11,
                    fontWeight: 500,
                    color: "var(--accent)",
                    border: "1px solid var(--accent-brd)",
                    borderRadius: 7,
                    padding: "4px 10px",
                    cursor: "pointer",
                    background: "transparent",
                    fontFamily: "inherit",
                  }}
                >
                  Publish
                </button>
              </div>
            ) : (
              <div style={{ fontSize: 12.5, color: "var(--txt3)" }}>
                {a.sub}
              </div>
            )}
            <div style={{ fontSize: 12.5, fontWeight: 500 }}>{a.avg}</div>
            <div>
              <span
                className="portal-mono"
                style={{
                  fontSize: 9.5,
                  letterSpacing: ".07em",
                  padding: "3px 9px",
                  borderRadius: 999,
                  color: sTone,
                  background: sBg,
                }}
              >
                {a.status}
              </span>
            </div>
          </div>
        )
      })}
    </div>
  )
}
