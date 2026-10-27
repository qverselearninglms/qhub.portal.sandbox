"use client"

import { useQuery } from "@tanstack/react-query"

import { platformWebsitesService } from "../services/platform-websites.service"
import type { Site } from "../types"

import { websiteKeys } from "./query-keys"

/**
 * One school's site draft.
 *
 * `enabled` on a resolved tenant, because the console's full-screen view opens
 * with nothing picked — the operator chooses a school from the typeahead and
 * only then is there a site to read. Without the guard the hook would fire at
 * `/platform/tenants/undefined/site` on first paint.
 */
export function useSite(tenantId: number | undefined) {
  return useQuery<Site>({
    queryKey: websiteKeys.site(tenantId ?? 0),
    queryFn: () => platformWebsitesService.show(tenantId as number),
    enabled: typeof tenantId === "number" && tenantId > 0,
  })
}
