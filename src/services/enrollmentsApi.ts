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
    course: { code: string; title: string; creditUnits: number }
    lecturers: {
      lecturer: {
        staffNumber: string
        user: { firstName: string; lastName: string }
      }
    }[]
  }
}

const AUTH = { access_token: true } as const

export const enrollmentsApi = {
  /** Not paginated, and an empty array for a student with none. */
  forStudent: (studentId: number) =>
    apiClient
      .get<{
        data: WireEnrollment[]
      }>(`/enrollments/student/${studentId}`, AUTH)
      .then((r) => r.data ?? []),
}

export const enrollmentsQueryOptions = {
  forStudent: (studentId: number) => ({
    queryKey: ["enrollments", studentId] as const,
    queryFn: () => enrollmentsApi.forStudent(studentId),
  }),
}
