"use client"

import { useState } from "react"

import { Modal } from "@/modules/portal/components/Modal"
import {
  AVAILABILITY,
  OPEN_NOW,
  type Availability,
  closeDays,
  openNowWindow,
  pickedWindow,
} from "@/modules/portal/data/authoring"
import {
  calDays,
  calLabel,
  monNext,
  monPrev,
} from "@/modules/portal/data/calendar"
import { liveTime, timeChips } from "@/modules/portal/data/live"
import { missingKey, type BuilderQuestion } from "@/modules/portal/seed"

/**
 * A composed paper, in the builder's own words.
 *
 * Deliberately not the server's shape and not the fixture row it used to
 * build: the builder collects what the canvas draws, and translating that into
 * requests is somebody else's job — one that is tested on its own.
 */
export type ComposedPaper = {
  kind: "QUIZ" | "EXAM"
  title: string
  /** The course CODE, as the picker shows it. */
  course: string
  /** The availability chip, with the days picked behind it — a scheduled
   * paper's opening and closing, an "Open now" paper's closing alone. */
  window: Availability
  timer: string
  questions: BuilderQuestion[]
  draft: boolean
}

/**
 * The assessment builder, lifted from the bundle 25 canvas.
 *
 * The rule the whole screen is built around: a choice question with no correct
 * option marked cannot auto-mark, so it is flagged on its own card, counted in
 * a warning, and blocks publishing outright. Discovering that after students
 * have sat the paper is the failure this prevents.
 *
 * The note beside the points chips changes per question type, because "tick
 * the one correct option" and "graded by hand" are different promises about
 * what happens after submission.
 *
 * "Exam week" and "Pick dates" open the Q25 date control (README Q127, Q24:
 * the same component as the live-class and discussion composers) — the day
 * and WAT time the paper opens, and the day it closes — and a scheduled paper
 * cannot be saved until those make a real window. Without them it would go
 * out with no window, which is open from now.
 *
 * Every chip carries a closing day, "Open now" included: that one opens at the
 * moment of saving, and without a deadline the paper would stay sittable for
 * ever — nothing closes a published paper afterwards — against a timer note
 * that says the attempt stays open "until the availability window closes".
 */

const TYPES = ["Multiple choice", "Multi-select", "Short answer", "Essay"]
const TIMERS = ["None", "30 min", "1h", "2h", "3h"]

