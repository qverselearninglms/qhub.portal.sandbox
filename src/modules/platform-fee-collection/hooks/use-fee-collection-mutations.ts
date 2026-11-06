"use client"

import { CHANGE_NOT_SAVED, writeFailure } from "../drawn"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { platformFeeCollectionService } from "../services/platform-fee-collection.service"
import type {
  FeeCollection,
  FeeCollectionApiUpdate,
  FeeCollectionUpdate,
} from "../types"

import { feeCollectionKeys } from "./query-keys"

/**
 * The one write this surface makes: a partial PUT, followed by an invalidate
 * of the read it changed.
 *
 * ===================================================================
 * INVALIDATE, AND NOT A CACHE WRITE
 * ===================================================================
 * The answer IS the new state, so writing it straight into the cache would
 * also be correct — but a refused request changes nothing and a successful one
 * can change more than it was sent: `set_at` is stamped server-side, and
 * `schoolCollects` is derived there. Re-reading is the shape that cannot
 * disagree with the server about a field nobody sent.
 *
 * THE REFUSAL COPY IS THE SERVER'S. `writeFailure` lifts the sentence out of
 * the `{ message, error: { code } }` envelope — "Keep at least one way to
 * pay.", or whichever of the two bank sentences the SETTLED row earned — and
 * the fallback is used only when a failure carried no words at all.
 *
 * THAT FALLBACK IS THE CANVAS'S OWN, drawn for exactly this moment (`act()`,
 * :137), which is why this is the one console write that passes a sentence to
 * the composer instead of taking B144 §A1's. §B7 re-worded it; it did not
 * withdraw it. Everything §A1 ahead of the fallback — a dropped connection, a
 * grant refusal — still applies here.
 */
export function useSaveFeeCollection(tenantId: number) {
  const queryClient = useQueryClient()

  return useMutation<FeeCollection, unknown, FeeCollectionUpdate>({
    mutationFn: (body) => platformFeeCollectionService.update(tenantId, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: feeCollectionKeys.feeCollection(tenantId),
      })
    },
    onError: (error) => toast.error(writeFailure(error, CHANGE_NOT_SAVED)),
  })
}

/**
 * The payment-API card's two writes, which answer the same body and
 * invalidate the same read.
 *
 * SEPARATE HOOKS AND NOT ONE, because the two routes are not interchangeable.
 * `PUT …/api` takes any subset of four keys; `PUT …/api/key` takes `key` as
 * `present|nullable` — there is no partial form of it, and an empty string is
 * how the key is CLEARED rather than left alone. Collapsing them would make
 * "save the endpoint" and "wipe the key" one call shape apart.
 *
 * `TENANT_ALREADY_LIVE` IS THE REFUSAL THESE WILL MOSTLY MEET, and it is the
 * server's own sentence — "This school is live, so its payments API is its
 * own to change in its portal." `writeFailure` lifts it, so the operator is
 * told whose the setting now is rather than that something failed.
 */
export function useSaveFeeCollectionApi(tenantId: number) {
  const queryClient = useQueryClient()

  return useMutation<FeeCollection, unknown, FeeCollectionApiUpdate>({
    mutationFn: (body) =>
      platformFeeCollectionService.updateApi(tenantId, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: feeCollectionKeys.feeCollection(tenantId),
      })
    },
    onError: (error) => toast.error(writeFailure(error, CHANGE_NOT_SAVED)),
  })
}

export function useStoreFeeCollectionApiKey(tenantId: number) {
  const queryClient = useQueryClient()

  return useMutation<FeeCollection, unknown, string | null>({
    mutationFn: (key) => platformFeeCollectionService.storeKey(tenantId, key),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: feeCollectionKeys.feeCollection(tenantId),
      })
    },
    onError: (error) => toast.error(writeFailure(error, CHANGE_NOT_SAVED)),
  })
}
