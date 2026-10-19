import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import {
  platformAdjustmentKeys,
  platformAdjustmentsService,
} from "@/modules/platform-adjustments/services/platform-adjustments.service"
import type {
  GrantWaiverPayload,
  IssueDiscountCodePayload,
  SwitchDiscountCodePayload,
} from "@/modules/platform-adjustments/types"

export function useTenantWaivers(tenantId: number, enabled = true) {
  return useQuery({
    queryKey: platformAdjustmentKeys.waivers(tenantId),
    queryFn: () => platformAdjustmentsService.listWaivers(tenantId),
    enabled: enabled && Number.isFinite(tenantId),
  })
}

export function useTenantDiscountCodes(tenantId: number, enabled = true) {
  return useQuery({
    queryKey: platformAdjustmentKeys.discountCodes(tenantId),
    queryFn: () => platformAdjustmentsService.listDiscountCodes(tenantId),
    enabled: enabled && Number.isFinite(tenantId),
  })
}

/**
 * Every write here invalidates its own list and nothing else.
 *
 * NOT THE WHOLE MODULE. A waiver and a code are separate lists on separate
 * endpoints, and invalidating `all` would refetch both on every keystroke's
 * worth of work — which on a school with hundreds of codes is a read nobody
 * asked for. They meet again only in the adjustment log, which has no
 * endpoint yet.
 */
function useAdjustment<TVars extends { tenantId: number }>(
  run: (vars: TVars) => Promise<unknown>,
  keyOf: (tenantId: number) => readonly unknown[]
) {
  const client = useQueryClient()

  return useMutation({
    mutationFn: run,
    onSuccess: (_answer, { tenantId }) => {
      void client.invalidateQueries({ queryKey: keyOf(tenantId) })
    },
  })
}

type WaiverAct = { tenantId: number; payload: GrantWaiverPayload }
type RemoveWaiverAct = { tenantId: number; waiverId: number }
type IssueCodeAct = { tenantId: number; payload: IssueDiscountCodePayload }
type SwitchCodeAct = {
  tenantId: number
  codeId: number
  payload: SwitchDiscountCodePayload
}
type DeleteCodeAct = { tenantId: number; codeId: number }

export function useGrantWaiver() {
  return useAdjustment(
    ({ tenantId, payload }: WaiverAct) =>
      platformAdjustmentsService.grantWaiver(tenantId, payload),
    platformAdjustmentKeys.waivers
  )
}

export function useRemoveWaiver() {
  return useAdjustment(
    ({ tenantId, waiverId }: RemoveWaiverAct) =>
      platformAdjustmentsService.removeWaiver(tenantId, waiverId),
    platformAdjustmentKeys.waivers
  )
}

export function useIssueDiscountCode() {
  return useAdjustment(
    ({ tenantId, payload }: IssueCodeAct) =>
      platformAdjustmentsService.issueDiscountCode(tenantId, payload),
    platformAdjustmentKeys.discountCodes
  )
}

export function useSwitchDiscountCode() {
  return useAdjustment(
    ({ tenantId, codeId, payload }: SwitchCodeAct) =>
      platformAdjustmentsService.switchDiscountCode(tenantId, codeId, payload),
    platformAdjustmentKeys.discountCodes
  )
}

export function useDeleteDiscountCode() {
  return useAdjustment(
    ({ tenantId, codeId }: DeleteCodeAct) =>
      platformAdjustmentsService.deleteDiscountCode(tenantId, codeId),
    platformAdjustmentKeys.discountCodes
  )
}
