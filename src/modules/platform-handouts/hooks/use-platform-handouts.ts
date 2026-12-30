"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import {
  platformHandoutKeys,
  platformHandoutsService,
} from "@/modules/platform-handouts/services/platform-handouts.service"
import type {
  SavePayDayPayload,
  SaveShareRatePayload,
} from "@/modules/platform-handouts/schemas"
import type { HandoutSalesBlock } from "@/modules/platform-handouts/types"

/**
 * THE §4 CONSOLE'S DATA — B210 §4.
 *
 * ===================================================================
 * EVERY MUTATION SEEDS THE CACHE FROM ITS OWN ANSWER
 * ===================================================================
 * The API returns the whole recomputed block from each write, so each
 * mutation below calls `setQueryData` with what it got back rather than
 * invalidating and fetching again. That matters for more than a round trip:
 * §4's run table and its four figures must move together, and an invalidate
 * would briefly draw the old total beside the new run.
 *
 * `markPaid` is the one that must not be retried. React Query does not retry
 * mutations by default, and that default is load-bearing here — a second
 * mark-paid is refused by the server (`HANDOUT_RUN_ALREADY_PAID`), but an
 * operator should see the refusal rather than have a retry swallow it.
 */
export function useHandoutSales(enabled = true) {
  return useQuery({
    queryKey: platformHandoutKeys.block(),
    queryFn: () => platformHandoutsService.block(),
    enabled,
  })
}

function useBlockMutation<TVars>(
  fn: (vars: TVars) => Promise<HandoutSalesBlock>
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: fn,
    onSuccess: (block) => {
      queryClient.setQueryData(platformHandoutKeys.block(), block)
    },
  })
}

/** §4's "Mark ₦{total} paid". */
export function useMarkPayDayPaid() {
  return useBlockMutation<void>(() => platformHandoutsService.markPaid())
}

/** §4's Verify button on a payout account. */
export function useVerifyPayoutAccount() {
  return useBlockMutation<number>((accountId) =>
    platformHandoutsService.verifyAccount(accountId)
  )
}

/** §4's "Save pay day". */
export function useSavePayDay() {
  return useBlockMutation<SavePayDayPayload>((payload) =>
    platformHandoutsService.savePayDay(payload)
  )
}

/** §4's "Qverse's share of each sale". */
export function useSaveShareRate() {
  return useBlockMutation<SaveShareRatePayload>((payload) =>
    platformHandoutsService.saveShareRate(payload)
  )
}
