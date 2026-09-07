"use client"

import { useState } from "react"

import { initialsOf, scoreSteps, type Discussion } from "@/modules/portal/seed"

/**
 * Discussions, lifted from the bundle 25 canvas.
 *
 * A row opens into the prompt and the posts, and on a graded discussion each
 * post carries its score buttons — grading happens where the writing is, not
 * on a separate screen that would make you hold the argument in your head.
 *
 * The note above the publish button is the one that matters: unscored posters
 * get 0 unless you score them. Publishing is the moment that becomes real, so
 * the count of who has been scored sits next to the button that does it.
 */

const GRID = "minmax(0,2fr) 90px 130px 90px 160px 80px 90px"

export function Discussions({
  discussions,
  onStart,
  onScore,
  onRelease,
  busy,
}: {
  discussions: Discussion[]
  onStart: () => void
  /**
   * Score one poster. The mark goes to the server, which bounds it by what
   * the thread is out of — the chips offer valid steps, they do not enforce
   * them.
   */
  onScore: (discussionId: string, studentId: number, score: number) => void
  /**
   * Show the marks to the cohort. Refused server-side while anybody who
   * posted is unscored, the same gate the marking queue puts on a paper.
   */
  onRelease: (discussionId: string) => void
  /** The thread with a write in flight. */
  busy: string | null
}) {
  const [open, setOpen] = useState<string | null>(null)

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
          <div style={{ fontSize: 15, fontWeight: 600 }}>Discussions</div>
          {/* The gradebook clause is gone, as it is on the student's side.
              A discussion's score is recorded against the discussion itself
              and never a gradebook component — Design's own ruling, and the
              only thing `grades` can hold is one combined CA figure per
              course. This surface's own publish line already says the ruled
              thing: "scores are saved against this discussion and visible to
              each student". The involvement half is true and stays. */}
          <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
            Involvement counts students who posted
          </div>
        </div>
        <button
          type="button"
          onClick={onStart}
          style={{
            marginLeft: "auto",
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
          Start discussion
        </button>
      </div>

      {discussions.map((d) => {
        const isOpen = open === d.title
        const steps = scoreSteps(d.pts)
        const posts = d.postList
        // Counted off the server's own marks, not a local map keyed on the
        // thread's TITLE and the poster's NAME — two threads can share a
        // title and two students a name, and neither survives a reload.
        const scorable = posts.filter((p) => p.studentId != null)
        const scored = scorable.filter((p) => p.score != null).length
        const done = d.released === true

        const invColor =
          d.inv >= 60
            ? "var(--accent)"
            : d.inv >= 45
              ? "var(--series2)"
              : "var(--neg)"

        return (
          <div key={d.title}>
            <div
              role="button"
              tabIndex={0}
              aria-expanded={isOpen}
              onClick={() => setOpen(isOpen ? null : d.title)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault()
                  setOpen(isOpen ? null : d.title)
                }
              }}
              style={{
                display: "grid",
                gridTemplateColumns: GRID,
                columnGap: 14,
                alignItems: "center",
                padding: "13px 4px",
                borderBottom: "1px solid var(--line)",
                fontSize: 13,
                cursor: "pointer",
                textAlign: "left",
              }}
            >
              <div
                style={{
                  fontWeight: 500,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {d.title}
              </div>
              <div className="portal-mono" style={{ fontSize: 11.5 }}>
                {d.course}
              </div>
              <div>
                <span
                  className="portal-mono"
                  style={{
                    fontSize: 9.5,
                    letterSpacing: ".06em",
                    padding: "3px 9px",
                    borderRadius: 999,
                    color: d.graded ? "var(--series2)" : "var(--txt3)",
                    background: d.graded ? "var(--warn-bg)" : "var(--panel)",
                  }}
                >
                  {d.graded ? `GRADED · ${d.pts} PTS` : "UNGRADED"}
                </span>
              </div>
              <div style={{ fontSize: 12.5, color: "var(--txt3)" }}>
                {d.posts} posts
              </div>
              <div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "baseline",
                    gap: 8,
                    fontSize: 12.5,
                  }}
                >
                  <span style={{ fontWeight: 600, color: invColor }}>
                    {d.inv}%
                  </span>
                  <span style={{ fontSize: 11, color: "var(--txt4)" }}>
                    involved
                  </span>
                </div>
                <div
                  style={{
                    height: 4,
                    borderRadius: 999,
                    background: "var(--panel)",
                    marginTop: 4,
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      height: "100%",
                      width: `${d.inv}%`,
                      background: invColor,
                    }}
                  />
                </div>
              </div>
              <div style={{ fontSize: 12.5, color: "var(--txt3)" }}>
                {d.due}
              </div>
              <div>
                <span
                  className="portal-mono"
                  style={{
                    fontSize: 9.5,
                    letterSpacing: ".07em",
                    padding: "3px 9px",
                    borderRadius: 999,
                    color:
                      d.status === "OPEN" ? "var(--accent)" : "var(--txt3)",
                    background:
                      d.status === "OPEN"
                        ? "var(--accent-soft)"
                        : "var(--panel)",
                  }}
                >
                  {d.status}
                </span>
              </div>
            </div>

            {isOpen && (
              <div
                style={{
                  borderBottom: "1px solid var(--line)",
                  padding: "16px 4px 18px",
                  background: "var(--row-hover)",
                }}
              >
                <div
                  style={{
                    background: "var(--panel)",
                    borderRadius: 11,
                    padding: "12px 16px",
                    fontSize: 12.5,
                    color: "var(--txt2)",
                    lineHeight: 1.55,
                    marginBottom: 14,
                  }}
                >
                  <span
                    className="portal-mono"
                    style={{
                      fontSize: 9.5,
                      letterSpacing: ".07em",
                      color: "var(--txt4)",
                      marginRight: 8,
                    }}
                  >
                    PROMPT
                  </span>
                  {d.prompt}
                </div>

                {posts.map((p) => {
                  return (
                    <div
                      key={p.name}
                      style={{
                        display: "flex",
                        gap: 12,
                        padding: "12px 0",
                        borderBottom: "1px solid var(--line)",
                      }}
                    >
                      <div
                        style={{
                          width: 30,
                          height: 30,
                          borderRadius: 999,
                          background: "var(--accent-soft)",
                          color: "var(--accent)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 10.5,
                          fontWeight: 600,
                          flex: "0 0 30px",
                        }}
                      >
                        {initialsOf(p.name)}
                      </div>

                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "baseline",
                            gap: 9,
                          }}
                        >
                          <div style={{ fontSize: 13, fontWeight: 500 }}>
                            {p.name}
                          </div>
                          <div
                            className="portal-mono"
                            style={{ fontSize: 10, color: "var(--txt4)" }}
                          >
                            {p.matric}
                          </div>
                          <div style={{ fontSize: 11, color: "var(--txt4)" }}>
                            {p.meta}
                          </div>
                        </div>
                        <div
                          style={{
                            fontSize: 12.5,
                            color: "var(--txt2)",
                            lineHeight: 1.55,
                            marginTop: 4,
                          }}
                        >
                          {p.text}
                        </div>
                      </div>

                      {/* Only a student's post carries chips. A lecturer
                          answering in their own thread is not scored, and
                          offering to score them would be a control whose
                          Save the server refuses. */}
                      {d.graded && p.studentId != null && (
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 5,
                            flex: "0 0 auto",
                          }}
                        >
                          {steps.map((v) => {
                            const on = p.score === v

                            return (
                              <button
                                key={v}
                                type="button"
                                className="portal-mono"
                                disabled={busy === d.id}
                                onClick={(e) => {
                                  // The row toggles the panel shut otherwise.
                                  e.stopPropagation()
                                  // Re-clicking the current mark used to
                                  // clear it. There is no unscore on the
                                  // server — a mis-click is corrected by
                                  // picking the right mark, which is what
                                  // amending a mark actually is.
                                  if (on) return
                                  onScore(d.id, p.studentId!, v)
                                }}
                                style={{
                                  fontSize: 11,
                                  fontWeight: 500,
                                  width: 30,
                                  textAlign: "center",
                                  padding: "6px 0",
                                  borderRadius: 8,
                                  cursor: "pointer",
                                  color: on ? "#fff" : "var(--txt3)",
                                  background: on
                                    ? "var(--accent)"
                                    : "transparent",
                                  border: `1px solid ${
                                    on ? "var(--accent)" : "var(--line-strong)"
                                  }`,
                                  fontFamily: "inherit",
                                }}
                              >
                                {v}
                              </button>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )
                })}

                {d.graded ? (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      marginTop: 14,
                    }}
                  >
                    <div style={{ fontSize: 12, color: "var(--txt3)" }}>
                      {done
                        ? "Recorded — scores are saved against this discussion and visible to each student"
                        : `${scored} of ${scorable.length} posters scored · out of ${d.pts} pts · unscored posters get 0 unless you score them`}
                    </div>
                    <button
                      type="button"
                      disabled={done || scored === 0 || busy === d.id}
                      onClick={(e) => {
                        e.stopPropagation()
                        if (done || scored === 0) return
                        onRelease(d.id)
                      }}
                      style={{
                        marginLeft: "auto",
                        background:
                          !done && scored > 0
                            ? "var(--accent)"
                            : "var(--line-strong)",
                        color: !done && scored > 0 ? "#fff" : "var(--txt4)",
                        fontSize: 12.5,
                        fontWeight: 500,
                        padding: "9px 16px",
                        borderRadius: 10,
                        cursor: !done && scored > 0 ? "pointer" : "default",
                        border: "none",
                        fontFamily: "inherit",
                        whiteSpace: "nowrap",
                      }}
                    >
                      Record scores
                    </button>
                  </div>
                ) : (
                  <div
                    style={{
                      fontSize: 11.5,
                      color: "var(--txt4)",
                      marginTop: 12,
                    }}
                  >
                    Ungraded — participation is tracked for the engagement
                    metrics, but nothing here lands in the gradebook.
                  </div>
                )}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
