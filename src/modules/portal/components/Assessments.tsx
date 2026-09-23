"use client"

import { ConfirmBeat } from "@/modules/portal/components/ConfirmBeat"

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

/**
 * The ruled label, on the row's control and on the button that repeats it.
 *
 * "DRAFT publish control: \"Publish\" on the assessments-list DRAFT row,
 * one-beat confirm" (bundle 67 ruling 42, README:1558-1559). One constant for
 * both because they are one word by the ruling, and ConfirmBeat's contract is
 * that its button repeats the act rather than saying "Confirm".
 */
export const PUBLISH = "Publish"

/**
 * What the beat says before a draft goes out.
 *
 * The ruling names the control and the beat and no further copy, and b45 draws
 * none — the assessments list is unchanged between b43 and b45 — so both lines
 * are REUSED rather than written. The title takes this portal's drawn
 * confirm-title shape, the act over the thing it acts on ("End {title}?",
 * HostRoom.tsx:651). The body is the publish semantics already shipped on this
 * surface, the builder's own draft receipt (AssessmentBuilder.tsx:230,
 * "{title} saved as a draft — students cannot see it; publish when it's
 * ready"), carrying its clauses whole: the title is dropped because the line
 * above it already names the paper, and the sentence is stopped as this
 * portal's confirm bodies are stopped.
 */
export function publishConfirmCopy(assessment: Assessment): {
  title: string
  body: string
  label: string
} {
  return {
    title: `${PUBLISH} ${assessment.title}?`,
    body: "Saved as a draft — students cannot see it; publish when it's ready.",
    label: PUBLISH,
  }
}

export function Assessments({
  assessments,
  onOcr,
  onNew,
  onPublish,
  publishing,
  publishFailure,
  onPublishCancel,
  onPublishConfirm,
}: {
  assessments: Assessment[]
  onOcr: () => void
  onNew: () => void
  /**
   * The DRAFT row's control — it ASKS. The beat behind it is what publishes.
   *
   * Bundle 67 ruling 42 puts the act on this row: "DRAFT publish control:
   * \"Publish\" on the assessments-list DRAFT row, one-beat confirm"
   * (README:1558-1559), closing D-24. That ruling supersedes the note this
   * prop used to carry, which held it undefined at its only call site and so
   * drew no control at all — the builder is no longer the only place a paper
   * can be published from, because a paper saved as a draft has left the
   * builder behind.
   *
   * Still optional, and for the reason it always was: a caller with no
   * publisher draws no action rather than a button that goes nowhere.
   *
   * WHAT THE RULING DOES NOT MOVE — THE WINDOWLESS DRAFT.
   * A draft saved with no availability chip, with "Open now", or with
   * half-picked dates carries `{ label: "Draft", dates: null }`, so it is
   * stored with opens_at and closes_at both null. Assessment::isOpen() reads
   * that pair as open with no end, and nothing closes a published paper
   * afterwards — publishing such a draft yields an EXAM that is sittable for
   * ever, which is the Q127 failure the builder's window gate exists to
   * prevent. This row cannot gate it: `Assessment` holds `window` as a display
   * label, and `windowLabel` never renders the closing instant at all.
   *
   * The refusal therefore belongs server-side, where every publish path passes
   * through it — AssessmentAuthoringService::publishBlockers(), after the
   * `$unpointed` check and before the closes-before-opens check:
   *
   *     if ($assessment->closes_at === null) {
   *         $blockers[] = 'This assessment has no closing date — pick the day it closes before publishing.';
   *     }
   *
   * DO NOT DEPLOY THIS CONTROL BEFORE THE SERVER REFUSES A WINDOWLESS PAPER.
   * Ruling 42 moved the wiring, not the hazard. The blocker above is still
   * absent from publishBlockers() (checked at API HEAD 5c9fb9b4), that file
   * belongs to no wave-5 slice, and this row's release waits on it — the gap
   * is a wave-level open issue, not a note. Landing it reddens the four
   * fixtures that publish windowless drafts (AssessmentAuthoringTest,
   * MarkingQueueTest, UnkeyedChoiceMarkingTest, MarkingReleaseTest), each of
   * which needs a closing in its own `draft()` helper. Nothing changes here
   * when it lands: `publishFailure` already carries the server's words back to
   * the control that asked. Assessments.test.ts pins this warning, so the
   * control cannot ship with it quietly dropped a second time.
   */
  onPublish?: (assessment: Assessment) => void
  /**
   * The draft whose beat is open, or null.
   *
   * Held by the caller rather than here, as the room's End confirm is
   * (HostRoom.tsx:520-526): the act that follows the beat is the caller's
   * request, and the refusal that can come back from it is the caller's to
   * hand over.
   */
  publishing?: Assessment | null
  /**
   * The server's own words when it refused, kept where the click was.
   *
   * publishBlockers() names every reason a paper cannot go out; a generic line
   * would throw away the only part worth reading. ConfirmBeat's `failure`
   * exists for exactly this — the beat stays open on the row it was opened
   * from, with the button the lecturer would press again under their hand
   * (README:1216).
   */
  publishFailure?: string | null
  onPublishCancel?: () => void
  onPublishConfirm?: (assessment: Assessment) => void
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
                  {PUBLISH}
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

      {/* The one beat the ruling puts between the row and the act
          (README:1558-1559). Drawn from the row it was opened on rather than
          from the list, so the paper it names is the paper that was clicked
          even as the list behind it refreshes — and it STAYS through a
          refusal, which is what `failure` is for: the answer is owed where
          the click was. */}
      {publishing !== null && publishing !== undefined && (
        <ConfirmBeat
          {...publishConfirmCopy(publishing)}
          failure={publishFailure ?? null}
          onCancel={() => onPublishCancel?.()}
          onConfirm={() => onPublishConfirm?.(publishing)}
        />
      )}
    </div>
  )
}
