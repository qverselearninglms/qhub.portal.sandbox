import apiClient from "@/lib/clients/apiClient"
import type {
  TrendPoint,
  ActivityEntry,
  EstateOverview,
  InstitutionObservability,
} from "@/modules/platform-observability/types"

const AUTH = { access_token: true } as const

export const observabilityService = {
  /** The estate's shape over time, one point per day. */
  trends: async (days = 30): Promise<TrendPoint[]> =>
    (
      await apiClient.get<{ data: TrendPoint[] }>(
        `/platform/trends?days=${days}`,
        { access_token: true }
      )
    ).data,

  overview: async (): Promise<EstateOverview> =>
    (await apiClient.get<{ data: EstateOverview }>("/platform/overview", AUTH))
      .data,

  institution: async (
    id: number,
    days = 30
  ): Promise<InstitutionObservability> =>
    (
      await apiClient.get<{ data: InstitutionObservability }>(
        `/platform/tenants/${id}/observability`,
        { ...AUTH, params: { days } }
      )
    ).data,

  activity: async (id: number, limit = 25): Promise<ActivityEntry[]> =>
    (
      await apiClient.get<{ data: ActivityEntry[] }>(
        `/platform/tenants/${id}/activity`,
        { ...AUTH, params: { limit } }
      )
    ).data,
}

export const observabilityKeys = {
  all: ["platform-observability"] as const,
  overview: () => [...observabilityKeys.all, "overview"] as const,
  trends: (days: number) => [...observabilityKeys.all, "trends", days] as const,
  institution: (id: number, days: number) =>
    [...observabilityKeys.all, "institution", id, days] as const,
  // The window is part of the key: two surfaces reading the same institution
  // over different windows are two different answers, and sharing one cache
  // entry between them would let the shorter one overwrite the longer.
  activity: (id: number, limit = 25) =>
    [...observabilityKeys.all, "activity", id, limit] as const,
}
