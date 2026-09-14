import type {
  QuizAnswer,
  QuizQuestion,
} from "@/modules/learn/components/QuizRunner"
import { dayWat } from "@/modules/portal/data/calendar"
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
 * Every body the runner draws.
 *
 * All four since Q117: a radio list, a checkbox list, a one-line input and a
 * textarea. It was MCQ alone while the other three had no drawn control, and a
 * paper needing one of them could not be opened at all.
 */
export const RUNNER_CAN_DRAW = ["MCQ", "MULTI", "SHORT", "ESSAY"] as const

export function runnerCanDraw(kinds: string[]): boolean {
  return (
    kinds.length > 0 &&
    kinds.every((k) => (RUNNER_CAN_DRAW as readonly string[]).includes(k))
  )
}

/** The paper, in the runner's shape. Order is the engine's `position`. */
export function toRunnerQuestions(attempt: WireAttempt): QuizQuestion[] {
  return ordered(attempt).map((q) => ({
    kind: q.kind,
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
export function toRunnerAnswers(
  attempt: WireAttempt
): Record<number, QuizAnswer> {
  const out: Record<number, QuizAnswer> = {}

  ordered(attempt).forEach((q, index) => {
    const given = attempt.answers[String(q.id)]

    if (given === undefined) return

    // A written answer comes back as the text itself. Nothing to resolve — it
    // is not a reference to anything.
    if (typeof given === "string") {
      if (given.trim() !== "") out[index] = given

      return
    }

    if (!Array.isArray(given) || given.length === 0) return

    // An option the paper no longer has is dropped rather than mapped to -1:
    // a question edited between attempts is not a reason to show a student a
    // selection that is not on the screen.
    const positions = given
      .map((id) => q.options.findIndex((o) => o.id === id))
      .filter((i) => i !== -1)

    if (positions.length === 0) return

    out[index] =
      q.kind === "MULTI" ? positions.sort((a, b) => a - b) : positions[0]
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
  answer: QuizAnswer
): { questionId: number; payload: number[] | string } | null {
  const q = ordered(attempt)[questionIndex]

  if (q === undefined) return null

  // Written answers travel as themselves. The engine stores the payload
  // verbatim and does not try to mark them — that is a person's job.
  if (typeof answer === "string") {
    return { questionId: q.id, payload: answer }
  }

  const positions = Array.isArray(answer) ? answer : [answer]
  const ids = positions
    .map((i) => q.options[i]?.id)
    .filter((id): id is number => id !== undefined)

  // Nothing rather than a guess: a step the engine cannot key is better
  // dropped than recorded against whichever option happened to sit there.
  if (ids.length !== positions.length) return null

  return { questionId: q.id, payload: ids }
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

/**
 * "15 Sep" — when an untimed paper stops accepting answers, named in the
 * runner's "UNTIMED · closes …" chip (SA37:784).
 *
 * The ruled format (README bundle 60): day first, "Sep" not "Sept", and the
 * day the close falls on in Lagos — never the device's locale or zone, so a
 * deadline does not vary by whose laptop it is read on. Undefined where no
 * close was recorded; the chip drops the clause rather than inventing one.
 */
export function closingLabel(attempt: WireAttempt): string | undefined {
  if (attempt.expiresAt === null) return undefined

  const day = dayWat(attempt.expiresAt)

  return day === "" ? undefined : day
}

function ordered(attempt: WireAttempt): WireExamQuestion[] {
  return [...attempt.questions].sort((a, b) => a.position - b.position)
}
