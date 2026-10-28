"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { envelopeMessage } from "@/lib/api-error"

import { platformFeeCollectionService } from "../services/platform-fee-collection.service"
import type { FeeCollection, FeeCollectionUpdate } from "../types"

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
 * THE REFUSAL COPY IS THE SERVER'S. `envelopeMessage` lifts the sentence out
 * of the `{ message, error: { code } }` envelope — "Keep at least one way to
 * pay.", or whichever of the two bank sentences the SETTLED row earned — and
 * the fallback is used only when a failure carried no words at all. That
 * fallback is the canvas's own, drawn for exactly this moment (`act()`, :137:
 * "That change didn't save."), not a sentence chosen here.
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
    onError: (error) =>
      toast.error(envelopeMessage(error, "That change didn't save.")),
  })
}
