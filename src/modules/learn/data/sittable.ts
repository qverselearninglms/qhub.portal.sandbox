import type { Assessment } from "@/modules/learn/components/Assessments"
import { UNMEASURED } from "@/modules/learn/data/assessments"
import { runnerCanDraw } from "@/modules/learn/data/exam"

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
  questionKinds: string[]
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
    // Marks come from the register, which nothing in this list reads. An em
    // dash, and not a zero: unmarked is not nought.
    mark: UNMEASURED,
    marked: false,
    cta: startable(row) ? "Start" : undefined,
  }
}

/**
 * Can this paper be started from here?
 *
 * Three separate reasons it might not be, and only the first is about the
 * student.
 *
 * The server says the window is shut or the attempts are used up. Or the paper
 * needs an input the runner has no drawn control for. Or it is UNTIMED — and
 * that last one is not a preference: the runner's countdown is seeded from a
 * required `seconds` prop and auto-submits when it reaches zero, so an untimed
 * paper would arrive as zero and submit itself blank a quarter of a second
 * after the student opened it. Design has drawn no runner without a countdown,
 * so there is nothing to render instead and nothing to improvise.
 *
 * The row is shown either way — a paper you sat, or missed, or cannot sit here
 * still belongs on the list — but the button is not offered, which is the
 * canvas's own way of saying a row is visible and not actionable.
 */
export function startable(row: WireSittable): boolean {
  return (
    row.open &&
    runnerCanDraw(row.questionKinds) &&
    row.timeLimitSeconds !== null &&
    row.timeLimitSeconds > 0
  )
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
