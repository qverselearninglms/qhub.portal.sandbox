import apiClient from "@/lib/clients/apiClient"

/**
 * What a student is registered for.
 *
 * Identity-first on the server: a student reads their own and gets a 403 for
 * anybody else's, whatever permissions their role happens to hold.
 */

export type WireEnrollment = {
  id: number
  offeringId: number
  /** The id only — no name. The active semester is a separate call. */
  semesterId: number
  status: "ENROLLED" | "DROPPED" | "WITHDRAWN"
  enrolledAt: string | null
  droppedAt: string | null
  offering: {
    course: { id: number; code: string; title: string; creditUnits: number }
    lecturers: {
      lecturer: {
        staffNumber: string
        user: { firstName: string; lastName: string }
      }
    }[]
  }
}

/** The term the institution is currently in. */
export type WireActiveSemester = {
  id: number
  name: string
  startDate: string | null
  endDate: string | null
  isActive: boolean
}

const AUTH = { access_token: true } as const

export const enrollmentsApi = {
  /**
   * Not paginated, and an empty array for a student with none.
   *
   * `semesterId` is the term to scope to, and passing it matters: without it
   * the server returns EVERY semester the student has ever been enrolled for,
   * so a returning student's rail carries last year's courses beside this
   * year's with nothing to tell them apart.
   */
  forStudent: (studentId: number, semesterId?: number) =>
    apiClient
      .get<{
        data: WireEnrollment[]
      }>(
        semesterId === undefined
          ? `/enrollments/student/${studentId}`
          : `/enrollments/student/${studentId}?semesterId=${encodeURIComponent(String(semesterId))}`,
        AUTH
      )
      .then((r) => r.data ?? []),

  activeSemester: () =>
    apiClient
      .get<{
        data: WireActiveSemester
      }>("/academic-calendar/semesters/active", AUTH)
      .then((r) => r.data),
}

export const enrollmentsQueryOptions = {
  forStudent: (studentId: number, semesterId?: number) => ({
    queryKey: ["enrollments", studentId, semesterId ?? "all"] as const,
    queryFn: () => enrollmentsApi.forStudent(studentId, semesterId),
  }),
  activeSemester: () => ({
    queryKey: ["academic-calendar", "semesters", "active"] as const,
    queryFn: () => enrollmentsApi.activeSemester(),
  }),
}
