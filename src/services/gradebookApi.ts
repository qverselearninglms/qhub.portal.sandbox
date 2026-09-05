import apiClient from "@/lib/clients/apiClient"

/**
 * The gradebook, as an institution reads it.
 *
 * Every score is nullable and nothing is manufactured: an unmarked exam is
 * null, not 0, and a grade with no scale attached has no letter — a band
 * nobody assigned is not an F.
 */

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
  status: "DRAFT" | "SUBMITTED" | "APPROVED" | "PUBLISHED"
}

export type WireGradebook = {
  /** Null when no term is running — different from nobody being graded. */
  semester: { id: number; name: string } | null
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
