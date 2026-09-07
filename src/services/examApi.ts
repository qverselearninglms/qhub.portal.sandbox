import apiClient from "@/lib/clients/apiClient"
import { resolveEngineBaseUrl } from "@/lib/tenant/api-origin"

/**
 * Sitting an assessment.
 *
 * The exam engine is a separate service — Go, its own container — so these
 * calls carry their own base URL rather than the shared /api/v1 one. Everything
 * else is the same client: the same bearer token, and the same transparent
 * refresh on a 401, which matters because an access token lives fifteen minutes
 * and a paper can run for three hours.
 *
 * The engine decides everything that matters. The deadline is its `expiresAt`,
 * computed from when the attempt actually started; `serverTime` comes back with
 * every save so a browser countdown has something authoritative to correct
 * against. Nothing here should ever be the thing deciding whether a submission
 * was in time.
 */

export type WireExamOption = {
  id: number
  position: number
  body: string
}

/**
 * Note what is NOT here: nothing marks an option correct. The engine does not
 * read that column on this path at all, so the answer key cannot arrive by
 * accident.
 */
export type WireExamQuestion = {
  id: number
  position: number
  kind: "MCQ" | "MULTI" | "SHORT" | "ESSAY"
  prompt: string
  points: number
  options: WireExamOption[]
}

export type WireAttempt = {
  id: number
  assessmentId: number
  title: string
  kind: "QUIZ" | "EXAM"
  attemptNo: number
  startedAt: string
  /** When the attempt stops accepting answers — a limit, or the paper's close. */
  expiresAt: string | null
  /**
   * The paper's own time LIMIT, which is a different thing from a deadline.
   *
   * A take-home that closes in nine days still has an expiresAt, so that field
   * alone cannot tell it from a two-hour exam. Null here is what makes a paper
   * untimed.
   */
  timeLimitSeconds: number | null
  serverTime: string
  status: "IN_PROGRESS" | "SUBMITTED"
  totalPoints: number
  questions: WireExamQuestion[]
  /**
   * The latest answer per question id, so a resumed attempt comes back whole.
   *
   * Option ids on a choice question, and the text itself on a written one —
   * the engine stores whatever payload the step carried and does not coerce
   * one shape into the other.
   */
  answers: Record<string, number[] | string>
  flagged: number[]
}

export type WireResult = {
  attemptId: number
  submittedAt: string
  submittedBy: "STUDENT" | "AUTO"
  /** Null where nothing on the paper can be marked by machine. */
  autoScore: number | null
  manualScore: number | null
  totalPoints: number
  /** False when a person still has to read something — AWAITING GRADING. */
  fullyMarked: boolean
}

export type ExamStep = {
  questionId?: number
  verb: "ANSWER" | "FLAG" | "UNFLAG" | "NAVIGATE"
  payload?: number[] | string
}

const AUTH = { access_token: true } as const

const engine = () => ({ ...AUTH, baseURL: resolveEngineBaseUrl() })

export const examApi = {
  /**
   * Start, or resume the attempt already open.
   *
   * One call for both on purpose: a student whose power went does not press a
   * different button, and a client that had to know which to call would get it
   * wrong exactly when it mattered.
   */
  start: (assessmentId: number) =>
    apiClient
      .post<{ data: WireAttempt }>("/attempts", { assessmentId }, engine())
      .then((r) => r.data),

  resume: (attemptId: number) =>
    apiClient
      .get<{ data: WireAttempt }>(`/attempts/${attemptId}`, engine())
      .then((r) => r.data),

  /**
   * Append what the student did. Never updates anything — a later step
   * supersedes an earlier one, which is what makes resuming free.
   */
  save: (attemptId: number, steps: ExamStep[]) =>
    apiClient
      .post<{
        data: { saved: number; serverTime: string }
      }>(`/attempts/${attemptId}/steps`, { steps }, engine())
      .then((r) => r.data),

  /** Idempotent. Pressing it twice, or racing the timer, gives one result. */
  submit: (attemptId: number) =>
    apiClient
      .post<{
        data: WireResult
      }>(`/attempts/${attemptId}/submit`, undefined, engine())
      .then((r) => r.data),
}
