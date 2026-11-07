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

  /**
   * One institution's audit log — B168 §10.
   *
   * THE FILTERS ARE THE SERVER'S NOW. They used to be applied in the browser
   * to whatever `limit` had already served, so a match sitting below that
   * window could not be found and the drawn "No audit events match these
   * filters." was false whenever one did. The endpoint narrows the query and
   * the limit then applies to the ANSWER rather than to the haystack.
   *
   * EMPTY MEANS ABSENT, not "match nothing". An unset chip must not reach the
   * server as `category=`, because the endpoint reads an unknown value as a
   * filter that matches nothing — which is the right answer for a typo and
   * the wrong one for "All".
   */
  activity: async (
    id: number,
    limit = 25,
    filters: {
      from?: string
      to?: string
      category?: string
      actorClass?: string
      q?: string
    } = {}
  ): Promise<ActivityRead> => {
    const answer = await apiClient.get<{
      data: ActivityEntry[]
      meta?: { total?: number }
    }>(`/platform/tenants/${id}/activity`, {
      ...AUTH,
      params: Object.fromEntries(
        Object.entries({ limit, ...filters }).filter(
          ([, value]) => value !== undefined && value !== ""
        )
      ),
    })

    return {
      rows: answer.data,
      /*
       * NULL WHEN THE SERVER DID NOT SEND ONE — B169 §3 gives that case its
       * own sentence ("{m} events match"), so it must stay distinguishable
       * from a total that happens to be zero. Coercing a missing meta to 0
       * would draw "{m} of 0 events match", which is both wrong and absurd.
       */
      total: typeof answer.meta?.total === "number" ? answer.meta.total : null,
    }
  },
}

/** One activity read: the rows, and the whole log's size when it is served. */
export type ActivityRead = {
  rows: ActivityEntry[]
  total: number | null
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
  /*
   * THE FILTERS JOIN THE KEY, because they are now part of the question. Two
   * filter sets are two different answers, and sharing one cache entry would
   * let a narrow one overwrite a wide one — the same argument the window
   * already made for `limit`.
   */
  activity: (
    id: number,
    limit = 25,
    filters: Record<string, string | undefined> = {}
  ) =>
    [
      ...observabilityKeys.all,
      "activity",
      id,
      limit,
      filters.from ?? "",
      filters.to ?? "",
      filters.category ?? "",
      filters.actorClass ?? "",
      /*
       * `q` IS PART OF THE QUESTION TOO, and leaving it out shipped B169 §3's
       * search DEAD. The service declared `q` and forwarded it, and the server
       * answered it — but the key was identical for every search term, so
       * react-query returned the cached page and never refetched. Typing in
       * the box changed exactly one thing on screen: `auditIsFiltered()`
       * flipped true, so the count RE-WORDED itself from "62 events" to "62 of
       * 62 events match" with the figure and every row unchanged.
       *
       * That is the worst shape this bug could take. It was not a blank screen
       * or an error — it looked like a feature that had shipped and found
       * nothing, which is indistinguishable from a search that works. With
       * `staleTime` at two minutes and `refetchOnWindowFocus` off there was
       * nothing to rescue it either; the only way to see a result was to touch
       * a chip as well, which changed the key and let the closure's current
       * `q` ride along.
       */
      filters.q ?? "",
    ] as const,
}
