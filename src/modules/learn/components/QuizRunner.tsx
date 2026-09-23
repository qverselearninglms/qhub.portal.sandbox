"use client"

import { useEffect, useRef, useState } from "react"

import { useEscape } from "@/modules/learn/useEscape"

/**
 * A timed attempt, lifted from the bundle 25 canvas.
 *
 * The timer is the whole point of this screen, and it is hard: at 00:00 the
 * attempt submits itself with whatever is answered. That is stated on the
 * screen before it happens, because a student who loses an attempt to a clock
 * nobody warned them about has lost marks to the interface rather than to the
 * question.
 *
 * This countdown is a display. A real attempt is timed by the server against
 * its own record of when it started — a clock in the browser is a clock the
 * student controls, and this component should never be the thing deciding
 * whether a submission was in time.
 */

export type QuizQuestion = {
  /**
   * Which body this question is answered in. Four, per Q117, and they are not
   * interchangeable: a choice question is marked by machine on submission, a
   * written one waits for a person.
   */
  kind: "MCQ" | "MULTI" | "SHORT" | "ESSAY"
  prompt: string
  /** Empty on a written question, which has nothing to choose between. */
  options: string[]
  points: number
}

/**
 * One answer, in whichever shape its question takes.
 *
 * A number is the chosen option on a single-select; a list is a multi-select's
 * ticks; a string is what somebody typed. Kept as one union rather than three
 * maps so "is this answered" stays a single question with a single answer.
 */
export type QuizAnswer = number | number[] | string

/** Answered means something was given — not that it was given WELL. */
export function isAnswered(answer: QuizAnswer | undefined): boolean {
  if (answer === undefined) return false
  if (typeof answer === "string") return answer.trim() !== ""
  if (Array.isArray(answer)) return answer.length > 0

  return true
}

