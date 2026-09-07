import type { QuizQuestion } from "@/modules/learn/components/QuizRunner"
import type { WireAttempt, WireExamQuestion } from "@/services/examApi"

/**
 * Between the runner and the engine.
 *
 * The runner speaks POSITIONS — it keys answers by a question's index in the
 * array and an option's index in its list — and the engine speaks IDS. Neither
 * should learn the other's, and the conversion is the kind of thing that is
 * silently wrong until a student's answer is recorded against the wrong
 * question, so it lives here on its own and is tested.
 */

/**
 * The one input pattern the runner draws: a column of options, one selectable.
 *
 * Design's canvas has exactly that and nothing else — no textarea, no
 * checkboxes — so a paper containing a written or multi-select question cannot
 * be presented on this surface. That is a gap in the design rather than
 * something to improvise a control for, so the client asks this question and
 * declines to open what it cannot draw.
 */
export const RUNNER_CAN_DRAW = ["MCQ"] as const

export function runnerCanDraw(kinds: string[]): boolean {
  return (
    kinds.length > 0 && kinds.every((k) => RUNNER_CAN_DRAW.includes(k as "MCQ"))
  )
}

/** The paper, in the runner's shape. Order is the engine's `position`. */
export function toRunnerQuestions(attempt: WireAttempt): QuizQuestion[] {
  return ordered(attempt).map((q) => ({
    prompt: q.prompt,
    options: q.options.map((o) => o.body),
    points: q.points,
  }))
}

/**
 * The answers a resumed attempt comes back with, as the runner keys them.
 *
 * An option the paper no longer has is dropped rather than mapped to -1: a
 * question edited between attempts is not a reason to show a student a
 * selection that is not there.
 */
export function toRunnerAnswers(attempt: WireAttempt): Record<number, number> {
  const out: Record<number, number> = {}

  ordered(attempt).forEach((q, index) => {
    const chosen = attempt.answers[String(q.id)]

    if (chosen === undefined || chosen.length === 0) return

    const option = q.options.findIndex((o) => o.id === chosen[0])

    if (option !== -1) out[index] = option
  })

  return out
}

/** Which questions came back flagged, by their position in the runner. */
export function toRunnerFlags(attempt: WireAttempt): Record<number, boolean> {
  const out: Record<number, boolean> = {}

  ordered(attempt).forEach((q, index) => {
    if (attempt.flagged.includes(q.id)) out[index] = true
  })

  return out
}

/**
 * One answer, going the other way.
 *
 * Returns null rather than a guess when the position does not resolve — a step
 * the engine cannot key is better dropped than recorded against whichever
 * question happened to be at that index.
 */
export function toAnswerStep(
  attempt: WireAttempt,
  questionIndex: number,
  optionIndex: number
): { questionId: number; payload: number[] } | null {
  const q = ordered(attempt)[questionIndex]

  if (q === undefined) return null

  const option = q.options[optionIndex]

  if (option === undefined) return null

  return { questionId: q.id, payload: [option.id] }
}

/** The question at a runner position, for a flag step. */
export function questionIdAt(
  attempt: WireAttempt,
  index: number
): number | null {
  return ordered(attempt)[index]?.id ?? null
}

/**
 * Seconds left, from the SERVER's clock rather than the browser's.
 *
 * The difference between `expiresAt` and the `serverTime` that came with it —
 * so a student whose device clock is an hour fast gets the right countdown.
 * Null on an untimed paper, which the runner has no drawn state for; that is
 * reported, not invented.
 */
export function secondsLeft(attempt: WireAttempt): number | null {
  if (attempt.expiresAt === null) return null

  const expires = new Date(attempt.expiresAt).getTime()
  const server = new Date(attempt.serverTime).getTime()

  if (Number.isNaN(expires) || Number.isNaN(server)) return null

  return Math.max(0, Math.round((expires - server) / 1000))
}

function ordered(attempt: WireAttempt): WireExamQuestion[] {
  return [...attempt.questions].sort((a, b) => a.position - b.position)
}
