"use client"

import { useQuery } from "@tanstack/react-query"

import apiClient from "@/lib/clients/apiClient"

/**
 * The numbers on the navigation badges.
 *
 * One request for all of them — they are on screen in every module, and
 * fetching them per-module would be seven round trips per page load to render
 * eight small numbers.
 */
export type NavCounts = {
  institutions: number
  operations: number
  tickets: number
  announcements: number
  billing: number
  tasks: number
  reports: number
  team: number
  /** Lectures not yet watchable — processing or failed. */
  media: number
}

/**
 * The counts, and what the estate is configured to do at all.
 *
 * Kept apart from `NavCounts` so a badge can only ever be keyed to a number:
 * `keyof NavCounts` is what the nav items index with.
 */
export type NavCountsResponse = NavCounts & {
  /**
   * Whether object storage is configured (D-42). Optional: an API that has
   * not started sending it leaves the Media item alone rather than hiding a
   * library that works.
   */
  mediaStorageConfigured?: boolean
}

export function useNavCounts(enabled: boolean) {
  return useQuery({
    queryKey: ["platform", "nav-counts"],
    queryFn: async () =>
      (
        await apiClient.get<{ data: NavCountsResponse }>(
          "/platform/nav-counts",
          {
            access_token: true,
          }
        )
      ).data,
    enabled,
    // Same cadence as the bell. These are attention counts; stale ones send
    // people to a screen that no longer needs them.
    refetchInterval: 15_000,
    staleTime: 10_000,
  })
}
