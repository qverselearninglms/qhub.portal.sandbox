import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  academicStructureKeys,
  academicStructureMutationOptions,
  academicStructureQueryOptions,
} from "@/services/academicStructureApi"

// Reading the tree, listing its node types and adding a node are the three
// things the API can do (see academicStructureApi.ts). The hooks for creating
// a node type and for reading, updating or deleting one node are gone with
// the calls behind them.

// ── Unit types ───────────────────────────────

export function useUnitTypes() {
  return useQuery({
    ...academicStructureQueryOptions.unitTypes.list(),
    staleTime: 1000 * 60 * 10,
  })
}

// ── Academic units (the tree) ────────────────

export function useAcademicUnits(
  params?: { parentId?: number; rootsOnly?: boolean },
  options?: { enabled?: boolean }
) {
  return useQuery({
    ...academicStructureQueryOptions.units.list(params),
    staleTime: 1000 * 60 * 2,
    enabled: options?.enabled,
  })
}

export function useCreateAcademicUnit() {
  const qc = useQueryClient()
  return useMutation({
    ...academicStructureMutationOptions.createUnit(),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: academicStructureKeys.units.all })
    },
  })
}
