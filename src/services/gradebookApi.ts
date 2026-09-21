import apiClient from "@/lib/clients/apiClient"

/**
 * The gradebook, as an institution reads it.
 *
 * Every score is nullable and nothing is manufactured: an unmarked exam is
 * null, not 0, and a grade with no scale attached has no letter — a band
 * nobody assigned is not an F.
 *
 * CA and exam are marks out of their scheme's caps, not percentages. The
 * scheme says what those caps are, because it is the programme's and one
 * table can hold students from several programmes.
 */

export type WireGradeStatus =
  /** No grade row exists. A display state, not a stored one. */
  "NOT_ENTERED" | "DRAFT" | "SUBMITTED" | "APPROVED" | "PUBLISHED" | "RETURNED"

export type WireEnrollmentStatus = "ENROLLED" | "DROPPED" | "WITHDRAWN"

export type WireGradingScheme = {
  id: number
  name: string
  /** The cap CA is entered out of — a bound, not a multiplier. */
  caWeight: number
  /** The cap the exam is entered out of. */
  examWeight: number
  passMark: number | null
  /** The highest band's letter, for toning by position rather than by "A". */
  topGrade: string | null
}

/** One enrolment, with a grade attached where one exists. */
export type WireGradebookRow = {
  enrollmentId: number
  /** Null exactly when nothing is entered — the create-or-update discriminator. */
  gradeId: number | null
  studentId: number
  courseId: number
  /** A row with no grade has no other way to name its term. */
  semesterId: number
  courseCode: string | null
  studentName: string | null
  matricNumber: string | null
  studentStatus: string | null
  enrollmentStatus: WireEnrollmentStatus
  caScore: number | null
  examScore: number | null
  totalScore: number | null
  grade: string | null
  gradePoint: number | null
  status: WireGradeStatus
  /** The approver's reason, present when the head of department sent it back. */
  remarks: string | null
  /** Which scheme governs this row — the student's programme's. */
  schemeId: number | null
  /** Decided server-side: every clause is a fact about the record. */
  editable: boolean
}

export type WireTerm = {
  id: number
  name: string
  sessionName: string | null
  isActive: boolean
  readOnly: boolean
}

/** Per course, over the whole readable set — never the page, never the search. */
export type WireCourseAggregate = {
  courseId: number
  courseCode: string | null
  rowCount: number
  enrolledCount: number
  draftCount: number
  departedDraftCount: number
  schemeId: number | null
  mixedSchemes: boolean
}

export type WireGradebook = {
  /** Null when no term is running — different from nobody being enrolled. */
  semester: {
    id: number
    name: string
    sessionName: string | null
    /**
     * When this term's results were first released. Null means never.
     * Releasing repeats — later marks go out in a top-up — so this is the
     * fact that results are out, which the status counts cannot tell you.
     */
    resultsReleasedAt: string | null
  } | null
  /** The active term plus the ended ones. Upcoming terms are not listed. */
  terms: WireTerm[]
  termReadOnly: boolean
  /** Keyed by id; a table can mix programmes and so can mix schemes. */
  schemes: Record<string, WireGradingScheme>
  courses: WireCourseAggregate[]
  /** Whole-set tallies, so a tile is not a report of one page. */
  statusCounts: Record<string, number>
  rows: WireGradebookRow[]
}

export type WireGradebookMeta = { total: number; page: number; limit: number }

export type GradebookQuery = {
  semesterId?: number
  courseId?: number
  /**
   * One display status, applied in SQL before the limit.
   *
   * Two of the six are derived rather than stored — NOT_ENTERED is an absent
   * grade row, RETURNED a DRAFT carrying a remark — so the server mirrors its
   * own derivation (GradebookController::whereDisplayStatus). A client-side
   * sweep over one fetched page would report "nothing here" over rows the
   * server never sent (README 656-658).
   */
  status?: WireGradeStatus
  /**
   * The approval read. Honoured only for a caller holding `grades.approve`,
   * and it asks a different question from the roster: a head of department
   * reads the departments they head, a holder of `grades.manage` the
   * institution. Absent, the read is the caller's own offerings — which for a
   * teaching head of department hid every colleague's submission from the
   * queue that is theirs to approve.
   */
  scope?: "approval"
  search?: string
  page?: number
  limit?: number
}

const AUTH = { access_token: true } as const

/**
 * The whole body, not just `data`.
 *
 * `meta` is a sibling of `data`, so unwrapping to `r.data` would drop the row
 * count and the page the client needs to page with.
 */
export const gradebookApi = {
  show: (q: GradebookQuery = {}) => {
    const params = new URLSearchParams()

    if (q.semesterId !== undefined)
      params.set("semesterId", String(q.semesterId))
    if (q.courseId !== undefined) params.set("courseId", String(q.courseId))
    if (q.status !== undefined) params.set("status", q.status)
    if (q.scope !== undefined) params.set("scope", q.scope)
    if (q.search !== undefined && q.search !== "")
      params.set("search", q.search)
    if (q.page !== undefined) params.set("page", String(q.page))
    if (q.limit !== undefined) params.set("limit", String(q.limit))

    const query = params.toString()

    return apiClient.get<{ data: WireGradebook; meta: WireGradebookMeta }>(
      `/results/gradebook${query === "" ? "" : `?${query}`}`,
      AUTH
    )
  },
}

export type MarkPayload = {
  studentId: number
  courseId: number
  semesterId: number
  caScore?: number | null
  examScore?: number | null
}

export type WireMarkResult = {
  gradeId: number
  caScore: number | null
  examScore: number | null
  totalScore: number | null
  grade: string | null
  status: WireGradeStatus
  remarks: string | null
}

/** What a per-course submit actually did, so the notice can say it. */
export type WireSubmitResult = { submitted: number; skipped: number }

export const gradebookWriteApi = {
  /**
   * One cell. Create-or-update is the server's call: the roster's first
   * keystroke lands on a row with no grade behind it, so the write that ends
   * NOT_ENTERED is a create. Null when nothing was typed into a cell with no
   * grade behind it: no row is written, so there is nothing to describe.
   */
  mark: (body: MarkPayload) =>
    apiClient
      .put<{
        data: WireMarkResult | null
      }>("/results/gradebook/mark", body, AUTH)
      .then((r) => r.data),

  /** The head of department passes a mark to the registry's release. */
  approve: (gradeId: number) =>
    apiClient.patch<{ data: unknown }>(
      `/results/grades/${gradeId}/approve`,
      undefined,
      AUTH
    ),

  /**
   * Sent back to the lecturer with the reason attached.
   *
   * The reason is not optional, here or at the endpoint (five characters at
   * least): the lecturer reads it verbatim on their row and has nothing else
   * to go on.
   */
  returnToLecturer: (gradeId: number, remarks: string) =>
    apiClient.patch<{ data: unknown }, { remarks: string }>(
      `/results/grades/${gradeId}/reject`,
      { remarks },
      AUTH
    ),

  /** Every approved mark in the term, released to its student at once. */
  releaseSemester: (semesterId: number) =>
    apiClient.post<{ data: unknown }>(
      `/results/grades/publish/${semesterId}`,
      undefined,
      AUTH
    ),

  submitCourse: (body: { courseId: number; semesterId: number }) =>
    apiClient
      .post<{
        data: WireSubmitResult
      }>("/results/gradebook/submit-course", body, AUTH)
      .then((r) => r.data),
}

export const gradebookQueryOptions = {
  show: (q: GradebookQuery = {}) => ({
    queryKey: ["results", "gradebook", q] as const,
    queryFn: () => gradebookApi.show(q),
  }),
}
