"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import {
  feeContractKey,
  type WireContractFee,
} from "@/modules/institutions/services/feeContract"
import {
  feeRulesKey,
  feeRulesService,
  type RuleWrite,
  type WireLadder,
} from "@/modules/institutions/services/feeRules"

/**
 * ONE FEE'S RULE LADDER, read and authored.
 *
 * EVERY WRITE INVALIDATES TWO KEYS, and the second one is the easy thing to
 * forget. The ladder's own key is obvious. The CONTRACT CARD's key matters
 * because a rule write moves things on the card the ladder read cannot show:
 *
 *  - the card's own copy of the rules, which the fee list draws a price range
 *    from (the range spans the rules' rates and the flat one);
 *  - `hasUnpublishedChanges`, the publisher's comparison against the live
 *    version — a repriced ladder is an unpublished change, and the status pill
 *    is the one thing on this surface that must not be wrong;
 *  - the `checklist`, whose RULES_MODE_WITH_NO_RULES warning turns on whether a
 *    varying fee has any rules at all;
 *  - `draftSavedAt`, which the API now stamps on every rule write.
 *
 * Invalidating only the ladder would leave an operator looking at a correct
 * ladder beside a pill claiming their terms were published.
 */

export function useFeeRules(tenantId: number, feeTypeId: number | null) {
  return useQuery({
    queryKey: feeRulesKey(tenantId, feeTypeId ?? 0),
    queryFn: () => feeRulesService.read(tenantId, feeTypeId as number),
    enabled:
      Number.isFinite(tenantId) &&
      feeTypeId !== null &&
      Number.isFinite(feeTypeId),
  })
}

/**
 * The two invalidations every rule write owes.
 *
 * Returned as one function so a verb cannot do half of it — which is exactly
 * what a hand-written `onSuccess` per mutation invites.
 */
function useRefreshLadder(tenantId: number, feeTypeId: number) {
  const client = useQueryClient()

  return async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: feeRulesKey(tenantId, feeTypeId) }),
      client.invalidateQueries({ queryKey: feeContractKey(tenantId) }),
    ])
  }
}

export function useAddRule(tenantId: number, feeTypeId: number) {
  const refresh = useRefreshLadder(tenantId, feeTypeId)

  return useMutation({
    mutationFn: (dimension: string) =>
      feeRulesService.add(tenantId, feeTypeId, dimension),
    onSuccess: refresh,
  })
}

export function useEditRule(tenantId: number, feeTypeId: number) {
  const refresh = useRefreshLadder(tenantId, feeTypeId)

  return useMutation({
    mutationFn: ({ ruleId, body }: { ruleId: number; body: RuleWrite }) =>
      feeRulesService.edit(tenantId, feeTypeId, ruleId, body),
    onSuccess: refresh,
  })
}

export function useRemoveRule(tenantId: number, feeTypeId: number) {
  const refresh = useRefreshLadder(tenantId, feeTypeId)

  return useMutation({
    mutationFn: (ruleId: number) =>
      feeRulesService.remove(tenantId, feeTypeId, ruleId),
    onSuccess: refresh,
  })
}

/**
 * Move a rule up.
 *
 * Invalidates like the rest rather than writing the answered ladder into the
 * cache, even though the answer IS the whole ladder: the card's rules and its
 * checklist still have to come from the card's own read, and a half-patched
 * cache is how the two end up disagreeing about an order that decides a price.
 */
export function useMoveRuleUp(tenantId: number, feeTypeId: number) {
  const refresh = useRefreshLadder(tenantId, feeTypeId)

  return useMutation({
    mutationFn: (ruleId: number) =>
      feeRulesService.moveUp(tenantId, feeTypeId, ruleId),
    onSuccess: refresh,
  })
}

export type { WireLadder, WireContractFee }
