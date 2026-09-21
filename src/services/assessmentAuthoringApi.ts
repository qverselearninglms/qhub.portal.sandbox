import apiClient from "@/lib/clients/apiClient"

import type { AxiosRequestConfig } from "axios"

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

/**
 * One question read out of an uploaded document.
 *
 * The parse writes NOTHING (QuestionImportController): this is what the file
 * says, handed back for a lecturer to keep or untick. What they keep is posted
 * afterwards through `addQuestion`, carrying the confidence that read it.
 */
export type WireParsedQuestion = {
  prompt: string
  kind: WireAuthoredQuestion["kind"]
  points: number
  /** False where the document never said what the question is worth. */
  pointsStated: boolean
  options: { body: string; isCorrect: boolean }[]
  /** 0..1 — how cleanly the numbering and the options matched. */
  confidence: number
}

/**
 * How much of the file has actually left the browser, as a whole percent.
 *
 * Capped at 99 for as long as the request is in flight, and deliberately: a
 * bar that reads 100 while the server is still reading the document is a
 * completion nobody has earned. The screen this replaced ran a random timer up
 * to 100 without sending a byte. 100 is therefore not a number this can
 * return — the bar goes away when the questions arrive, and only then.
 *
 * A browser does not always know the total (a stream with no length). No total
 * is no fraction, and 0 is the honest reading of "nothing measurable yet".
 */
export function uploadedPercent(loaded: number, total?: number): number {
  if (total === undefined || total <= 0) return 0

  return Math.max(0, Math.min(99, Math.floor((loaded / total) * 100)))
}

/**
 * The ceiling on one import, in milliseconds.
 *
 * The client's default is 10s, which is a JSON timeout. The endpoint accepts a
 * 32 MB paper; ten seconds of a campus uplink is not a failed server, and
 * cutting the request off there would report a refusal that never happened.
 */
const IMPORT_TIMEOUT_MS = 180_000

/** The interceptors' own flag for "send the bearer on this one". */
type ImportRequestConfig = AxiosRequestConfig & { _accessToken?: boolean }

/**
 * Reading a typed question paper into draft questions.
 *
 * Its own object rather than another verb on `assessmentAuthoringApi`, for the
 * reason the controller is its own controller: this belongs to no paper. It
 * takes a file, hands back what the file says, and writes nothing.
 */
export const questionImportApi = {
  /**
   * POST /assessments/ocr — a typed document in, draft questions out.
   *
   * Sent through the axios instance rather than `apiClient.post` because the
   * screen shows the upload's real progress and `RequestOptions` carries no
   * progress hook. The instance's interceptors still run, which is the whole
   * point of going through it: `_accessToken` is the flag they read for the
   * bearer, the FormData branch drops the JSON content type so the multipart
   * boundary survives, and a refusal still arrives as an `ApiClientError`
   * carrying its `{ error: { code } }` envelope.
   */
  parse: (file: File, onSent?: (percent: number) => void) => {
    const form = new FormData()

    // The field name the controller validates.
    form.append("file", file)

    const config: ImportRequestConfig = {
      url: "/assessments/ocr",
      method: "POST",
      data: form,
      timeout: IMPORT_TIMEOUT_MS,
      onUploadProgress: (event) =>
        onSent?.(uploadedPercent(event.loaded, event.total)),
      _accessToken: true,
    }

    return apiClient
      .getAxiosInstance()
      .request<{ data: WireParsedQuestion[] }>(config)
      .then((r) => r.data.data ?? [])
  },
}
