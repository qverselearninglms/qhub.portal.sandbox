import apiClient from "@/lib/clients/apiClient"

/**
 * The media an institution can see: its own, plus what Qverse delivered to the
 * whole estate.
 *
 * Sizes are bytes and durations seconds — raw, because "1.8 GB · 1h 42m" is a
 * rendering decision and a server that makes it has thrown the number away.
 */

export type WireMediaItem = {
  id: number
  title: string
  kind: "VIDEO" | "AUDIO" | "PDF"
  status: "PROCESSING" | "READY" | "FAILED"
  /** Already human-readable — "100L" — resolved from the stored keys. */
  levels: string[]
  courseId: number | null
  courseLabel: string | null
  tutor: string | null
  /** 0 is a real size; this column defaults to 0 rather than null. */
  bytes: number
  /** Null is genuine: nothing writes it yet, and 0 would mean zero-length. */
  durationSeconds: number | null
  /** True when Qverse delivered it to every institution, not just this one. */
  estateWide: boolean
  failedReason: string | null
  readyAt: string | null
  createdAt: string | null
}

const AUTH = { access_token: true } as const

export const institutionMediaApi = {
  list: () =>
    apiClient
      .get<{ data: WireMediaItem[] }>("/institution/media", AUTH)
      .then((r) => r.data ?? []),

  /**
   * Clear a failed upload off the shelf.
   *
   * Failed items only, and the institution's own only — both refused
   * server-side. Returns the title so the notice can name what went.
   */
  remove: (id: string) =>
    apiClient
      .delete<{ data: { title: string } }>(`/institution/media/${id}`, AUTH)
      .then((r) => r.data),
}

export const institutionMediaQueryOptions = {
  list: () => ({
    queryKey: ["institution", "media"] as const,
    queryFn: () => institutionMediaApi.list(),
  }),
}
