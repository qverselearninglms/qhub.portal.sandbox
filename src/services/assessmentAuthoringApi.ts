import apiClient from "@/lib/clients/apiClient"

/**
 * Papers authored in QHub, as opposed to mirrored from Moodle.
 *
 * The mirror (`/assessments`) holds a name and a due date because that is all
 * Moodle's web services give for a quiz. These endpoints hold the questions.
 *
 * Saving a paper is three calls rather than one, and deliberately: the server
 * gates each question on its own answer key as it arrives, and gates publishing
 * on the whole paper. One fat create would have to re-implement both gates in
 * the browser, where they can be skipped.
 */

export type WireAuthorableCourse = {
  offeringId: number
  code: string
  title: string
  semesterName: string | null
}

export type WireAuthoredQuestion = {
  id: number
  position: number
  kind: "MCQ" | "MULTI" | "SHORT" | "ESSAY"
  prompt: string
  points: number
  /** 0-100 where OCR read it, null where a person typed it. */
  ocrConfidence: number | null
  needsReview: boolean
  /** Null on a written question, which has no key to have. */
  hasAnswerKey: boolean | null
  options: { id: number; position: number; body: string; isCorrect: boolean }[]
}

export type WireAuthoredAssessment = {
  id: number
  offeringId: number
  kind: "QUIZ" | "EXAM"
  title: string
  instructions: string | null
  timeLimitSeconds: number | null
  opensAt: string | null
  closesAt: string | null
  maxAttempts: number | null
  status: "DRAFT" | "PUBLISHED" | "CLOSED"
  publishedAt: string | null
  /** Derived server-side from the questions, so it cannot disagree with them. */
  totalPoints: number
  questionCount: number
  /**
   * Every reason this paper cannot go out, in words. An empty list is what
   * "ready" means — the builder shows these rather than a bare refusal.
   */
  publishBlockers: string[]
  canPublish: boolean
  questions: WireAuthoredQuestion[]
}

/** What the builder collects for one question, before the server sees it. */
export type NewQuestion = {
  kind: WireAuthoredQuestion["kind"]
  prompt: string
  points: number
  options?: { body: string; isCorrect: boolean }[]
  ocrConfidence?: number | null
  needsReview?: boolean
}

const AUTH = { access_token: true } as const

const BASE = "/assessments/authored"

export const assessmentAuthoringApi = {
  /**
   * The courses this person may actually set work on.
   *
   * Not the general offerings list, which is scoped to nobody — offering a
   * lecturer every course in the institution and then refusing the save is a
   * dead control.
   */
  courses: () =>
    apiClient
      .get<{ data: WireAuthorableCourse[] }>(`${BASE}/courses`, AUTH)
      .then((r) => r.data ?? []),

  list: () =>
    apiClient
      .get<{ data: WireAuthoredAssessment[] }>(BASE, AUTH)
      .then((r) => r.data ?? []),

  create: (input: {
    offeringId: number
    kind: "QUIZ" | "EXAM"
    title: string
    timeLimitSeconds?: number | null
    opensAt?: string | null
    closesAt?: string | null
  }) =>
    apiClient
      .post<{ data: WireAuthoredAssessment }>(BASE, input, AUTH)
      .then((r) => r.data),

  addQuestion: (id: number, question: NewQuestion) =>
    apiClient
      .post<{
        data: WireAuthoredAssessment
      }>(`${BASE}/${id}/questions`, question, AUTH)
      .then((r) => r.data),

  /** Publish, or be told every reason it cannot go out. */
  publish: (id: number) =>
    apiClient
      .post<{
        data: WireAuthoredAssessment
      }>(`${BASE}/${id}/publish`, undefined, AUTH)
      .then((r) => r.data),
}

export const assessmentAuthoringQueryOptions = {
  courses: () => ({
    queryKey: ["assessments", "authored", "courses"] as const,
    queryFn: () => assessmentAuthoringApi.courses(),
  }),
  list: () => ({
    queryKey: ["assessments", "authored"] as const,
    queryFn: () => assessmentAuthoringApi.list(),
  }),
}
