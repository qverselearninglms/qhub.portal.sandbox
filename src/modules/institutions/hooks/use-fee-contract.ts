"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import {
  feeContractKey,
  feeContractService,
  type FeeDraftCreate,
  type FeeDraftWrite,
  type WireFeeContract,
} from "@/modules/institutions/services/feeContract"

/**
 * THE CONSOLE'S FEE CONTRACT, read and authored.
 *
 * NO TOASTS HERE, the same rule the settlements hooks are written on: every
 * refusal on this surface arrives with a sentence composed for the operator
 * (PUBLISH_BLOCKED carries its blocking items, NOTHING_CHANGED carries the
 * version), and the rule is to render it verbatim on the designed surface
 * rather than in a toast whose title nobody has drawn.
 *
 * EVERY WRITE INVALIDATES THE WHOLE CARD RATHER THAN PATCHING ITS OWN ROW,
 * and that is not laziness. A fee write moves three things the client cannot
 * recompute: `hasUnpublishedChanges` (the publisher's own comparison against
 * the live version), the `checklist` (ten server-side rules, several of which
 * are about the SET of fees rather than one of them — duplicate names, "no
 * access fee", "collects nothing"), and `draftSavedAt`. Writing the answered
 * row into the cache would leave a pane whose rows were current and whose
 * status pill and checklist were one edit stale — and the pill is the one
 * thing on this surface that must not be wrong, since it tells the operator
 * whether students are billed from what they are looking at.
 */

export function useFeeContract(tenantId: number, enabled = true) {
  return useQuery({
    queryKey: feeContractKey(tenantId),
    queryFn: () => feeContractService.read(tenantId),
    enabled: enabled && Number.isFinite(tenantId),
  })
}

/**
 * One invalidation, shared by every write.
 *
 * `setQueryData` is deliberately not offered: see the module note above.
 */
function useRefreshContract(tenantId: number) {
  const client = useQueryClient()

  return () => client.invalidateQueries({ queryKey: feeContractKey(tenantId) })
}

export function useAddContractFee(tenantId: number) {
  const refresh = useRefreshContract(tenantId)

  return useMutation({
    mutationFn: (body: FeeDraftCreate) =>
      feeContractService.addFee(tenantId, body),
    onSuccess: refresh,
  })
}

export function useEditContractFee(tenantId: number) {
  const refresh = useRefreshContract(tenantId)

  return useMutation({
    mutationFn: ({
      feeTypeId,
      body,
    }: {
      feeTypeId: number
      body: FeeDraftWrite
    }) => feeContractService.editFee(tenantId, feeTypeId, body),
    onSuccess: refresh,
  })
}

/** The fee list's per-row knob. Refreshes the contract so the row redraws. */
export function useSetFeeActive(tenantId: number) {
  const refresh = useRefreshContract(tenantId)

  return useMutation({
    mutationFn: ({
      feeTypeId,
      active,
    }: {
      feeTypeId: number
      active: boolean
    }) => feeContractService.setFeeActive(tenantId, feeTypeId, active),
    onSuccess: refresh,
  })
}

export function useRemoveContractFee(tenantId: number) {
  const refresh = useRefreshContract(tenantId)

  return useMutation({
    mutationFn: (feeTypeId: number) =>
      feeContractService.removeFee(tenantId, feeTypeId),
    onSuccess: refresh,
  })
}

export function useSaveContractDraft(tenantId: number) {
  const refresh = useRefreshContract(tenantId)

  return useMutation({
    mutationFn: () => feeContractService.saveDraft(tenantId),
    onSuccess: refresh,
  })
}

/**
 * Publishing.
 *
 * Invalidates like the rest, because a publish changes `liveVersion`, appends
 * to `versions`, and — the part a client would get wrong — flips
 * `hasUnpublishedChanges` to false. That flip is the publisher's own
 * comparison, not something the pane can infer from having just pressed the
 * button: a publish that froze a format the live rows have since moved past
 * would still read as changed.
 */
export function usePublishContract(tenantId: number) {
  const refresh = useRefreshContract(tenantId)

  return useMutation({
    mutationFn: () => feeContractService.publish(tenantId),
    onSuccess: refresh,
  })
}

/** The cached card, for a caller that needs it without subscribing. */
export type { WireFeeContract }
