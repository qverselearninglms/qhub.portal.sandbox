"use client"

import { useQuery } from "@tanstack/react-query"

import { platformStructureService } from "@/modules/platform-structure/services/platform-structure.service"

import { structureKeys } from "./query-keys"

/**
 * A school's faculties and departments — B139 §6b's one read.
 *
 * DISABLED UNTIL A SCHOOL IS CHOSEN. The console's Programmes view opens with
 * nothing picked, and an id of NaN would fetch a path with "NaN" in it — the
 * same guard the programmes hooks beside it carry.
 */
export function useTenantStructure(tenantId: number | null) {
  return useQuery({
    queryKey: structureKeys.structure(tenantId ?? 0),
    queryFn: () => platformStructureService.read(tenantId as number),
    enabled: tenantId !== null && Number.isFinite(tenantId),
  })
}
