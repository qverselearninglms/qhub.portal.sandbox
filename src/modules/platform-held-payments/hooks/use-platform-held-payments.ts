"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import {
  platformHeldPaymentKeys,
  platformHeldPaymentsService,
} from "@/modules/platform-held-payments/services/platform-held-payments.service"
import type { MarkHeldRefundedPayload } from "@/modules/platform-held-payments/types"

export function useHeldPayments(tenantId: number, enabled = true) {
  return useQuery({
    queryKey: platformHeldPaymentKeys.queue(tenantId),
    queryFn: () => platformHeldPaymentsService.listQueue(tenantId),
    enabled: enabled && Number.isFinite(tenantId),
  })
}

type MarkAct = {
  tenantId: number
  paymentId: number
  payload?: MarkHeldRefundedPayload
}

/**
 * Marking one refunded INVALIDATES THE QUEUE, and that is not merely a
 * refresh: the payment moves to REFUNDED, a payment that is not PENDING is
 * not held, so the row LEAVES the queue. A card that patched the row in
 * place would keep showing a hold that no longer exists.
 */
export function useMarkHeldRefunded() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ tenantId, paymentId, payload }: MarkAct) =>
      platformHeldPaymentsService.markRefunded(tenantId, paymentId, payload),
    onSuccess: (_answer, { tenantId }: MarkAct) => {
      void queryClient.invalidateQueries({
        queryKey: platformHeldPaymentKeys.queue(tenantId),
      })
    },
  })
}
