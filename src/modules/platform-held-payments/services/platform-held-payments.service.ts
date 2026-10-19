import apiClient from "@/lib/clients/apiClient"
import { markHeldRefundedSchema } from "@/modules/platform-held-payments/schemas"
import type {
  HeldPayment,
  MarkHeldRefundedPayload,
} from "@/modules/platform-held-payments/types"

const AUTH = { access_token: true } as const

/** `/api/v1` is already in the client's base URL. */
const queuePath = (tenantId: number) =>
  `/platform/tenants/${tenantId}/held-payments`

type Wrapped<T> = { data: T[]; meta: Record<string, unknown> }

export const platformHeldPaymentsService = {
  /**
   * One school's queue, longest-held first. Needs `infrastructure.read` —
   * the Payments tab's own read grant, which is why the card loads with the
   * rest of its tab rather than on a grant of its own.
   */
  listQueue: (tenantId: number): Promise<HeldPayment[]> =>
    apiClient
      .get<Wrapped<HeldPayment>>(queuePath(tenantId), AUTH)
      .then((answer) => answer.data),

  /**
   * Record that the bursary paid back what arrived. Needs
   * `settlements.remit` — NOT `infrastructure.manage`, which is the grant
   * the tab's CONFIGURATION writes take. This records a money movement that
   * happened outside Qverse, which is the verb `.remit` was minted for.
   */
  markRefunded: (
    tenantId: number,
    paymentId: number,
    payload: MarkHeldRefundedPayload = {}
  ): Promise<Record<string, unknown>> =>
    apiClient.post<Record<string, unknown>, MarkHeldRefundedPayload>(
      `${queuePath(tenantId)}/${paymentId}/refund`,
      markHeldRefundedSchema.parse(payload),
      AUTH
    ),
}

export const platformHeldPaymentKeys = {
  all: ["platform-held-payments"] as const,
  queue: (tenantId: number) =>
    [...platformHeldPaymentKeys.all, "queue", tenantId] as const,
}
