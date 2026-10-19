import type { z } from "zod"

import type {
  HELD_PAYMENT_REFUSAL_CODES,
  heldPaymentSchema,
  markHeldRefundedSchema,
} from "@/modules/platform-held-payments/schemas"

export type HeldPayment = z.infer<typeof heldPaymentSchema>
export type MarkHeldRefundedPayload = z.infer<typeof markHeldRefundedSchema>
export type HeldPaymentRefusalCode = (typeof HELD_PAYMENT_REFUSAL_CODES)[number]
