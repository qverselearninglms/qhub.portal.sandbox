"use client"

import { useQuery } from "@tanstack/react-query"

import {
  observabilityKeys,
  observabilityService,
} from "@/modules/platform-observability/services/observability.service"

export function useEstateOverview() {
  return useQuery({
    queryKey: observabilityKeys.overview(),
    queryFn: () => observabilityService.overview(),
    // The rollup is refreshed every fifteen minutes; polling faster would only
    // re-read the same capture.
    refetchInterval: 60_000,
  })
}

export function useInstitutionObservability(id: number, days = 30) {
  return useQuery({
    queryKey: observabilityKeys.institution(id, days),
    queryFn: () => observabilityService.institution(id, days),
    enabled: Number.isFinite(id) && id > 0,
  })
}

/**
 * An institution's own audit log.
 *
 * The window is a parameter because the endpoint serves one page and takes no
 * filter but `limit` — a caller that filters what it was given (the drawer's
 * Audit tab) has to say how much of the log it wants to filter over, while the
 * callers that only show the most recent few keep the short default.
 */
export function useInstitutionActivity(
  id: number,
  limit = 25,
  /*
   * B168 §10 — the audit log's four filters are the server's now, so they
   * are part of the question and part of the key. Omitted entirely by every
   * other caller, which keeps reading the unfiltered window.
   */
  filters: {
    from?: string
    to?: string
    category?: string
    actorClass?: string
    /*
     * B169 §3's search. Declared here as well as on the service because the
     * omission is what hid the key bug: `auditQueryParams()` returns `q`, and
     * because its return value is a VARIABLE rather than a fresh object
     * literal, TypeScript's excess-property check never fires — so `q` was
     * dropped from this contract silently while still travelling at runtime.
     * A type that admits it is what makes the key below obviously incomplete.
     */
    q?: string
  } = {}
) {
  return useQuery({
    queryKey: observabilityKeys.activity(id, limit, filters),
    queryFn: () => observabilityService.activity(id, limit, filters),
    enabled: Number.isFinite(id) && id > 0,
  })
}

/**
 * The estate trend, polled.
 *
 * The console is a live operations tool, so this refreshes on its own rather
 * than waiting for a reload — the collector runs every fifteen minutes and a
 * chart that silently goes stale is worse than one that says it is loading.
 */
export function useEstateTrends(days = 30) {
  return useQuery({
    queryKey: observabilityKeys.trends(days),
    queryFn: () => observabilityService.trends(days),
    refetchInterval: 60_000,
    placeholderData: (previous) => previous,
  })
}
