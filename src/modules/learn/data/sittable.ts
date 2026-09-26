import type { Assessment } from "@/modules/learn/components/Assessments"
import { runnerCanDraw } from "@/modules/learn/data/exam"

/** Not yet measured. Never a number, and never a zero. */
export const UNMEASURED = "—"

/** A paper authored in QHub, as the student's list is told about it. */
export type WireSittable = {
  id: number
  kind: "QUIZ" | "EXAM"
  title: string
  courseCode: string | null
  opensAt: string | null
  closesAt: string | null
  timeLimitSeconds: number | null
  questionCount: number
  totalPoints: number
  attemptsUsed: number
  maxAttempts: number | null
  attemptsRemaining: number | null
  /** Whether it can be sat right now — the server's answer, not a reading. */
  open: boolean
  /**
   * An attempt already under way, or null.
   *
   * A different question from `open`: on a one-attempt paper `open` is false
   * PRECISELY because this is set. The attempt used to live only in the
   * browser, so a reload during an exam locked the student out of it.
   */
  inProgressAttemptId: number | null
  questionKinds: string[]
  /**
   * The student's own result on this paper (Q128).
   *
   * NONE nothing sat. AWAITING sat, and a person has not marked it. RELEASED
   * marked and released to them. Three states rather than a score plus a
   * nullable flag, because "no score yet" means two different things to a
   * student and only one of them is worth waiting for.
   */
  outcomeState: "NONE" | "AWAITING" | "RELEASED"
  /** The best released attempt's total. Null unless RELEASED — never a zero. */
  outcomeScore: number | null
}

/**
 * A paper the student may sit, as the assessments row draws it.
 *
 * Q104 took the EXAM pill off "until a source exists", and said the mechanism
 * by which it returns: drive `kind` off the row. A source exists now — papers
 * authored in QHub carry QUIZ or EXAM — so the kind is the row's own, and an
 * EXAM says EXAM.
 */
export function toSittableRow(row: WireSittable): Assessment {
  return {
    kind: row.kind,
    title: row.title,
    meta: meta(row),
    attempts: attempts(row),
    mark: mark(row),
    markTone: markTone(row),
    badge: badge(row),
    // "Start attempt" / "Resume attempt", as drawn. The noun matters: a paper
    // is sat in countable goes, and the attempts line beside this one is
    // counting them.
    cta: resumable(row)
      ? "Resume attempt"
      : startable(row)
        ? "Start attempt"
        : undefined,
    paperId: row.id,
    resumeAttemptId: resumable(row)
      ? (row.inProgressAttemptId ?? undefined)
      : undefined,
  }
}

/**
 * Whether the student can go back into an attempt they are already in.
 *
 * Gated on the runner being able to draw the paper for the same reason
 * `startable` is: a paper the runner cannot present must not offer a way in,
 * resumed or not.
 */
export function resumable(row: WireSittable): boolean {
  return row.inProgressAttemptId !== null && runnerCanDraw(row.questionKinds)
}

/**
 * The mark, in the three forms the canvas draws it.
 *
 * Q128 put an attempt's result on the paper's own row. Before it, this was an
 * em dash always — the mark lived in the registry's Grades tab, which is a
 * different fact and never carried it.
 *
 * "submitted" rather than a number for an unmarked attempt: the student did
 * the work and a zero would say they got nothing for it. Still not a number,
 * still not a claim about a script nobody has read.
 */
function mark(row: WireSittable): string {
  if (row.outcomeState === "AWAITING") return "submitted"

  if (row.outcomeState === "RELEASED" && row.outcomeScore !== null) {
    return `${trim(row.outcomeScore)}/${trim(row.totalPoints)} · ${percent(row)}%`
  }

  return UNMEASURED
}

function markTone(row: WireSittable): Assessment["markTone"] {
  if (row.outcomeState === "AWAITING") return "submitted"

  return row.outcomeState === "RELEASED" && row.outcomeScore !== null
    ? "marked"
    : "none"
}

/**
 * The state pill on the right of the row.
 *
 * AWAITING GRADING is warm rather than accent because it is a wait, and the
 * student is being told to expect something rather than shown a result. It is
 * drawn even on a paper they can sit again: the attempt they already gave is
 * still owed a mark.
 *
 * No pill at all before an attempt exists — the row's CTA already says what
 * there is to do, and a badge saying so twice is furniture.
 */
function badge(row: WireSittable): Assessment["badge"] {
  // An attempt in progress outranks any outcome beside it: what the student
  // needs to see is that a clock is running, not what a previous go scored.
  if (resumable(row)) {
    return { text: "IN PROGRESS · clock running", tone: "accent" }
  }

  if (row.outcomeState === "AWAITING") {
    return { text: "AWAITING GRADING", tone: "warn" }
  }

  return row.outcomeState === "RELEASED" && row.outcomeScore !== null
    ? { text: "GRADED", tone: "accent" }
    : undefined
}

/**
 * The percentage beside the score.
 *
 * A paper worth nothing cannot produce one — dividing by it would render
 * "NaN%" or "Infinity%" on a student's row. Zero is the honest answer to
 * "what fraction of nothing did they earn", and the score beside it still
 * states what actually happened.
 */
function percent(row: WireSittable): string {
  if (row.totalPoints <= 0 || row.outcomeScore === null) return "0"

  return String(Math.round((row.outcomeScore / row.totalPoints) * 100))
}

/**
 * Can this paper be started from here?
 *
 * Just the server's answer now: the window is open and there are attempts
 * left. Q117 gave the runner all four bodies and Q124 gave it an untimed
 * state, so there is no longer a paper it cannot present — the two client-side
 * refusals this used to carry are both gone.
 *
 * The row is still shown when it cannot be started. A paper you sat, or
 * missed, belongs on the list; it simply carries no button, which is the
 * canvas's own way of saying a row is visible and not actionable.
 */
export function startable(row: WireSittable): boolean {
  return row.open && runnerCanDraw(row.questionKinds)
}

/** "CSC 201 · 12 questions · 24 pts · 30 min" — parts drop with their separators. */
export function meta(row: WireSittable): string {
  return [
    row.courseCode ?? "",
    row.questionCount === 1 ? "1 question" : `${row.questionCount} questions`,
    `${trim(row.totalPoints)} pts`,
    duration(row.timeLimitSeconds),
  ]
    .filter((part) => part !== "")
    .join(" · ")
}

/**
 * "0 of 1 attempts", "1 of 2 attempts used · best kept" — the canvas's forms.
 *
 * Absent entirely where attempts are unlimited: Q104 ruled the line drops when
 * nothing counts attempts, because absence is true and a zeroed counter is not.
 */
export function attempts(row: WireSittable): string | undefined {
  if (row.maxAttempts === null) return undefined

  if (row.attemptsUsed === 0) {
    return `0 of ${row.maxAttempts} attempts`
  }

  return row.maxAttempts > 1
    ? `${row.attemptsUsed} of ${row.maxAttempts} attempts used · best kept`
    : `${row.attemptsUsed} of ${row.maxAttempts} attempts used`
}

function duration(seconds: number | null): string {
  if (seconds === null || seconds <= 0) return ""

  const minutes = Math.round(seconds / 60)

  return minutes % 60 === 0 && minutes >= 60
    ? `${minutes / 60}h`
    : `${minutes} min`
}

function trim(n: number): string {
  return String(Number(n.toFixed(2)))
}
