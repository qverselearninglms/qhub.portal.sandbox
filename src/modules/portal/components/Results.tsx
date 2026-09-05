"use client"

import { useState } from "react"

import { initialsOf, type GradebookRow } from "@/modules/portal/seed"

/**
 * Results, lifted from the bundle 40 canvas.
 *
 * The two lifecycle steps that had endpoints and no screen: the head of
 * department approves a submitted mark or returns it with a reason, and the
 * registry releases the semester once every approved mark is ready.
 *
 * It reads the same roster the lecturer's Grading screen does, so one status
 * derivation feeds both — approving here is what turns their row APPROVED,
 * and returning is what puts the reason on it.
 *
 * The release is deliberately hard to do by accident: it names how many marks
 * become visible, says it happens once a semester, and says what it is leaving
 * behind rather than silently releasing a partial cohort.
 */

const GRID = "minmax(0,1.6fr) 90px 90px 90px 70px auto"

export function Results({
  rows,
  counts,
  termLabel,
  onApprove,
  onReturn,
  onRelease,
  busy = false,
}: {
  /** The whole term's roster, as the lecturer's screen sees it. */
  rows: GradebookRow[]
  counts: Record<string, number>
  termLabel: string
  onApprove: (row: GradebookRow) => void
  onReturn: (row: GradebookRow, reason: string) => void
  onRelease: () => void
  busy?: boolean
}) {
  const [returning, setReturning] = useState<GradebookRow | null>(null)
  const [reason, setReason] = useState("")
  const [confirming, setConfirming] = useState(false)
  /**
   * Whether a release has just happened, here, in this session.
   *
   * NOT whether the term has been released — nothing records that. Publishing
   * is an event that can run again whenever more marks are approved, so a term
   * with published marks in it may be one that was released last week or one
   * a seeder filled. Deriving "RELEASED" from the counts said so about a term
   * that still had a mark awaiting approval. Raised with Design.
   */
  const [justReleased, setJustReleased] = useState(false)

  const n = (...keys: string[]) =>
    keys.reduce((total, k) => total + (counts[k] ?? 0), 0)

  // Only an enrolled student's mark can be approved: a departed one's draft is
  // skipped on submission, so nothing of theirs should reach this queue.
  const queue = rows.filter(
    (r) => r.status === "SUBMITTED" && r.enrollmentStatus === "ENROLLED"
  )
  const approved = n("APPROVED")
  const published = n("PUBLISHED")

  const stages: [string, number][] = [
    ["Draft · with lecturers", n("DRAFT", "NOT_ENTERED", "RETURNED")],
    ["Awaiting approval", queue.length],
    ["Approved · awaiting release", approved],
    ["Published to students", published],
  ]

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
            <div
              style={{
                fontSize: 23,
                fontWeight: 600,
                letterSpacing: "-0.02em",
              }}
            >
              {value}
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
        <div style={{ fontSize: 15, fontWeight: 600 }}>
          {queue.length === 0
            ? "Nothing awaiting approval"
            : `${queue.length} mark${queue.length === 1 ? "" : "s"} awaiting approval`}
        </div>
        <div
          style={{ fontSize: 12, color: "var(--txt3)", margin: "2px 0 12px" }}
        >
          Submitted by lecturers · approving passes a mark to the
          registry&apos;s release; returning sends it back with your reason
          attached
        </div>

        {queue.length === 0 && (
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

        {queue.map((r) => (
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

          {approved === 0 && !justReleased && (
            <div
              style={{
                marginLeft: "auto",
                fontSize: 12,
                color: "var(--txt4)",
                whiteSpace: "nowrap",
              }}
            >
              Nothing approved to release yet
            </div>
          )}

          {approved > 0 && (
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

          {justReleased && approved === 0 && (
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
                outline: "none",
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
              {queue.length > 0
                ? `${queue.length} mark${queue.length === 1 ? "" : "s"} still awaiting approval will NOT be released — they follow in the next release.`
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
                  setJustReleased(true)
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
