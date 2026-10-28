"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"

import { platformProgrammeKeys } from "@/modules/platform-programmes/services/platform-programmes.service"
import { platformStructureService } from "@/modules/platform-structure/services/platform-structure.service"
import type {
  StructureDepartmentWritten,
  StructureFaculty,
} from "@/modules/platform-structure/types"

import { structureKeys } from "./query-keys"

/**
 * §6b's three writes, each followed by an invalidation of what it changed.
 *
 * ===================================================================
 * INVALIDATE, AND NOT A CACHE WRITE
 * ===================================================================
 * Every write's answer is a single row and the read is a nested tree, so
 * splicing an answer back in means knowing which faculty a department belongs
 * under and what a removal does to the list. Re-reading is the shape that
 * cannot disagree with the server — and it is cheap here, because this is one
 * request for the whole tab.
 *
 * ===================================================================
 * AND IT REACHES THE PROGRAMME DIALOG'S PICKER TOO
 * ===================================================================
 * This is the part worth being careful about. The picker in the New programme
 * dialog reads a DIFFERENT endpoint (`GET …/departments`, behind
 * `programmes.read`) under a DIFFERENT key root
 * (`["platform-programmes", "departments", tenantId]`). Adding a department
 * here and leaving that key alone is the whole point of §6b — the operator
 * adds a department in order to go and choose it — and they would find the
 * stale list, with the refusal still showing, for as long as the cache held.
 *
 * So each write invalidates both: the tab's own nested read, and the picker's
 * flat one. The faculty writes are in that set as well, because removing a
 * faculty takes nothing with it (the server refuses while it has departments)
 * but ADDING one changes nothing the picker shows — the asymmetry is not
 * worth two invalidation shapes, and an extra refetch of one small list is
 * cheaper than a picker that disagrees with the table above it.
 *
 * NO `onError` HERE. §6b draws the add refusals into the cards' own error
 * slots and the act refusals as toasts, which are different channels for
 * different moments, so the surface decides — a hook-level toast would double
 * every slotted refusal.
 */
function useStructureWrite<TArgs extends { tenantId: number }, TResult>(
  act: (args: TArgs) => Promise<TResult>
) {
  const queryClient = useQueryClient()

  return useMutation<TResult, unknown, TArgs>({
    mutationFn: act,
    onSuccess: (_answer, { tenantId }) => {
      void queryClient.invalidateQueries({
        queryKey: structureKeys.structure(tenantId),
      })
      void queryClient.invalidateQueries({
        queryKey: platformProgrammeKeys.departments(tenantId),
      })
    },
  })
}

/**
 * Add a faculty — §6b, by name, plus the code the operator typed in the add
 * row. Nothing between the input and the request alters it.
 */
export function useCreateFaculty() {
  return useStructureWrite<
    { tenantId: number; name: string; code: string },
    StructureFaculty
  >(({ tenantId, name, code }) =>
    platformStructureService.createFaculty(tenantId, name, code)
  )
}

/** Add a department — §6b, name plus the faculty it sits in, and its code. */
export function useCreateDepartment() {
  return useStructureWrite<
    {
      tenantId: number
      facultyId: number
      name: string
      code: string
    },
    StructureDepartmentWritten
  >(({ tenantId, facultyId, name, code }) =>
    platformStructureService.createDepartment(tenantId, facultyId, name, code)
  )
}

/** §6b's Active/Inactive toggle. */
export function useSetDepartmentActive() {
  return useStructureWrite<
    { tenantId: number; departmentId: number; isActive: boolean },
    StructureDepartmentWritten
  >(({ tenantId, departmentId, isActive }) =>
    platformStructureService.setDepartmentActive(
      tenantId,
      departmentId,
      isActive
    )
  )
}

/** Remove a faculty — refused by the server while it has departments. */
export function useRemoveFaculty() {
  return useStructureWrite<{ tenantId: number; facultyId: number }, void>(
    ({ tenantId, facultyId }) =>
      platformStructureService.removeFaculty(tenantId, facultyId)
  )
}