export function AssessmentBuilder({
  courses,
  initialQuestions,
  onClose,
  onSave,
  saving = false,
  refusal = null,
}: {
  courses: string[]
  /** Questions carried in from an OCR pass. */
  initialQuestions: BuilderQuestion[]
  onClose: () => void
  /**
   * Hands the composed paper up to be saved. The caller talks to the server —
   * the builder's job is the paper, not the request.
   */
  onSave: (paper: ComposedPaper, notice: string) => void
  /** A save is in flight; the control says so rather than looking ignored. */
  saving?: boolean
  /**
   * Why the server refused, in its words.
   *
   * Shown rather than swallowed: the server gates publishing on every question
   * having an answer key, and it names the questions. A refusal the lecturer
   * cannot see is a Save button that does nothing.
   */
  refusal?: string | null
}) {
  const [kind, setKind] = useState<"QUIZ" | "EXAM">("QUIZ")
  const [course, setCourse] = useState<string | null>(null)
  const [title, setTitle] = useState("")
  const [questions, setQuestions] =
    useState<BuilderQuestion[]>(initialQuestions)
  const [window, setWindow] = useState<string | null>(null)
  const [timer, setTimer] = useState("")

  // The date control behind "Exam week" and "Pick dates". Days are "" until
  // picked, as the Q25 engine holds them; months count from the current one.
  const [opensDay, setOpensDay] = useState("")
  const [opensMon, setOpensMon] = useState(0)
  const [opensTime, setOpensTime] = useState<string | null>(null)
  const [closesDay, setClosesDay] = useState("")
  const [closesMon, setClosesMon] = useState(0)

  // The question being composed.
  const [qType, setQType] = useState("Multiple choice")
  const [qPrompt, setQPrompt] = useState("")
  const [qOpts, setQOpts] = useState(["", "", "", ""])
  const [qCorrect, setQCorrect] = useState<Record<number, boolean>>({})
  const [qPts, setQPts] = useState(2)

  const choice = qType === "Multiple choice" || qType === "Multi-select"
  const optsFilled = qOpts.filter((o) => o.trim() !== "").length
  const correctN = Object.values(qCorrect).filter(Boolean).length
  const qReady =
    qPrompt.trim().length > 3 && (!choice || (optsFilled >= 2 && correctN >= 1))

  const noKey = questions.filter(missingKey).length
  const total = questions.reduce((a, q) => a + q.pts, 0)
  const scheduled = window !== null && window !== OPEN_NOW
  const dates = { opensDay, opensTime, closesDay }
  // Whichever chip is pressed, the picked days have to make a real window
  // before this paper can go out: the opening and the closing for a scheduled
  // one, the closing alone for "Open now", which opens as it is saved.
  const windowReady =
    window !== null &&
    (scheduled
      ? pickedWindow(dates) !== null
      : openNowWindow(closesDay) !== null)
  const ready =
    title.trim().length > 2 &&
    course !== null &&
    questions.length > 0 &&
    windowReady &&
    noKey === 0

  const addQuestion = () => {
    if (!qReady) return

    // The answer key is re-keyed against the options actually kept.
    //
    // `qCorrect` is recorded against the index in the four-slot composer, and
    // the blanks are dropped on the way in — so storing the map as it stands
    // beside a filtered list points every answer at whatever slid up into its
    // place. Leave the first box empty, mark the second option, and the stored
    // question says the THIRD one is right. Nothing read this data until now,
    // which is why it has been able to sit here; an exam that marks the wrong
    // answer correct is not a thing to find out afterwards.
    const kept = choice
      ? qOpts
          .map((body, index) => ({ body, isCorrect: qCorrect[index] === true }))
          .filter((o) => o.body.trim() !== "")
      : []

    setQuestions((all) => [
      ...all,
      {
        type: qType,
        prompt: qPrompt.trim(),
        pts: qPts,
        opts: kept.map((o) => o.body),
        correct: Object.fromEntries(
          kept.map((o, index) => [index, o.isCorrect])
        ),
      },
    ])
    setQPrompt("")
    setQOpts(["", "", "", ""])
    setQCorrect({})
  }

  return (
    <Modal onClose={onClose} width={760} label="Assessment builder">
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div style={{ fontSize: 17, fontWeight: 600 }}>Assessment builder</div>
        <div
          className="portal-mono"
          style={{
            marginLeft: "auto",
            fontSize: 11.5,
            color: "var(--txt3)",
          }}
        >
          {questions.length} questions · {total} pts total
        </div>
      </div>
      <div
        style={{
          fontSize: 12.5,
          color: "var(--txt3)",
          margin: "4px 0 16px",
        }}
      >
        Choice questions auto-mark on submission · short answers and essays
        queue for you.
      </div>

      <div
        style={{
          display: "flex",
          gap: 10,
          marginBottom: 12,
          alignItems: "center",
        }}
      >
        {(["QUIZ", "EXAM"] as const).map((k) => (
          <Chip
            key={k}
            label={k}
            mono
            active={kind === k}
            onClick={() => setKind(k)}
          />
        ))}
        <div
          style={{ width: 1, height: 20, background: "var(--line-strong)" }}
        />
        {courses.map((c) => (
          <Chip
            key={c}
            label={c}
            mono
            active={course === c}
            onClick={() => setCourse(c)}
          />
        ))}
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Title — e.g. Week 6 quiz, trees"
          style={{
            flex: 1,
            minWidth: 0,
            background: "var(--panel)",
            border: "1px solid var(--line-strong)",
            borderRadius: 10,
            padding: "9px 13px",
            fontSize: 13,
            color: "var(--txt)",
            fontFamily: "inherit",
            outline: "none",
          }}
        />
      </div>

      {questions.length === 0 && (
        <div
          style={{
            border: "1.5px dashed var(--line-strong)",
            borderRadius: 13,
            padding: 16,
            textAlign: "center",
            fontSize: 12.5,
            color: "var(--txt4)",
            marginBottom: 14,
          }}
        >
          No questions yet — build them below, or bring them in through the OCR
          upload.
        </div>
      )}

      {questions.map((q, i) => (
        <div
          key={i}
          style={{
            border: "1px solid var(--line)",
            borderRadius: 12,
            padding: "12px 14px",
            marginBottom: 8,
          }}
        >
          <div style={{ display: "flex", alignItems: "baseline", gap: 9 }}>
            <div
              className="portal-mono"
              style={{ fontSize: 11, color: "var(--txt4)" }}
            >
              {i + 1}.
            </div>
            <span
              className="portal-mono"
              style={{
                fontSize: 9.5,
                letterSpacing: ".06em",
                padding: "2px 8px",
                borderRadius: 999,
                color: "var(--txt3)",
                background: "var(--panel)",
              }}
            >
              {q.type}
            </span>
            {missingKey(q) && (
              <span
                className="portal-mono"
                style={{
                  fontSize: 9,
                  letterSpacing: ".06em",
                  padding: "2px 8px",
                  borderRadius: 999,
                  color: "var(--neg)",
                  background: "var(--neg-bg)",
                  whiteSpace: "nowrap",
                }}
              >
                NO ANSWER KEY — WON&apos;T AUTO-MARK
              </span>
            )}
            <div style={{ fontSize: 13, fontWeight: 500, flex: 1 }}>
              {q.prompt}
            </div>
            <div
              style={{
                fontSize: 11.5,
                color: "var(--txt4)",
                whiteSpace: "nowrap",
              }}
            >
              {q.pts} pts
            </div>
            <button
              type="button"
              aria-label={`Remove question ${i + 1}`}
              onClick={() =>
                setQuestions((all) => all.filter((_, j) => j !== i))
              }
              style={{
                fontSize: 12,
                color: "var(--txt3)",
                cursor: "pointer",
                padding: "2px 6px",
                border: "none",
                background: "transparent",
                fontFamily: "inherit",
              }}
            >
              ✕
            </button>
          </div>

          {q.opts.length > 0 && (
            <div
              style={{
                display: "flex",
                gap: 8,
                flexWrap: "wrap",
                marginTop: 8,
              }}
            >
              {q.opts.map((o, j) => {
                const on = q.correct[j] === true

                return (
                  <button
                    key={j}
                    type="button"
                    title="Click to mark correct"
                    onClick={() =>
                      setQuestions((all) =>
                        all.map((q2, i2) =>
                          i2 !== i
                            ? q2
                            : {
                                ...q2,
                                // A single-answer question can only have one
                                // key, so marking replaces rather than adds.
                                correct:
                                  q2.type === "Multiple choice"
                                    ? { [j]: true }
                                    : { ...q2.correct, [j]: !q2.correct[j] },
                              }
                        )
                      )
                    }
                    style={{
                      fontSize: 11.5,
                      color: on ? "var(--accent)" : "var(--txt3)",
                      border: "1px solid var(--line)",
                      borderRadius: 8,
                      padding: "4px 10px",
                      cursor: "pointer",
                      background: "transparent",
                      fontFamily: "inherit",
                    }}
                  >
                    {on ? "✓ " : ""}
                    {o}
                  </button>
                )
              })}
            </div>
          )}
        </div>
      ))}

      <div
        style={{
          background: "var(--panel)",
          borderRadius: 14,
          padding: "16px 18px",
          margin: "14px 0",
        }}
      >
        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 10 }}>
          Add a question
        </div>

        <div
          style={{
            display: "flex",
            gap: 6,
            flexWrap: "wrap",
            marginBottom: 10,
          }}
        >
          {TYPES.map((t) => (
            <Chip
              key={t}
              label={t}
              active={qType === t}
              onClick={() => {
                setQType(t)
                setQCorrect({})
              }}
            />
          ))}
        </div>

        <input
          value={qPrompt}
          onChange={(e) => setQPrompt(e.target.value)}
          placeholder="The question, exactly as students read it"
          style={{
            width: "100%",
            boxSizing: "border-box",
            background: "var(--surface-solid)",
            border: "1px solid var(--line-strong)",
            borderRadius: 10,
            padding: "10px 13px",
            fontSize: 13,
            color: "var(--txt)",
            fontFamily: "inherit",
            outline: "none",
            marginBottom: 10,
          }}
        />

        {choice && (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 8,
              marginBottom: 8,
            }}
          >
            {qOpts.map((o, i) => {
              const on = qCorrect[i] === true

              return (
                <div
                  key={i}
                  style={{ display: "flex", gap: 8, alignItems: "center" }}
                >
                  <button
                    type="button"
                    title="Mark correct"
                    aria-label={`Mark option ${i + 1} correct`}
                    onClick={() =>
                      setQCorrect((c) =>
                        qType === "Multiple choice"
                          ? { [i]: c[i] !== true }
                          : { ...c, [i]: c[i] !== true }
                      )
                    }
                    style={{
                      width: 24,
                      height: 24,
                      flex: "0 0 24px",
                      borderRadius: 7,
                      border: `1.5px solid ${
                        on ? "var(--accent)" : "var(--line-strong)"
                      }`,
                      background: on ? "var(--accent-soft)" : "transparent",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      padding: 0,
                    }}
                  >
                    {on && (
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="var(--accent)"
                        strokeWidth={2.6}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M4 12.5l5 5L20 7" />
                      </svg>
                    )}
                  </button>
                  <input
                    value={o}
                    onChange={(e) =>
                      setQOpts((all) =>
                        all.map((x, j) => (j === i ? e.target.value : x))
                      )
                    }
                    placeholder={`Option ${i + 1}`}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      background: "var(--surface-solid)",
                      border: "1px solid var(--line-strong)",
                      borderRadius: 9,
                      padding: "8px 12px",
                      fontSize: 12.5,
                      color: "var(--txt)",
                      fontFamily: "inherit",
                      outline: "none",
                    }}
                  />
                </div>
              )
            })}
          </div>
        )}

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{ fontSize: 11.5, color: "var(--txt4)", flex: 1 }}>
            {qType === "Multiple choice"
              ? "Tick the one correct option"
              : qType === "Multi-select"
                ? "Tick every correct option"
                : qType === "Essay"
                  ? "Graded by hand — lands in your grading queue"
                  : "Auto-marked against your model answer at grading time"}
          </div>
          {[2, 5, 10, 15].map((p) => (
            <Chip
              key={p}
              label={`${p} pts`}
              small
              active={qPts === p}
              onClick={() => setQPts(p)}
            />
          ))}
          <button
            type="button"
            disabled={!qReady}
            onClick={addQuestion}
            style={{
              background: qReady ? "var(--accent)" : "var(--line-strong)",
              color: qReady ? "#fff" : "var(--txt4)",
              fontSize: 12.5,
              fontWeight: 500,
              padding: "9px 16px",
              borderRadius: 10,
              cursor: qReady ? "pointer" : "default",
              border: "none",
              fontFamily: "inherit",
              whiteSpace: "nowrap",
            }}
          >
            Add question
          </button>
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 16,
          marginBottom: 16,
        }}
      >
        <div>
          {noKey > 0 && (
            <div
              style={{
                display: "flex",
                gap: 10,
                background: "var(--neg-bg)",
                border: "1px solid var(--line-strong)",
                borderRadius: 11,
                padding: "10px 14px",
                fontSize: 12,
                color: "var(--txt2)",
                marginBottom: 14,
              }}
            >
              {noKey} choice question{noKey > 1 ? "s" : ""} without a marked
              correct answer — click the correct option on each card; publishing
              is blocked until every choice question can auto-mark.
            </div>
          )}
          <Label>Availability</Label>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {AVAILABILITY.map((w) => (
              <Chip
                key={w}
                label={w}
                active={window === w}
                onClick={() => setWindow(w)}
              />
            ))}
          </div>
        </div>

        <div>
          <Label>Timer — optional</Label>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {TIMERS.map((t) => (
              <Chip
                key={t}
                label={t}
                mono
                active={(timer === "" ? "None" : timer) === t}
                onClick={() => setTimer(t === "None" ? "" : t)}
              />
            ))}
          </div>
          <div style={{ fontSize: 11, color: "var(--txt4)", marginTop: 6 }}>
            {timer === ""
              ? "No limit — the attempt stays open until the availability window closes"
              : `Hard limit — the attempt auto-submits at ${timer}; students see a countdown from the moment they open it`}
          </div>
        </div>
      </div>

      {window !== null && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1.2fr 1fr 1.2fr",
            gap: 16,
            marginBottom: 16,
          }}
        >
          {scheduled && (
            <>
              {/* The opening: the live-class control (IP:1618-1642). */}
              <div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "baseline",
                    marginBottom: 8,
                  }}
                >
                  <div style={{ fontSize: 12, color: "var(--txt3)" }}>Date</div>
                  <div
                    style={{
                      marginLeft: "auto",
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setOpensMon((m) => monPrev(m))}
                      style={MON_NAV}
                    >
                      ‹
                    </button>
                    <div
                      className="portal-mono"
                      style={{
                        fontSize: 11,
                        color: "var(--txt4)",
                        minWidth: 110,
                        textAlign: "center",
                      }}
                    >
                      {calLabel(opensMon)}
                    </div>
                    <button
                      type="button"
                      onClick={() => setOpensMon((m) => monNext(m))}
                      style={MON_NAV}
                    >
                      ›
                    </button>
                  </div>
                </div>

                <div
                  className="portal-mono"
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(7, 1fr)",
                    gap: 2,
                    fontSize: 9.5,
                    color: "var(--txt4)",
                    textAlign: "center",
                    marginBottom: 4,
                  }}
                >
                  {WEEKDAYS.map((d) => (
                    <div key={d}>{d}</div>
                  ))}
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(7, 1fr)",
                    gap: 2,
                  }}
                >
                  {calDays(opensMon, opensDay, (iso) => {
                    setOpensDay(iso)
                    // An hour already gone by on the newly picked day is dropped,
                    // and a closing day now before the opening is let go.
                    setOpensTime((t) => liveTime(iso, t))
                    setClosesDay((c) => (c !== "" && c < iso ? "" : c))
                  }).map((d, i) =>
                    d.n === "" ? (
                      <div key={`pad${i}`} />
                    ) : (
                      <button
                        key={d.n}
                        type="button"
                        onClick={d.onClick}
                        style={{
                          textAlign: "center",
                          fontSize: 11.5,
                          fontWeight: d.weight,
                          padding: "6px 0",
                          borderRadius: 7,
                          cursor: d.cursor,
                          color: d.color,
                          background: d.bg,
                          border: "none",
                          fontFamily: "inherit",
                        }}
                      >
                        {d.n}
                      </button>
                    )
                  )}
                </div>
              </div>

              <div>
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--txt3)",
                    marginBottom: 8,
                  }}
                >
                  Time · WAT
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 6,
                  }}
                >
                  {timeChips(opensDay, opensTime, (t) => setOpensTime(t)).map(
                    (c) => (
                      <button
                        key={c.label}
                        type="button"
                        disabled={c.disabled}
                        onClick={c.onClick}
                        className="portal-mono"
                        style={{
                          fontSize: 11.5,
                          fontWeight: 500,
                          padding: "8px 0",
                          textAlign: "center",
                          borderRadius: 9,
                          cursor: c.cursor,
                          color: c.color,
                          background: c.bg,
                          border: `1px solid ${c.brd}`,
                          fontFamily: "inherit",
                        }}
                      >
                        {c.label}
                      </button>
                    )
                  )}
                </div>
              </div>
            </>
          )}

          {/* The closing: the discussion control (IP:1671-1684). Every chip
              carries one — an "Open now" paper opens as it is saved and still
              closes at the end of the day picked here, so it is the only
              block a paper opening now needs. */}
          <div>
            <div
              style={{
                display: "flex",
                alignItems: "baseline",
                marginBottom: 6,
              }}
            >
              <div style={{ fontSize: 12, color: "var(--txt3)" }}>
                Closes on
              </div>
              <div
                style={{
                  marginLeft: "auto",
                  display: "flex",
                  alignItems: "center",
                  gap: 7,
                }}
              >
                <button
                  type="button"
                  onClick={() => setClosesMon((m) => monPrev(m))}
                  style={MON_NAV}
                >
                  ‹
                </button>
                <div
                  className="portal-mono"
                  style={{
                    fontSize: 10,
                    color: "var(--txt4)",
                    minWidth: 100,
                    textAlign: "center",
                  }}
                >
                  {calLabel(closesMon)}
                </div>
                <button
                  type="button"
                  onClick={() => setClosesMon((m) => monNext(m))}
                  style={MON_NAV}
                >
                  ›
                </button>
              </div>
            </div>

            <div
              className="portal-mono"
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(7, 1fr)",
                gap: 2,
                fontSize: 9.5,
                color: "var(--txt4)",
                textAlign: "center",
                marginBottom: 4,
              }}
            >
              {WEEKDAYS.map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(7, 1fr)",
                gap: 2,
              }}
            >
              {closeDays(
                closesMon,
                closesDay,
                scheduled ? opensDay : "",
                (iso) => setClosesDay(iso)
              ).map((d, i) =>
                d.n === "" ? (
                  <div key={`pad${i}`} />
                ) : (
                  <button
                    key={d.n}
                    type="button"
                    onClick={d.onClick}
                    style={{
                      textAlign: "center",
                      fontSize: 11,
                      fontWeight: d.weight,
                      padding: "5px 0",
                      borderRadius: 6,
                      cursor: d.cursor,
                      color: d.color,
                      background: d.bg,
                      border: "none",
                      fontFamily: "inherit",
                    }}
                  >
                    {d.n}
                  </button>
                )
              )}
            </div>
          </div>
        </div>
      )}

      {refusal !== null && (
        <div
          role="alert"
          style={{
            marginBottom: 12,
            padding: "12px 16px",
            borderRadius: 11,
            background: "var(--neg-bg)",
            color: "var(--neg)",
            fontSize: 12.5,
            lineHeight: 1.55,
          }}
        >
          {refusal}
        </div>
      )}

      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <button
          type="button"
          onClick={onClose}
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
          Cancel
        </button>
        <button
          type="button"
          disabled={!ready || saving}
          onClick={() => {
            if (!ready || saving) return

            // The hour can pass while the builder sits open; it is dropped
            // like one passed over by picking today, and Save waits for a
            // live one rather than publishing a paper that is already open.
            if (scheduled && liveTime(opensDay, opensTime) === null) {
              setOpensTime(null)
              return
            }

            // The closing day can pass the same way, and a paper opening now
            // cannot close on a day already behind us.
            if (!scheduled && openNowWindow(closesDay) === null) {
              setClosesDay("")
              return
            }

            // Every chip drawn is a way of going out. A draft is its own act
            // (README Q24), not a window.
            const draft = false
            onSave(
              {
                kind,
                title: title.trim(),
                course: course!,
                window: {
                  label: window!,
                  // A paper opening now carries its closing day and nothing
                  // else: an opening left behind by a scheduled chip is not
                  // this paper's, and it does not travel with it.
                  dates: scheduled
                    ? dates
                    : { opensDay: "", opensTime: null, closesDay },
                },
                timer,
                questions,
                draft,
              },
              `${kind} “${title.trim()}” ${
                draft ? "saved as draft" : `published — ${window}`
              } on ${course}`
            )
          }}
          style={{
            marginLeft: "auto",
            background:
              ready && !saving ? "var(--accent)" : "var(--line-strong)",
            color: ready && !saving ? "#fff" : "var(--txt4)",
            fontSize: 13,
            fontWeight: 500,
            padding: "11px 20px",
            borderRadius: 11,
            cursor: ready && !saving ? "pointer" : "default",
            border: "none",
            fontFamily: "inherit",
          }}
        >
          {saving ? "Saving…" : "Save assessment"}
        </button>
      </div>
    </Modal>
  )
}

