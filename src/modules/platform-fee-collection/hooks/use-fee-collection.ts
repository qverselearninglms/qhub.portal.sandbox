"use client"

import { useQuery } from "@tanstack/react-query"

import { platformFeeCollectionService } from "../services/platform-fee-collection.service"
import type { FeeCollection } from "../types"

import { feeCollectionKeys } from "./query-keys"

/**
 * One school's collection setting.
 *
 * `enabled` on a resolved tenant, because the console's full-screen view opens
 * with nothing picked — the operator chooses a school and only then is there a
 * setting to read. Without the guard the hook would fire at
 * `/platform/tenants/undefined/fee-collection` on first paint, which is the
 * defect `useSite` records having shipped once already.
 */
export function useFeeCollection(tenantId: number | undefined) {
  return useQuery<FeeCollection>({
    queryKey: feeCollectionKeys.feeCollection(tenantId ?? 0),
    queryFn: () => platformFeeCollectionService.show(tenantId as number),
    enabled: typeof tenantId === "number" && tenantId > 0,
  })
}
