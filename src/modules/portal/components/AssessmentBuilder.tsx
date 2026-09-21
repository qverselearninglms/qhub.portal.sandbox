"use client"

import { useState } from "react"

import { Modal } from "@/modules/portal/components/Modal"
import {
  AVAILABILITY,
  OPEN_NOW,
  type Availability,
  type PickedDates,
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
 * A choice question with no correct option marked cannot auto-mark, so it is
 * flagged on its own card and counted in a warning — and that is as far as it
 * goes. It does NOT block the save (README Q24, IP:2593): the paper goes out
 * with that question carrying NO ANSWER KEY and its answers queue for the
 * lecturer to mark by hand, which is exactly what the warning says will
 * happen. A lecturer may key it later. Refusing the whole paper until every
 * key is in threw away the rest of an evening's typing to keep one question
 * tidy, and the server now accepts it too.
 *
 * Saving is two acts (README:1300-1301, IP:1787-1788). "Save as draft" files
 * the paper where students cannot see it and needs only the two things the
 * request is addressed with — a title and a course. "Save assessment"
 * publishes, and needs the window as well.
 *
 * The note beside the points chips changes per question type, because "tick
 * the correct option" and "marked by you" are different promises about what
 * happens after submission.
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
 * that promises an untimed paper "still closes at its deadline".
 */

const TYPES = ["Multiple choice", "Multi-select", "Short answer", "Essay"]

/** The timer chips, as the canvas draws them (IP:2595). */
export const TIMERS = ["None", "20m", "45m", "1h", "2h"]

/** The per-question points chips (IP:2586). */
export const POINTS = [2, 5, 10, 20]

/**
 * The label a draft's availability carries.
 *
 * `isDraftWindow` reads it, and reading it is how the request ends up with no
 * opening and no closing — which is the whole of what "not going out yet"
 * means on the wire.
 */
const DRAFT_WINDOW = "Draft"

/**
 * The note under the option boxes (IP:2585).
 *
 * It states what will happen to the answers, which is a different promise per
 * type and per whether a key has been ticked yet. "Auto-marked against your
 * model answer at grading time" used to sit under Short answer and was simply
 * untrue — nothing auto-marks prose (README:472-473), and a lecturer who
 * believed it would never look in the grading queue for those scripts.
 */
export function markNote(type: string, keys: number): string {
  const choice = type === "Multiple choice" || type === "Multi-select"

  if (!choice) return "Marked by you — lands in the grading queue"

  return keys === 0
    ? `Tick the correct option${
        type === "Multi-select" ? "s" : ""
      } — the system marks instantly against them`
    : `${keys} correct · auto-marks on submission`
}

/** The option box's placeholder: A, B, C, D (IP:2581). */
export function optionPlaceholder(index: number): string {
  return `Option ${String.fromCharCode(65 + index)}`
}

/**
 * The warning over the availability chips when a choice question has no key
 * (IP:2593).
 *
 * It names what happens instead of auto-marking, and says the save is still
 * the lecturer's to make. The copy it replaced ended "publishing is blocked
 * until every choice question can auto-mark", which stopped being true when
 * Q24 superseded the block.
 */
export function keyWarning(count: number): string {
  return `${count} choice question${
    count === 1 ? " has" : "s have"
  } no correct answer ticked — they cannot auto-mark and will queue for you instead. Tick the key on each, or save as-is knowingly.`
}

/**
 * The note under the timer chips (IP:2596).
 *
 * Three states, not two: "None" is a timer decision a lecturer has made, and
 * no chip pressed is one they have not. Collapsing them told somebody who had
 * not reached the question that their paper was untimed.
 */
export function timerNote(timer: string | null): string {
  if (timer === "None") {
    return "Untimed — students submit themselves; the paper still closes at its deadline"
  }

  if (timer !== null && timer !== "") {
    return "The clock is the server's · leaving and returning resumes the same attempt"
  }

  return "No timer picked yet — “None” is a legitimate choice for take-homes"
}

/**
 * What a paper needs before it can be published (IP:2566, README Q127).
 *
 * The canvas's `pubReady` — a title, a course, at least one question — plus
 * the window, because a published paper with no window is one students can sit
 * the moment it is saved. Notably NOT the answer keys: an unkeyed choice
 * question queues for manual marking rather than blocking the save (Q24).
 */
export function publishReady(
  title: string,
  course: string | null,
  questions: BuilderQuestion[],
  windowReady: boolean
): boolean {
  return (
    title.trim().length > 2 &&
    course !== null &&
    questions.length > 0 &&
    windowReady
  )
}

/**
 * What a draft needs (IP:2599).
 *
 * The canvas asks only for a title. A course as well, because the draft is
 * created against a course offering and there is no request to send without
 * one — not a second rule, the same one the canvas's chips already express.
 * No window and no questions: a draft is the paper as far as it has got.
 */
export function draftReady(title: string, course: string | null): boolean {
  return title.trim() !== "" && course !== null
}

/** The fields both save acts compose from. */
type Composing = {
  kind: "QUIZ" | "EXAM"
  title: string
  course: string
  dates: PickedDates
  timer: string | null
  questions: BuilderQuestion[]
}

/**
 * A draft and the notice it is announced with (IP:2599-2601).
 *
 * The window is the one part that is not simply carried over. A scheduled
 * paper's picked dates survive the save when they make a real window, so that
 * publishing it later does not start from an empty date control. "Open now"
 * opens at the moment of PUBLISHING, which a draft has not reached, so it
 * carries none — and neither does a chip whose dates are still half-picked.
 * Both fall back to the draft label, which is what tells the request to send
 * no window at all.
 */
export function draftPaper(
  fields: Composing & { window: string | null },
  now: Date = new Date()
): { paper: ComposedPaper; notice: string } {
  const scheduled = fields.window !== null && fields.window !== OPEN_NOW
  const title = fields.title.trim()
  const keeps = scheduled && pickedWindow(fields.dates, now) !== null

  return {
    paper: {
      kind: fields.kind,
      title,
      course: fields.course,
      window:
        keeps && fields.window !== null
          ? { label: fields.window, dates: fields.dates }
          : { label: DRAFT_WINDOW, dates: null },
      timer: fields.timer ?? "",
      questions: fields.questions,
      draft: true,
    },
    notice: `${title} saved as a draft — students cannot see it; publish when it's ready`,
  }
}

/**
 * A published paper and its notice (IP:2602-2606).
 *
 * The notice counts the questions that will queue for manual marking, because
 * that is the consequence of saving past the key warning and the moment to say
 * so is the moment it happens.
 */
export function publishedPaper(fields: Composing & { window: string }): {
  paper: ComposedPaper
  notice: string
} {
  const scheduled = fields.window !== OPEN_NOW
  const title = fields.title.trim()
  const noKey = fields.questions.filter(missingKey).length

  return {
    paper: {
      kind: fields.kind,
      title,
      course: fields.course,
      window: {
        label: fields.window,
        // A paper opening now carries its closing day and nothing else: an
        // opening left behind by a scheduled chip is not this paper's, and it
        // does not travel with it.
        dates: scheduled
          ? fields.dates
          : {
              opensDay: "",
              opensTime: null,
              closesDay: fields.dates.closesDay,
            },
      },
      timer: fields.timer ?? "",
      questions: fields.questions,
      draft: false,
    },
    notice: `${fields.kind} saved — “${title}” · ${fields.course} · ${
      noKey > 0
        ? `${noKey} question(s) will queue for manual marking`
        : "choice questions auto-mark"
    }`,
  }
}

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
   * Shown rather than swallowed, and in the server's own words: it names what
   * it would not take — a course that is no longer this lecturer's, a paper
   * with no questions, a window it will not accept. A refusal the lecturer
   * cannot see is a Save button that does nothing.
   *
   * A missing answer key is no longer one of them (Q24): the server takes an
   * unkeyed choice question and queues its answers for manual marking.
   */
  refusal?: string | null
}) {
  const [kind, setKind] = useState<"QUIZ" | "EXAM">("QUIZ")
  const [course, setCourse] = useState<string | null>(null)
  const [title, setTitle] = useState("")
  const [questions, setQuestions] =
    useState<BuilderQuestion[]>(initialQuestions)
  const [window, setWindow] = useState<string | null>(null)
  // Null until a chip is pressed: "None" is a decision, no chip is not one,
  // and the note under the chips says something different for each.
  const [timer, setTimer] = useState<string | null>(null)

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
  const ready = publishReady(title, course, questions, windowReady)
  const canDraft = draftReady(title, course)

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
                    placeholder={optionPlaceholder(i)}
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
            {markNote(qType, correctN)}
          </div>
          {POINTS.map((p) => (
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
              {keyWarning(noKey)}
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
                active={timer === t}
                onClick={() => setTimer(t)}
              />
            ))}
          </div>
          <div style={{ fontSize: 11, color: "var(--txt4)", marginTop: 6 }}>
            {timerNote(timer)}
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
        {/* Save as draft (IP:1787). Its own act, and the one that asks least:
            a draft is the paper as far as it has got, so it needs neither a
            window nor a question — only the title it is found by and the
            course it is filed under. Students cannot see it. */}
        <button
          type="button"
          disabled={!canDraft || saving}
          onClick={() => {
            if (!canDraft || saving) return

            const { paper, notice } = draftPaper({
              kind,
              title,
              course: course!,
              window,
              dates,
              timer,
              questions,
            })

            onSave(paper, notice)
          }}
          style={{
            marginLeft: "auto",
            border: "1px solid var(--line-strong)",
            color: "var(--txt2)",
            fontSize: 13,
            fontWeight: 500,
            padding: "11px 18px",
            borderRadius: 11,
            cursor: "pointer",
            background: "transparent",
            fontFamily: "inherit",
          }}
        >
          Save as draft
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

            // Every chip drawn is a way of going out; a draft is its own act
            // (README Q24) and its own button, so this one always publishes.
            const { paper, notice } = publishedPaper({
              kind,
              title,
              course: course!,
              window: window!,
              dates,
              timer,
              questions,
            })

            onSave(paper, notice)
          }}
          style={{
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
