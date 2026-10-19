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

/**
 * The fees both composers select from.
 *
 * ONE READ FOR BOTH, because it is one list: the two differ only in which
 * flag they read off each row, and asking twice would be two answers to
 * one question arriving a moment apart.
 */
export function useTenantFeeTypes(tenantId: number, enabled = true) {
  return useQuery({
    queryKey: platformAdjustmentKeys.feeTypes(tenantId),
    queryFn: () => platformAdjustmentsService.listFeeTypes(tenantId),
    enabled: enabled && Number.isFinite(tenantId),
  })
}

/** The admission list, for the waiver composer's student select. */
export function useTenantAdmissionStudents(tenantId: number, enabled = true) {
  return useQuery({
    queryKey: platformAdjustmentKeys.admissionStudents(tenantId),
    queryFn: () => platformAdjustmentsService.listAdmissionStudents(tenantId),
    enabled: enabled && Number.isFinite(tenantId),
  })
}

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

/** The twenty most recent waiver and code acts, newest first. */
export function useTenantAdjustmentLog(tenantId: number, enabled = true) {
  return useQuery({
    queryKey: platformAdjustmentKeys.log(tenantId),
    queryFn: () => platformAdjustmentsService.listAdjustmentLog(tenantId),
    enabled: enabled && Number.isFinite(tenantId),
  })
}

/**
 * Every write here invalidates its own list AND the log — those two, and
 * nothing else.
 *
 * NOT THE WHOLE MODULE. A waiver and a code are separate lists on separate
 * endpoints, and invalidating `all` would refetch both on every act — which
 * on a school with hundreds of codes is a read nobody asked for. It would
 * also refetch the fee types and the admission list, neither of which any
 * act here can change.
 *
 * THE LOG IS THE ONE PLACE THEY MEET, and it is not optional: all five of
 * these writes land a row under one of the six actions
 * `AdjustmentLogSentences::ACTIONS` names, so a surface showing a list and
 * the log beside it would otherwise refresh the list and leave the log
 * one act behind — stale in a way that reads as "the act was not recorded".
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
      void client.invalidateQueries({
        queryKey: platformAdjustmentKeys.log(tenantId),
      })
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
