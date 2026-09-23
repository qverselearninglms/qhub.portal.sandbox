"use client"

import { useState } from "react"

import {
  TableError,
  TableSkeleton,
} from "@/modules/learn/components/TableStates"
import { useEscape } from "@/modules/learn/useEscape"
import { panelKeyDown } from "@/modules/portal/components/Modal"
import { initialsOf, type GradebookRow } from "@/modules/portal/seed"

/**
 * Results, lifted from the bundle 40 canvas.
 *
 * The two lifecycle steps that had endpoints and no screen: the head of
 * department approves a submitted mark or returns it with a reason, and the
 * registry releases the semester once every approved mark is ready.
 *
 * One status derivation feeds this surface and the lecturer's Grading roster
 * alike — approving here is what turns their row APPROVED, and returning is
 * what puts the reason on it — but the two ask the server different
 * questions. The queue is read with ?scope=approval, which widens a head of
 * department past their own teaching to the departments they head; the rows
 * handed here are that read, already narrowed to SUBMITTED by the server.
 *
 * Every figure on it comes from the read's own whole-set tallies rather than
 * from the rows in hand, so a queue longer than one fetch cannot understate
 * itself. Where nothing has been measured — no answer yet, a failed read, or
 * a reader who may not make it — the tiles say "—" rather than zero: "no
 * marks are waiting" and "we did not ask" are different claims.
 *
 * Nothing that the server would refuse is drawn (README product rule 1):
 * approving takes grades.approve and releasing takes grades.manage, and a
 * reader holding neither is shown the refusal by name rather than a control
 * that 403s.
 *
 * The release is deliberately hard to do by accident: it names how many marks
 * become visible, says it happens once a semester, and says what it is leaving
 * behind rather than silently releasing a partial cohort.
 */

const GRID = "minmax(0,1.6fr) 90px 90px 90px 70px auto"

/**
 * The permission the approval queue is read with, named in its refusal.
 *
 * The release has its own (grades.manage) and names it nowhere: the canvas
 * draws a button or a pill beside that sentence and nothing else, so a reader
 * without it is shown the sentence at rest rather than a refusal for a
 * control that is not there.
 */
const APPROVE = "grades.approve"

