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
  | "DRAFT"
  | "SUBMITTED"
  | "APPROVED"
  | "PUBLISHED"
  | "RETURNED"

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

export type WireGradebookRow = {
  id: number
  studentName: string | null
  matricNumber: string | null
  courseId: number | null
  courseCode: string | null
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
}

export type WireGradebook = {
  /** Null when no term is running — different from nobody being graded. */
  semester: { id: number; name: string } | null
  /** Keyed by id; a table can mix programmes and so can mix schemes. */
  schemes: Record<string, WireGradingScheme>
  rows: WireGradebookRow[]
}

const AUTH = { access_token: true } as const

export const gradebookApi = {
  show: () =>
    apiClient
      .get<{ data: WireGradebook }>("/results/gradebook", AUTH)
      .then((r) => r.data),
}

export const gradebookQueryOptions = {
  show: () => ({
    queryKey: ["results", "gradebook"] as const,
    queryFn: () => gradebookApi.show(),
  }),
}