function Chip({
  label,
  active,
  onClick,
  mono,
  small,
}: {
  label: string
  active: boolean
  onClick: () => void
  mono?: boolean
  small?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={mono === true ? "portal-mono" : undefined}
      style={{
        fontSize: small === true ? 11.5 : mono === true ? 11.5 : 12,
        fontWeight: 500,
        padding: small === true ? "6px 11px" : "7px 12px",
        borderRadius: small === true ? 8 : 9,
        cursor: "pointer",
        color: active ? "var(--accent)" : "var(--txt2)",
        background: active ? "var(--accent-soft)" : "transparent",
        border: `1px solid ${
          active ? "var(--accent-brd)" : "var(--line-strong)"
        }`,
        fontFamily: "inherit",
        whiteSpace: "nowrap",
      }}
    >
      {label}
    </button>
  )
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ fontSize: 12, color: "var(--txt3)", marginBottom: 6 }}>
      {children}
    </div>
  )
}

/** The Monday-first header over both grids (IP:1629). */
const WEEKDAYS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"]

/** ‹ and › either side of the month (IP:1623, IP:1625). */
const MON_NAV: React.CSSProperties = {
  cursor: "pointer",
  color: "var(--txt3)",
  padding: "0 4px",
  border: "none",
  background: "transparent",
  // The canvas's glyphs are divs and inherit the row's type; a button does
  // not unless told to.
  font: "inherit",
}
