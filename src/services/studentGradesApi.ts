import apiClient from "@/lib/clients/apiClient"

/**
 * A student's own results.
 *
 * Released marks only, and without the workflow's internals: remarks is an
 * approver's note about a colleague's marking, and approvedBy names the person
 * who signed it off. Both are withheld server-side — see GradeController.
 */

export type WireStudentGradeScheme = {
  /** The caps each component is marked out of — bounds, not multipliers. */
  caWeight: number
  examWeight: number
  passMark: number | null
  /** The scheme's highest band, so a letter is toned by position. */
  topGrade: string | null
}

export type WireStudentGrade = {
  id: number
  courseId: number | null
  courseCode: string | null
  courseTitle: string | null
  semesterId: number
  caScore: number | null
  examScore: number | null
  totalScore: number | null
  /** Null when no scale is attached — a band nobody assigned is not an F. */
  grade: string | null
  gradePoint: number | null
  /** Null when the student's programme carries no grading scheme. */
  scheme: WireStudentGradeScheme | null
  status: string
}

const AUTH = { access_token: true } as const

export const studentGradesApi = {
  mine: (studentId: number) =>
    apiClient
      .get<{
        data: WireStudentGrade[]
      }>(`/results/grades/student/${studentId}`, AUTH)
      .then((r) => r.data ?? []),
}

export const studentGradesQueryOptions = {
  mine: (studentId: number) => ({
    queryKey: ["student", "grades", studentId] as const,
    queryFn: () => studentGradesApi.mine(studentId),
  }),
}
