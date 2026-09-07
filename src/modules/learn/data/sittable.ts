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
