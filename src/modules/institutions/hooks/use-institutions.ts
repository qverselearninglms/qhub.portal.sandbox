"use client"

import { useQuery } from "@tanstack/react-query"

import { SESSION_POLICIES } from "@/lib/session/policy"
import { institutionKeys } from "@/modules/institutions/hooks/query-keys"
import { institutionsService } from "@/modules/institutions/services/institutions.service"
import type { InstitutionListFilters } from "@/modules/institutions/types"

export function useInstitutions(filters: InstitutionListFilters = {}) {
  return useQuery({
    queryKey: institutionKeys.list(filters),
    queryFn: () => institutionsService.list(filters),
  })
}

/**
 * How long an institution's record survives with nobody watching it — B163 §3.
 *
 * WHY IT IS NOT THE DEFAULT. React Query collects a query five minutes after
 * its last observer unmounts, and the console's session banner lives on
 * `/platform/signin` — a different route. So the idle deadline unmounts the
 * whole platform tree, the open drawer's query loses its only observer, and
 * the operator is by definition away for at least the deadline itself. Five
 * minutes always elapses first, so the record is always collected, and the
 * restore remounts the drawer with no data. That is the second, independent
 * route to the blank drawer staff reported: the session fix puts them back on
 * `/platform/{id}`, and the drawer there had nothing to draw.
 *
 * DERIVED, not typed. The deadline is the console policy's own number, so a
 * change to it moves this with it rather than leaving a stale 30 behind. The
 * five-minute margin covers the sign-in walk between the deadline and the
 * restore.
 */
export const DRAWER_GC_TIME =
  (SESSION_POLICIES.console.idleMinutes + 5) * 60 * 1000

export function useInstitution(id: number) {
  return useQuery({
    queryKey: institutionKeys.detail(id),
    queryFn: () => institutionsService.get(id),
    enabled: Number.isFinite(id) && id > 0,
    gcTime: DRAWER_GC_TIME,
    /*
     * NO `placeholderData`. B163 §3 names `keepPreviousData`, and the end it
     * names it for — "while a later read is in flight, nothing changes on
     * screen" — is already how React Query behaves for an unchanged key: it
     * keeps `data` through a refetch and through a FAILED refetch, which is
     * the whole of what the ruling asks the data layer to guarantee.
     *
     * Adding it would do something else and something wrong. The key here
     * carries the institution's id, so a placeholder would hand institution
     * A's record to institution B's drawer — the operator opens Bayero and
     * reads Unilag's name, status and learner count until the fetch lands.
     * `PeopleTab.test.ts` ("holds the last answer for a page turn and for
     * nothing else") and `portal/page.tsx` ("NO placeholderData. Holding the
     * previous answer under a new key would put one person's students under
     * another person's question") both already guard that shape; this would
     * reintroduce it a third way. The surface satisfies §3 by reading
     * `isError` beside `data` instead — see `drawerReadState`.
     */
  })
}
