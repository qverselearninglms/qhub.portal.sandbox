import apiClient from "@/lib/clients/apiClient"

/**
 * The written answers waiting on a person.
 *
 * Choice questions mark themselves the moment an attempt is submitted. A short
 * answer or an essay cannot, so it sits here until somebody reads it — and a
 * mixed paper shows the student AWAITING GRADING until that has happened for
 * every written answer on it.
 *
 * One row per ANSWER, not per attempt: a paper with three essays is three rows
 * for the same student, because three separate readings are what it needs. The
 * attempt is the unit that gets returned to the student; the answer is the unit
 * that gets marked.
 */

const AUTH = { access_token: true } as const

const BASE = "/assessments/marking"

/** One written answer waiting to be read. */
export type WireMarkingRow = {
  attemptId: number
  questionId: number
  assessmentId: number
  assessmentTitle: string
  assessmentKind: "QUIZ" | "EXAM"
  /** Null where the paper's offering carries no course. */
  courseCode: string | null
  attemptNo: number
  submittedAt: string | null
  position: number
  prompt: string
  points: number
  /**
   * What the student wrote. Null where they never answered — a different row
   * from an empty one, and it still needs a zero from somebody.
   */
  answer: string | null
  /**
   * What the paper says is right, for the question this row is for.
   *
   * Ruling 42 (README:1558), confirming Q24 (README:1244-1246): "the marking
   * queue shows the keyed answer with an accent ring". Null where the question
   * carries no key — never "", which would ring an empty box.
   *
   * Null on every row the queue can produce today: keying a choice question is
   * exactly what takes it out of this queue, and nothing writes a key onto a
   * written one. The ring is built for the rows that will have one; nothing is
   * said on screen about the rows that do not.
   */
  keyedAnswer: string | null
  /** The mark already given, or null while it is still waiting. */
  score: number | null
  markedAt: string | null
  student: { matric: string; name: string }
  /**
   * Always null in practice: returning the paper is what takes its answers out
   * of the queue, so nothing in this list has been released. Kept because it
   * is the attempt's own field and a reader checking it is asking a fair
   * question — the answer is just always the same one here.
   */
  releasedAt: string | null
}

/** What is left, after a mark lands. Derived server-side. */
export type WireMarkingProgress = {
  marked: number
  unmarked: number
  total: number
}

export const markingApi = {
  queue: (assessmentId?: number) =>
    apiClient
      .get<{
        data: WireMarkingRow[]
        meta: { total: number; unmarked: number }
      }>(
        assessmentId === undefined
          ? BASE
          : `${BASE}?assessmentId=${encodeURIComponent(String(assessmentId))}`,
        AUTH
      )
      .then((r) => r.data ?? []),

  /**
   * Score one answer. The server bounds it by the question's own points —
   * a five-point question cannot be worth seven however the request is shaped.
   */
  score: (attemptId: number, questionId: number, score: number) =>
    apiClient
      .put<{
        data: WireMarkingProgress
      }>(`${BASE}/${attemptId}/${questionId}`, { score }, AUTH)
      .then((r) => r.data),

  /**
   * Return the marked attempt to the student.
   *
   * Its own verb rather than a flag on a score, because it is the consequential
   * one: it is the moment a mark stops being a draft in a lecturer's queue and
   * becomes something the student has been told. The server refuses while any
   * written answer is still unmarked.
   */
  release: (attemptId: number) =>
    apiClient
      .post<{
        data: WireMarkingProgress
      }>(`${BASE}/${attemptId}/release`, undefined, AUTH)
      .then((r) => r.data),
}

export const markingQueryOptions = {
  queue: (assessmentId?: number) => ({
    queryKey: ["assessments", "marking", assessmentId ?? "all"] as const,
    queryFn: () => markingApi.queue(assessmentId),
  }),
}