export function Results({
  rows,
  counts,
  termLabel,
  releasedAt,
  canApprove,
  canRelease,
  onApprove,
  onReturn,
  onRelease,
  busy = false,
  loading = false,
  failed = false,
  onRetry,
}: {
  /** The approval queue itself: SUBMITTED rows, narrowed by the server. */
  rows: GradebookRow[]
  /**
   * The read's whole-set tallies — computed outside the status filter the
   * queue was fetched with (README 527-528), so the strip is the term's shape
   * and not this page's. Null when nothing measured them.
   */
  counts: Record<string, number> | null
  termLabel: string
  /** When this term's results were first released; null means never. */
  releasedAt: string | null
  /** grades.approve: the head of department's two actions. */
  canApprove: boolean
  /** grades.manage: the registry's release. */
  canRelease: boolean
  onApprove: (row: GradebookRow) => void
  onReturn: (row: GradebookRow, reason: string) => void
  onRelease: () => void
  busy?: boolean
  loading?: boolean
  failed?: boolean
  onRetry?: () => void
}) {
  const [returning, setReturning] = useState<GradebookRow | null>(null)
  const [reason, setReason] = useState("")
  const [confirming, setConfirming] = useState(false)

  // Q114 (README:663), "every dismissible overlay takes Escape." Both scrims
  // below were backdrop-click only. Each of these calls the same setter its
  // backdrop already calls, so the key and the click are one close path and
  // cannot drift apart. Declared in the order the two scrims are drawn, which
  // is the order useEscape stacks them in: if both are ever open at once, the
  // release confirm is the one on top and the one Escape closes.
  useEscape(() => setReturning(null), returning !== null)
  useEscape(() => setConfirming(false), confirming)

  const n = (...keys: string[]) =>
    keys.reduce((total, k) => total + (counts?.[k] ?? 0), 0)

  // Only an enrolled student's mark can be approved: a departed one's draft is
  // skipped on submission, so nothing of theirs should reach this queue.
  const queue = rows.filter((r) => r.enrollmentStatus === "ENROLLED")
  // The queue's own size is the server's count of the whole term, never the
  // rows in hand: the read is one page of them, so counting what arrived
  // would tell a head of department that 312 marks are 100.
  const awaiting = n("SUBMITTED")
  const approved = n("APPROVED")
  const published = n("PUBLISHED")

  const stages: [string, number][] = [
    ["Draft · with lecturers", n("DRAFT", "NOT_ENTERED", "RETURNED")],
    ["Awaiting approval", awaiting],
    ["Approved · awaiting release", approved],
    ["Published to students", published],
  ]

  /** Nothing has measured these — the read has not answered, or may not be made. */
  const unmeasured = counts === null

  const reasonReady = reason.trim().length > 4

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
        {stages.map(([label, value], i) => (
          <div
            key={label}
            style={{
              padding: "18px 20px",
              borderRight:
                i === stages.length - 1 ? "none" : "1px solid var(--line)",
            }}
          >
            <div
              style={{ fontSize: 13, color: "var(--txt3)", marginBottom: 7 }}
            >
              {label}
            </div>
            {/* A figure nobody took is an em dash, never a zero: "no marks
                are waiting" and "this read did not answer" are different
                statements, and the second one drawn as the first told a head
                of department their queue was empty. */}
            <div
              style={{
                fontSize: 23,
                fontWeight: 600,
                letterSpacing: "-0.02em",
                ...(unmeasured ? { color: "var(--txt4)" } : {}),
              }}
            >
              {unmeasured ? "—" : value}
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
        {/* The canvas's two forms (IP:2776), plus the one it has no state
            for: with nothing measured the drawn phrase keeps its noun and
            drops the figure, the same way the tiles above drop theirs.
            "Nothing awaiting approval" would be a count nobody took. */}
        <div style={{ fontSize: 15, fontWeight: 600 }}>
          {unmeasured
            ? "Marks awaiting approval"
            : awaiting === 0
              ? "Nothing awaiting approval"
              : `${awaiting} mark${awaiting === 1 ? "" : "s"} awaiting approval`}
        </div>
        <div
          style={{ fontSize: 12, color: "var(--txt3)", margin: "2px 0 12px" }}
        >
          Submitted by lecturers · approving passes a mark to the
          registry&apos;s release; returning sends it back with your reason
          attached
        </div>

        {/* Q100: the body, and only the body — the heading and the sentence
            above it stand whatever the read did. A reader who may not make
            this read is told which permission it takes rather than shown an
            empty queue, which would be a claim nobody measured. */}
        {!canApprove && (
          <div
            style={{
              padding: "22px 4px",
              fontSize: 13,
              color: "var(--txt4)",
              textAlign: "center",
            }}
          >
            Missing permission:{" "}
            <span className="portal-mono" style={{ fontSize: 12 }}>
              {APPROVE}
            </span>
          </div>
        )}

        {canApprove && loading && <TableSkeleton columns={GRID} />}

        {canApprove && !loading && failed && (
          <TableError onRetry={onRetry ?? (() => {})} />
        )}

        {canApprove && !loading && !failed && queue.length === 0 && (
          <div
            style={{
              padding: "22px 4px",
              fontSize: 13,
              color: "var(--txt4)",
              textAlign: "center",
            }}
          >
            Nothing is waiting — marks appear here the moment a lecturer submits
            them.
          </div>
        )}

        {canApprove &&
          !loading &&
          !failed &&
          queue.map((r) => (
            <div
              key={r.enrollmentId}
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
                  {initialsOf(r.name)}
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
                    {r.name}
                  </div>
                  <div
                    className="portal-mono"
                    style={{ fontSize: 10, color: "var(--txt4)" }}
                  >
                    {r.matric}
                  </div>
                </div>
              </div>

              <div className="portal-mono" style={{ fontSize: 11.5 }}>
                {r.course}
              </div>
              <div
                className="portal-mono"
                style={{ fontSize: 12, color: "var(--txt3)" }}
              >
                {r.ca}
              </div>
              <div
                className="portal-mono"
                style={{ fontSize: 12, color: "var(--txt3)" }}
              >
                {r.exam}
              </div>
              <div
                className="portal-mono"
                style={{ fontSize: 12.5, fontWeight: 600 }}
              >
                {r.total}
              </div>

              <div
                style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}
              >
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setReturning(r)
                    setReason("")
                  }}
                  style={{
                    border: "1px solid var(--line-strong)",
                    color: "var(--txt2)",
                    fontSize: 12,
                    fontWeight: 500,
                    padding: "7px 13px",
                    borderRadius: 9,
                    cursor: "pointer",
                    background: "transparent",
                    fontFamily: "inherit",
                  }}
                >
                  Return with reason
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onApprove(r)}
                  style={{
                    background: "var(--accent)",
                    color: "#fff",
                    fontSize: 12,
                    fontWeight: 500,
                    padding: "7px 14px",
                    borderRadius: 9,
                    cursor: "pointer",
                    border: "none",
                    fontFamily: "inherit",
                  }}
                >
                  Approve
                </button>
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
          borderLeft: "3px solid var(--accent)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 600 }}>
              Release semester results — {termLabel}
            </div>
            <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
              One release per semester · every approved mark becomes visible to
              its student at once · each student is notified once · the release
              is logged
            </div>
          </div>

          {/* IP:975-986 draws two things beside this sentence and no third:
              the button while there is something to release, the RELEASED
              pill once the term has been. The resting state is the sentence
              on its own. */}
          {approved > 0 && canRelease && (
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirming(true)}
              style={{
                marginLeft: "auto",
                background: "var(--accent)",
                color: "#fff",
                fontSize: 12.5,
                fontWeight: 500,
                padding: "10px 18px",
                borderRadius: 10,
                cursor: "pointer",
                whiteSpace: "nowrap",
                border: "none",
                fontFamily: "inherit",
              }}
            >
              Release {approved} approved mark{approved === 1 ? "" : "s"}
            </button>
          )}

          {/* A recorded fact now, not a guess from the counts: a term with
              published marks in it may have been released last week or filled
              by a fixture, and only this can tell them apart. */}
          {releasedAt !== null && !(approved > 0 && canRelease) && (
            <span
              className="portal-mono"
              style={{
                marginLeft: "auto",
                fontSize: 10,
                letterSpacing: ".07em",
                padding: "5px 12px",
                borderRadius: 999,
                color: "var(--accent)",
                background: "var(--accent-soft)",
              }}
            >
              RELEASED
            </span>
          )}
        </div>
      </div>

      {returning !== null && (
        <div
          role="presentation"
          onClick={() => setReturning(null)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 70,
            background: "rgba(10,14,20,.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div
            role="presentation"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={panelKeyDown}
            style={{
              width: 460,
              background: "var(--surface-solid)",
              borderRadius: 20,
              boxShadow: "var(--shadow-pop)",
              padding: "26px 28px",
              color: "var(--txt)",
            }}
          >
            <div style={{ fontSize: 17, fontWeight: 600 }}>
              Return this mark
            </div>
            <div
              style={{
                fontSize: 12.5,
                color: "var(--txt3)",
                margin: "4px 0 14px",
              }}
            >
              Goes back to the lecturer as RETURNED — your reason appears on
              their row, exactly as typed.
            </div>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Why is this mark being returned? The lecturer reads this verbatim."
              rows={3}
              style={{
                width: "100%",
                boxSizing: "border-box",
                background: "var(--panel)",
                border: "1px solid var(--line-strong)",
                borderRadius: 10,
                padding: "10px 13px",
                fontSize: 13,
                color: "var(--txt)",
                fontFamily: "inherit",
                resize: "vertical",
              }}
            />
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                marginTop: 16,
              }}
            >
              <button
                type="button"
                onClick={() => setReturning(null)}
                style={{
                  fontSize: 13,
                  color: "var(--txt2)",
                  padding: "10px 6px",
                  cursor: "pointer",
                  background: "transparent",
                  border: "none",
                  fontFamily: "inherit",
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!reasonReady || busy}
                onClick={() => {
                  onReturn(returning, reason.trim())
                  setReturning(null)
                }}
                style={{
                  marginLeft: "auto",
                  // A reason too short to be useful cannot be sent: the
                  // lecturer reads it verbatim and has nothing else to go on.
                  background: reasonReady ? "var(--neg)" : "var(--line-strong)",
                  color: reasonReady ? "#fff" : "var(--txt4)",
                  fontSize: 13,
                  fontWeight: 500,
                  padding: "11px 20px",
                  borderRadius: 11,
                  cursor: reasonReady ? "pointer" : "default",
                  border: "none",
                  fontFamily: "inherit",
                }}
              >
                Return to lecturer
              </button>
            </div>
          </div>
        </div>
      )}

      {confirming && (
        <div
          role="presentation"
          onClick={() => setConfirming(false)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 70,
            background: "rgba(10,14,20,.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div
            role="presentation"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={panelKeyDown}
            style={{
              width: 480,
              background: "var(--surface-solid)",
              borderRadius: 20,
              boxShadow: "var(--shadow-pop)",
              padding: "26px 28px",
              color: "var(--txt)",
            }}
          >
            <div style={{ fontSize: 17, fontWeight: 600 }}>
              Release semester results
            </div>
            <div
              style={{
                fontSize: 12.5,
                color: "var(--txt2)",
                margin: "10px 0 4px",
                lineHeight: 1.6,
              }}
            >
              {approved} approved mark{approved === 1 ? " becomes" : "s become"}{" "}
              visible to {approved === 1 ? "its student" : "their students"} the
              moment you confirm. This happens once per semester and cannot be
              quietly undone.
            </div>
            {/* What it leaves behind, named — a partial release that says
                nothing is how a cohort discovers it was missed. */}
            <div
              style={{
                fontSize: 12,
                color: "var(--txt4)",
                lineHeight: 1.55,
              }}
            >
              {/* The server's tally of the term, not the rows on this page:
                  a queue longer than one fetch would otherwise leave behind
                  more than the confirm names (README 527-528). */}
              {awaiting > 0
                ? `${awaiting} mark${awaiting === 1 ? "" : "s"} still awaiting approval will NOT be released — they follow in the next release.`
                : "Every submitted mark has been approved — nothing is left behind."}
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                marginTop: 18,
              }}
            >
              <button
                type="button"
                onClick={() => setConfirming(false)}
                style={{
                  fontSize: 13,
                  color: "var(--txt2)",
                  padding: "10px 6px",
                  cursor: "pointer",
                  background: "transparent",
                  border: "none",
                  fontFamily: "inherit",
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  onRelease()
                  setConfirming(false)
                }}
                style={{
                  marginLeft: "auto",
                  background: "var(--accent)",
                  color: "#fff",
                  fontSize: 13,
                  fontWeight: 500,
                  padding: "11px 20px",
                  borderRadius: 11,
                  cursor: "pointer",
                  border: "none",
                  fontFamily: "inherit",
                }}
              >
                Release {approved} mark{approved === 1 ? "" : "s"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
