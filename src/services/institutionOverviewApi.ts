import apiClient from "@/lib/clients/apiClient"

/**
 * The institution dashboard's figures, per the bundle 34 tile rules.
 *
 * Null is meaningful throughout and never means zero. It means the
 * institution has not recorded enough to answer, and the tile says so in
 * words rather than showing a number nobody can act on.
 */
export type WireInstitutionOverview = {
  roll: { count: number; joinedThisSession: number | null }
  teachingStaff: number
  coursesInCatalogue: number | null
  activeThisWeek: number | null
  // Two nulls, two different unknowns: no file-storage quota is set at all,
  // or a quota is set and the file tree behind it has never been walked.
  mediaStorage: { usedBytes: number | null; quotaBytes: number } | null
  registrationCloses: string | null
  academicSession: string | null
}

const AUTH = { access_token: true } as const

export const institutionOverviewApi = {
  show: () =>
    apiClient
      .get<{ data: WireInstitutionOverview }>("/institution/overview", AUTH)
      .then((r) => r.data),
}

export const institutionOverviewQueryOptions = {
  figures: () => ({
    queryKey: ["institution", "overview"] as const,
    queryFn: () => institutionOverviewApi.show(),
  }),
}