export function QuizRunner({
  title,
  courseMeta,
  questions,
  seconds,
  onSubmit,
  onLeave,
  initialAnswers = {},
  initialFlags = {},
  resumed = false,
  saving = false,
  offline = false,
  untimed = false,
  closesAt,
  onAnswer,
  onFlag,
}: {
  title: string
  /** "CSC 201 · 12 questions · 24 pts · one attempt" */
  courseMeta: string
  questions: QuizQuestion[]
  seconds: number
  /** Called on submit, and on the timer reaching zero. */
  onSubmit: (answers: Record<number, QuizAnswer>, auto: boolean) => void
  /**
   * Leave the paper without handing it in.
   *
   * The back arrow, and the whole of what it does: the attempt stays
   * IN_PROGRESS on the server with the clock still running, and the
   * assessments row it returns to says so — "Resume attempt", beside the
   * "IN PROGRESS · clock running" pill.
   *
   * It is not a submit and it is not a cancel. Every answer given is already
   * on the server's append-only log, so there is nothing here to save and
   * nothing to discard; leaving is only a change of screen. The runner had no
   * way out at all before this, which made closing the tab the only way to
   * stop reading a paper — the same outcome, arrived at by a route that looks
   * like losing your work.
   */
  onLeave: () => void
  /**
   * What the student had already answered and flagged.
   *
   * An attempt resumes into the answers it had — their power went, or they
   * closed the tab, and the server has kept every step. Coming back to a blank
   * paper would be losing work the server did not lose.
   */
  initialAnswers?: Record<number, QuizAnswer>
  initialFlags?: Record<number, boolean>
  /**
   * Q119: shown once, on an attempt that was already open. Dismissed by any
   * interaction — a student who has started working has read it.
   */
  resumed?: boolean
  /** Q120: an answer is in flight. The line under the body says so. */
  saving?: boolean
  /** Q121: the last save did not reach the server. */
  offline?: boolean
  /**
   * Q124: is this paper untimed? The paper's own LIMIT says so, and nothing
   * else does.
   *
   * It used to be inferred from `closesAt` being present, which tied "has no
   * time limit" to "has a closing date". They are separate facts: an untimed
   * paper with no deadline recorded had no date to pass, so it read as TIMED
   * and started a countdown from zero — the exact auto-submit-a-blank-paper
   * failure Q124 exists to prevent. The only reason that was not live was a
   * placeholder sentence invented to keep the value defined.
   */
  untimed?: boolean
  /**
   * When an untimed paper closes, already formatted. Absent where no deadline
   * was recorded, and the chip drops the clause with its separator rather
   * than naming a date nobody set.
   */
  closesAt?: string
  /**
   * Each change, as it happens. This IS the autosave: the server's log is
   * append-only, so there is nothing to batch and nothing to reconcile — and a
   * student who never presses Submit still has every answer they gave.
   */
  onAnswer?: (questionIndex: number, answer: QuizAnswer) => void
  onFlag?: (questionIndex: number, flagged: boolean) => void
}) {
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] =
    useState<Record<number, QuizAnswer>>(initialAnswers)
  // Q122/Q123: the review IS the confirm. One surface rather than a review
  // screen and then a dialog asking the same question again.
  const [confirming, setConfirming] = useState(false)
  // Q119: dismissed by any interaction, so it never becomes furniture.
  const [showResumed, setShowResumed] = useState(resumed)

  // The CONFIRM takes Escape, not the runner. "Keep working" is what Escape
  // means here; a paper is submitted deliberately and left deliberately, and
  // a stray key must not do either.
  useEscape(() => setConfirming(false), confirming)
  const [flags, setFlags] = useState<Record<number, boolean>>(initialFlags)
  const [left, setLeft] = useState(seconds)

  /**
   * Q124: a paper with no time limit.
   *
   * Not a shorter clock — no clock. The chip says when the paper closes
   * instead of counting down, and no timer submits on the student's behalf.
   *
   * Bundle 50: it also says what the close date DOES. The server sweeps an
   * attempt shut at that moment, and a chip that named the deadline without
   * saying so left the student to find out by losing the difference.
   */

  /*
   * Held in a ref so the interval can read them without depending on them.
   * A caller passing an inline arrow gives a new identity every render, and an
   * effect depending on that tears the interval down and rebuilds it on every
   * tick.
   */
  const latest = useRef({ answers, submitted: false, onSubmit })

  useEffect(() => {
    latest.current.answers = answers
    latest.current.onSubmit = onSubmit
  }, [answers, onSubmit])

  /*
   * Counted from a deadline, not by decrementing.
   *
   * A counter that subtracts one per tick loses time whenever a tick is late —
   * a throttled background tab, a busy main thread — and the error
   * accumulates. Over a two-hour exam that is minutes of drift in the
   * student's favour or against, and either is wrong. Reading the clock
   * against a fixed deadline self-corrects: a late tick simply reports the
   * true remaining time.
   */
  const deadline = useRef<number | null>(null)

  useEffect(() => {
    // Set on mount rather than during render: Date.now() in a render body is
    // an impure read, and the attempt starts when the screen appears anyway.
    deadline.current = Date.now() + seconds * 1000

    const tick = () => {
      if (deadline.current === null) return

      const remaining = Math.max(
        0,
        Math.round((deadline.current - Date.now()) / 1000)
      )

      setLeft(remaining)

      // Q124: an untimed paper has no deadline to reach, so nothing here
      // may submit for the student. The whole effect is skipped below; this
      // guard is the second half of the same statement.
      if (untimed) return

      if (remaining === 0 && !latest.current.submitted) {
        latest.current.submitted = true
        // Called from the interval, never from inside a state updater: an
        // updater must be pure, and setting state on the parent from one is
        // how you get "cannot update a component while rendering another".
        latest.current.onSubmit(latest.current.answers, true)
      }
    }

    const id = setInterval(tick, 250)

    return () => clearInterval(id)
    // seconds is read once, on mount: an attempt's length does not change
    // half way through, and re-running this would restart the clock.
  }, [seconds, untimed])

  const count = questions.length
  const q = questions[index]!
  const current = answers[index]
  const choice = q.kind === "MCQ" || q.kind === "MULTI"

  // Counted by what is actually GIVEN. An empty essay box is not an answer,
  // and a key existing in the map is not the same as somebody having written
  // something in it.
  const answered = questions.filter((_, i) => isAnswered(answers[i])).length
  const unanswered = questions
    .map((_, i) => i)
    .filter((i) => !isAnswered(answers[i]))

  /** Record an answer locally and send it, in that order. */
  const record = (answer: QuizAnswer) => {
    setAnswers({ ...answers, [index]: answer })
    setShowResumed(false)
    onAnswer?.(index, answer)
  }

  // The draft's threshold: five minutes.
  const urgent = !untimed && left < 300

  const mm = String(Math.floor(left / 60)).padStart(2, "0")
  const ss = String(left % 60).padStart(2, "0")

  const submit = () => {
    // No longer refuses an empty paper: the confirm has already said, in
    // words, how many questions are unanswered and what they will score. A
    // second silent refusal after that is a dead control.
    if (latest.current.submitted) return

    latest.current.submitted = true
    onSubmit(answers, false)
  }

  return (
    <>
      {/* Q121. Non-blocking on purpose: the answers already given are on the
          server, and stopping the student from working would cost them more
          than the connection did. */}
      {offline && (
        <div
          role="status"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 9,
            background: "var(--warn-bg)",
            border: "1px solid var(--warn)",
            borderRadius: 12,
            padding: "11px 16px",
            marginBottom: 14,
            fontSize: 12.5,
            color: "var(--warn)",
          }}
        >
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: 999,
              background: "var(--warn)",
              flex: "0 0 7px",
            }}
          />
          Connection lost — every answer you&apos;ve given is already saved.
          Keep working; new answers send when it returns. The clock is the
          server&apos;s and hasn&apos;t stopped.
        </div>
      )}

      <div style={{ display: "flex", gap: 22, alignItems: "start" }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              background: "var(--card)",
              borderRadius: 20,
              boxShadow: "var(--shadow-card)",
              padding: "20px 24px",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                paddingBottom: 14,
                borderBottom: "1px solid var(--line)",
              }}
            >
              {/* The way out, drawn first in the row because that is where a
                  student looks for it. Its title IS the explanation — an
                  arrow on an exam screen reads as "lose this", and the
                  sentence is the only thing that says otherwise before they
                  press it. */}
              <button
                type="button"
                onClick={onLeave}
                title="Leave without submitting — your attempt stays open and the clock keeps running"
                aria-label="Leave without submitting — your attempt stays open and the clock keeps running"
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 9,
                  border: "1px solid var(--line-strong)",
                  background: "transparent",
                  padding: 0,
                  fontFamily: "inherit",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  flex: "0 0 32px",
                }}
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="var(--txt3)"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M19 12H5M12 19l-7-7 7-7" />
                </svg>
              </button>

              <div>
                <div style={{ fontSize: 16, fontWeight: 600 }}>{title}</div>
                <div
                  style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}
                >
                  {courseMeta}
                </div>

                {/* Q119. Once, and gone the moment they do anything — a student
                  who has started working has read it. */}
                {showResumed && (
                  <div
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 7,
                      marginTop: 8,
                      padding: "6px 12px",
                      borderRadius: 999,
                      background: "var(--accent-soft)",
                      fontSize: 11.5,
                      color: "var(--accent)",
                    }}
                  >
                    You&apos;re back in the same attempt — your answers were
                    kept and the clock kept running.
                  </div>
                )}
              </div>

              {/* Bundle 50 separated these. An untimed paper is not a
                  countdown in a quieter colour — it carries no clock at all,
                  because there is no clock, and it says outright what happens
                  at the close date instead of leaving the student to guess. */}
              {untimed ? (
                <div
                  className="learn-mono"
                  style={{
                    marginLeft: "auto",
                    fontSize: 10.5,
                    letterSpacing: ".05em",
                    color: "var(--txt4)",
                    background: "var(--panel)",
                    border: "1px solid var(--line-strong)",
                    borderRadius: 11,
                    padding: "9px 14px",
                  }}
                >
                  {closesAt === undefined
                    ? "UNTIMED"
                    : `UNTIMED · closes ${closesAt} — submitted as-is at close`}
                </div>
              ) : (
                <div
                  aria-live="polite"
                  style={{
                    marginLeft: "auto",
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    background: urgent ? "var(--neg-bg)" : "var(--panel)",
                    border: "1px solid var(--line-strong)",
                    borderRadius: 11,
                    padding: "8px 14px",
                  }}
                >
                  <svg
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke={urgent ? "var(--neg)" : "var(--txt2)"}
                    strokeWidth={2}
                    strokeLinecap="round"
                  >
                    <circle cx="12" cy="13" r="8" />
                    <path d="M12 9v4l2.5 2.5M9 2h6" />
                  </svg>
                  <span
                    className="learn-mono"
                    style={{
                      fontSize: 13,
                      fontWeight: 500,
                      color: urgent ? "var(--neg)" : "var(--txt2)",
                    }}
                  >
                    {`${mm}:${ss}`}
                  </span>
                </div>
              )}
            </div>

            <div style={{ padding: "18px 0 4px" }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
                <div
                  className="learn-mono"
                  style={{ fontSize: 11, color: "var(--txt4)" }}
                >
                  Q{index + 1} OF {count}
                </div>
                <div
                  className="learn-mono"
                  style={{
                    fontSize: 11,
                    color: "var(--txt4)",
                    marginLeft: "auto",
                  }}
                >
                  {q.points} PTS
                </div>
              </div>

              <div
                style={{
                  fontSize: 14.5,
                  fontWeight: 500,
                  lineHeight: 1.6,
                  marginTop: 10,
                }}
              >
                {q.prompt}
              </div>

              {/* Q118: the scoring rule is stated WHERE the student answers,
                not in a help page they will not read.

                A SIBLING of the options rather than their first child, as
                drawn. Nested, it had to cancel the container's own top margin
                and then re-add its own bottom one, which left the first option
                8px further from the helper than the canvas puts it. */}
              {q.kind === "MULTI" && (
                <div
                  style={{
                    fontSize: 11.5,
                    color: "var(--txt4)",
                    marginTop: 6,
                  }}
                >
                  Choose all that apply · marks are awarded only for a fully
                  correct answer
                </div>
              )}

              {/* Only for a paper that has options. It used to render on every
                question, so a SHORT or an ESSAY carried an empty flex box and
                its 16px margin — pushing both written bodies down past where
                they are drawn, for a container with nothing in it. */}
              {choice && (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                    marginTop: q.kind === "MULTI" ? 12 : 16,
                  }}
                >
                  <>
                    {q.options.map((label, i) => {
                      const on =
                        q.kind === "MULTI"
                          ? Array.isArray(current) && current.includes(i)
                          : current === i

                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() => {
                            // Single-select replaces; multi-select toggles. Same
                            // row, different arithmetic.
                            const next: QuizAnswer =
                              q.kind === "MULTI"
                                ? toggle(
                                    Array.isArray(current) ? current : [],
                                    i
                                  )
                                : i

                            record(next)
                          }}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 11,
                            // The full accent, as drawn. --accent-brd is the
                            // faint version and on an --accent-soft fill the
                            // chosen row barely separated from the others.
                            border: `1px solid ${on ? "var(--accent)" : "var(--line-strong)"}`,
                            background: on
                              ? "var(--accent-soft)"
                              : "transparent",
                            borderRadius: 12,
                            padding: "12px 15px",
                            cursor: "pointer",
                            fontFamily: "inherit",
                            textAlign: "left",
                            width: "100%",
                          }}
                        >
                          {/* The only difference between the two choice bodies:
                            a round dot for one answer, a square with a tick
                            for several. The geometry is otherwise identical,
                            so the shape alone says how many to pick. */}
                          <div
                            style={{
                              width: 20,
                              height: 20,
                              borderRadius: q.kind === "MULTI" ? 5 : 999,
                              border: `1.5px solid ${on ? "var(--accent)" : "var(--line-strong)"}`,
                              background: on ? "var(--accent)" : "transparent",
                              flex: "0 0 20px",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                            }}
                          >
                            {q.kind === "MULTI" && on && (
                              <svg
                                width="12"
                                height="12"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="#fff"
                                strokeWidth={3}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              >
                                <path d="M20 6L9 17l-5-5" />
                              </svg>
                            )}
                          </div>
                          <div
                            style={{
                              fontSize: 13.5,
                              // Accent, as drawn — the chosen option's own
                              // text carries the choice, not just its ground.
                              color: on ? "var(--accent)" : "var(--txt2)",
                            }}
                          >
                            {label}
                          </div>
                        </button>
                      )
                    })}
                  </>
                </div>
              )}

              {/* Written answers. Both say who marks them, because "graded by
                your lecturer" is the difference between a blank box that
                scores itself and one that waits for somebody. */}
              {q.kind === "SHORT" && (
                <>
                  <div
                    style={{
                      fontSize: 11.5,
                      color: "var(--txt4)",
                      marginTop: 6,
                    }}
                  >
                    A word or a line · marked by your lecturer
                  </div>
                  <input
                    value={typeof current === "string" ? current : ""}
                    onChange={(e) => record(e.target.value)}
                    placeholder="Type your answer"
                    className="learn-mono"
                    style={{
                      width: "100%",
                      marginTop: 12,
                      background: "var(--panel)",
                      border: "1px solid var(--line-strong)",
                      borderRadius: 11,
                      padding: "12px 15px",
                      fontSize: 13.5,
                      color: "var(--txt)",
                      boxSizing: "border-box",
                    }}
                  />
                </>
              )}

              {q.kind === "ESSAY" && (
                <>
                  <div
                    style={{
                      fontSize: 11.5,
                      color: "var(--txt4)",
                      marginTop: 6,
                    }}
                  >
                    Write as much as the answer needs · marked by your lecturer
                  </div>
                  <textarea
                    value={typeof current === "string" ? current : ""}
                    onChange={(e) => record(e.target.value)}
                    placeholder="Type your answer"
                    rows={7}
                    style={{
                      width: "100%",
                      marginTop: 12,
                      background: "var(--panel)",
                      border: "1px solid var(--line-strong)",
                      borderRadius: 11,
                      padding: "12px 15px",
                      fontSize: 13.5,
                      lineHeight: 1.65,
                      color: "var(--txt)",
                      fontFamily: "inherit",
                      resize: "vertical",
                      boxSizing: "border-box",
                    }}
                  />
                  <div
                    className="learn-mono"
                    style={{
                      fontSize: 10.5,
                      color: "var(--txt4)",
                      marginTop: 6,
                      textAlign: "right",
                    }}
                  >
                    {words(current)}
                  </div>
                </>
              )}

              {/* Q120: the autosave signal. Quiet, mono, under whichever body
                the question uses — the reassurance the append-only log exists
                to give, said where the answer was just typed. */}
              <div
                className="learn-mono"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  marginTop: 12,
                  fontSize: 10.5,
                  color: "var(--txt4)",
                }}
              >
                <span
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 999,
                    background: "var(--good, #4A9C77)",
                  }}
                />
                {saving
                  ? "Saving…"
                  : "Saved · every answer is on the server as you give it"}
              </div>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                marginTop: 18,
                paddingTop: 16,
                borderTop: "1px solid var(--line)",
              }}
            >
              <button
                type="button"
                onClick={() => setIndex(Math.max(0, index - 1))}
                disabled={index === 0}
                style={{
                  border: "1px solid var(--line-strong)",
                  background: "transparent",
                  color: index === 0 ? "var(--txt4)" : "var(--txt2)",
                  fontSize: 12.5,
                  fontWeight: 500,
                  fontFamily: "inherit",
                  padding: "9px 16px",
                  borderRadius: 10,
                  cursor: index === 0 ? "default" : "pointer",
                }}
              >
                Previous
              </button>

              <button
                type="button"
                onClick={() => {
                  const on = !flags[index]
                  setFlags({ ...flags, [index]: on })
                  onFlag?.(index, on)
                }}
                style={{
                  fontSize: 12.5,
                  color: flags[index] === true ? "var(--warn)" : "var(--txt3)",
                  background: "transparent",
                  border: "none",
                  fontFamily: "inherit",
                  padding: "9px 10px",
                  cursor: "pointer",
                }}
              >
                {flags[index] === true ? "Unflag" : "Flag for review"}
              </button>

              <button
                type="button"
                onClick={() =>
                  index >= count - 1
                    ? setConfirming(true)
                    : setIndex(Math.min(count - 1, index + 1))
                }
                style={{
                  marginLeft: "auto",
                  background: "var(--accent)",
                  color: "#fff",
                  border: "none",
                  fontSize: 12.5,
                  fontWeight: 500,
                  fontFamily: "inherit",
                  padding: "9px 18px",
                  borderRadius: 10,
                  cursor: "pointer",
                }}
              >
                {index >= count - 1 ? "Review & submit" : "Next"}
              </button>
            </div>
          </div>
        </div>

        <div style={{ width: 260, flex: "0 0 260px" }}>
          <div
            style={{
              background: "var(--card)",
              borderRadius: 20,
              boxShadow: "var(--shadow-card)",
              padding: "16px 18px",
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 10 }}>
              Questions
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(6, 1fr)",
                gap: 6,
              }}
            >
              {questions.map((_, i) => {
                // The SAME test the count and the chips use. It was the loose
                // `!== undefined` here, so an essay typed into and then
                // emptied showed as answered in the nav while the confirm
                // counted it unanswered and listed it as a chip — the two
                // halves of one screen disagreeing about the same question.
                const answeredHere = isAnswered(answers[i])
                const isFlagged = flags[i] === true
                const isCurrent = i === index

                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setIndex(i)}
                    className="learn-mono"
                    style={{
                      textAlign: "center",
                      fontSize: 11.5,
                      fontWeight: 500,
                      padding: "8px 0",
                      borderRadius: 8,
                      cursor: "pointer",
                      // Three facts, three channels, so they stack instead of
                      // hiding each other. The FILL says answered. The BORDER
                      // says where you are, then what you flagged. A question
                      // both answered and flagged keeps its accent fill and
                      // takes a warn border — the previous single ladder let
                      // flagged win outright and threw the answered state away.
                      color: answeredHere
                        ? "#fff"
                        : isFlagged
                          ? "var(--warn)"
                          : "var(--txt3)",
                      background: answeredHere
                        ? "var(--accent)"
                        : isFlagged
                          ? "var(--warn-bg)"
                          : "transparent",
                      border: `1.5px solid ${
                        isCurrent
                          ? "var(--accent)"
                          : isFlagged
                            ? "var(--warn)"
                            : answeredHere
                              ? "var(--accent)"
                              : "var(--line-strong)"
                      }`,
                    }}
                  >
                    {i + 1}
                  </button>
                )
              })}
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 6,
                marginTop: 12,
                fontSize: 11,
                color: "var(--txt4)",
              }}
            >
              <Key background="var(--accent)">Answered</Key>
              <Key background="var(--warn-bg)" border="var(--warn)">
                Flagged for review
              </Key>
              <Key border="var(--line-strong)">Not answered</Key>
            </div>

            <button
              type="button"
              onClick={() => setConfirming(true)}
              disabled={answered === 0}
              style={{
                width: "100%",
                background:
                  answered === 0 ? "var(--line-strong)" : "var(--accent)",
                color: answered === 0 ? "var(--txt4)" : "#fff",
                border: "none",
                textAlign: "center",
                fontSize: 12.5,
                fontWeight: 500,
                fontFamily: "inherit",
                padding: "10px 0",
                borderRadius: 10,
                cursor: answered === 0 ? "default" : "pointer",
                marginTop: 14,
              }}
            >
              Submit attempt
            </button>

            {/* Said before it happens, not after. */}
            <div
              style={{
                fontSize: 11,
                color: "var(--txt4)",
                marginTop: 8,
                lineHeight: 1.5,
              }}
            >
              {answered} of {count} answered · unanswered questions score 0
              {untimed ? "" : " · the timer submits for you at 00:00"}
            </div>
          </div>
        </div>
      </div>

      {/* Q122 + Q123, one surface: the summary IS the confirm. A review screen
          and then a dialog asking the same question again is two beats where
          the ruling asks for one.

          The unanswered numbers are chips that JUMP. Telling somebody three
          questions are unanswered and leaving them to find which is a warning
          that costs more than it gives. */}
      {confirming && (
        <div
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
            role="dialog"
            aria-label="Submit this attempt?"
            onClick={(e) => e.stopPropagation()}
            // Defence in depth, and deliberately NOT claimed as bundle 65 #8
            // (README:1419): that ruling is about controls, and this is a
            // role="dialog" container with no tabIndex and no action of its
            // own. Nothing dismisses this confirm from the keyboard today —
            // the backdrop above carries onClick={() => setConfirming(false)}
            // and no key handler, and both controls in here are real
            // <button>s, so an Enter or a Space on "Submit" already arrives
            // as a bubbling click that the onClick above stops. The twin
            // costs nothing and keeps the guard honest if the backdrop ever
            // listens for keys. No preventDefault: a container must not
            // swallow the activation of the control inside it. Escape is left
            // out on purpose — it has to reach the document listener
            // useEscape installs, or the confirm stops closing on it.
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") e.stopPropagation()
            }}
            style={{
              width: 460,
              maxWidth: "calc(94vw / var(--zoom, 1))",
              background: "var(--surface-solid)",
              borderRadius: 20,
              boxShadow: "var(--shadow-pop)",
              padding: "26px 28px",
              color: "var(--txt)",
            }}
          >
            <div style={{ fontSize: 17, fontWeight: 600 }}>
              Submit this attempt?
            </div>
            <div
              style={{
                fontSize: 13,
                color: unanswered.length === 0 ? "var(--txt2)" : "var(--warn)",
                margin: "10px 0 4px",
                lineHeight: 1.6,
              }}
            >
              {/* The all-answered branch agrees with its count, like the
                branch below it already does. The canvas hard-codes "questions
                are" here — an oversight rather than a decision, since its very
                next line gets the same agreement right, and its seed paper has
                twelve questions so a one-question paper never showed it. A
                real one does: "All 1 questions are answered." */}
              {unanswered.length === 0
                ? `All ${count} question${count === 1 ? " is" : "s are"} answered. Submitting is final — you can't reopen the paper.`
                : `${unanswered.length} of ${count} question${unanswered.length === 1 ? " is" : "s are"} unanswered and will score 0. Submitting is final — you can't reopen the paper.`}
            </div>

            {unanswered.slice(0, 12).map((i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setConfirming(false)
                  setIndex(i)
                }}
                className="learn-mono"
                style={{
                  display: "inline-flex",
                  width: 30,
                  height: 30,
                  borderRadius: 9,
                  border: "1.5px solid var(--warn)",
                  background: "var(--warn-bg)",
                  color: "var(--warn)",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 11,
                  fontWeight: 600,
                  cursor: "pointer",
                  margin: "6px 6px 0 0",
                }}
              >
                {i + 1}
              </button>
            ))}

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
                  border: "none",
                  background: "transparent",
                  fontFamily: "inherit",
                }}
              >
                Keep working
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirming(false)
                  submit()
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
                Submit attempt
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

function Key({
  background,
  border,
  children,
}: {
  background?: string
  border?: string
  children: React.ReactNode
}) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
      <div
        style={{
          width: 10,
          height: 10,
          borderRadius: 3,
          background: background ?? "transparent",
          border: border === undefined ? undefined : `1.5px solid ${border}`,
        }}
      />
      {children}
    </div>
  )
}

/** Add or remove one option from a multi-select's ticks, keeping them ordered. */
function toggle(chosen: number[], option: number): number[] {
  return chosen.includes(option)
    ? chosen.filter((c) => c !== option)
    : [...chosen, option].sort((a, b) => a - b)
}

/**
 * "0 words", "1 word", "24 words".
 *
 * Live, under the essay box. It is not a limit and does not judge the answer —
 * it is the only feedback a long-form box gives that anything is being
 * recorded at all.
 */
function words(answer: QuizAnswer | undefined): string {
  const text = typeof answer === "string" ? answer.trim() : ""
  const count = text === "" ? 0 : text.split(/\s+/).length

  return `${count} ${count === 1 ? "word" : "words"}`
}
