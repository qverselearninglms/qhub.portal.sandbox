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

/**
 * The term a read speaks for, as the server names it.
 *
 * The card's title was the literal "Grades — 2026/2027 · 1st semester", which
 * was true of exactly one term, and the read itself was every published grade
 * the student had ever been given — so a returning student's first-year
 * courses sat under this year's heading.
 */
export type StudentGradesTerm = {
  id: number
  /** "1st semester". */
  name: string
  /** "2026/2027", or null where the semester carries no session. */
  sessionName: string | null
}

export type StudentGrades = {
  rows: WireStudentGrade[]
  /** Null when no term is running — the title then carries no term suffix. */
  term: StudentGradesTerm | null
}

/**
 * "Grades — 2026/2027 · 1st semester", from the term the server answered with.
 *
 * Each part drops with its separator, as every other composed line on this
 * surface does: no session leaves "Grades — 1st semester", and no term at all
 * leaves "Grades" rather than a heading that names a term nobody is in.
 */
export function gradesTitle(term: StudentGradesTerm | null): string {
  const parts =
    term === null
      ? []
      : [term.sessionName ?? "", term.name].filter((part) => part !== "")

  return parts.length === 0 ? "Grades" : `Grades — ${parts.join(" · ")}`
}

const AUTH = { access_token: true } as const

export const studentGradesApi = {
  /**
   * The student's own marks for one term.
   *
   * `semesterId` is optional and normally left off: the server resolves a
   * student's read to the active semester by itself, so the default is the
   * term they are in rather than their whole record. A past term is asked for
   * by id.
   */
  mine: (studentId: number, semesterId?: number): Promise<StudentGrades> =>
    apiClient
      .get<{
        data: WireStudentGrade[]
        meta?: { semester: StudentGradesTerm | null }
      }>(
        semesterId === undefined
          ? `/results/grades/student/${studentId}`
          : `/results/grades/student/${studentId}?semesterId=${semesterId}`,
        AUTH
      )
      .then((r) => ({ rows: r.data ?? [], term: r.meta?.semester ?? null })),
}

export const studentGradesQueryOptions = {
  mine: (studentId: number, semesterId?: number) => ({
    queryKey: ["student", "grades", studentId, semesterId ?? "active"] as const,
    queryFn: () => studentGradesApi.mine(studentId, semesterId),
  }),
}
