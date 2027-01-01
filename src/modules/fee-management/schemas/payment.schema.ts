import { z } from "zod"
import { PaymentMethodSchema, PaymentStatusSchema } from "./common.schema"

export const InitiatePaymentDtoSchema = z.object({
  invoiceId: z.number().int().positive(),
  amount: z.coerce.number().positive("Amount must be greater than 0"),
  method: PaymentMethodSchema,
})

export const InitiatePaymentResponseSchema = z.object({
  paymentId: z.number(),
  referenceNumber: z.string(),
  // null when method is BANK_TRANSFER or other offline methods
  checkoutUrl: z.string().url().nullable(),
  status: z.literal("PENDING"),
})

export const VerifyPaymentResponseSchema = z.object({
  paymentId: z.number(),
  status: PaymentStatusSchema,
  // Held for a person to decide: the payment is PENDING and the newest answer
  // a verify recorded for it does not match what was billed. Derived, never a
  // status of its own (PaymentService::verifyShape) — so it is read beside
  // the status, not instead of it. Absent from an API that predates it.
  held: z.boolean().optional(),
  /*
   * True when the verify could not reach the gateway, or the gateway refused
   * the school's key — so nothing about this payment has been decided and
   * "received" is not something we can claim. Beside `held` and optional for
   * the same reason: it rides next to a PENDING answer rather than being a
   * status, and an API that predates it simply omits it.
   */
  unconfirmed: z.boolean().optional(),
  // What the hold is for, as the hold itself named it: "amount", "currency",
  // "businessRef", "overpayment" or "gateway_refund", more than one where
  // more than one differed (PaymentService::heldReason). The payer's own
  // state turns on one of them: bundle 67 ruling 11 (README:1481-1483) tells
  // the payer of a "gateway_refund" hold that their money went back, not
  // that a person is deciding. Absent from an API that predates it.
  heldReason: z.array(z.string()).optional(),
  // Ruling 11's two facts: what the refund took back, in MINOR units, and
  // when this institution recorded it (ISO-8601). Null together on every
  // answer that is not a gateway refund's, and null for a refund Credo has
  // only queued or whose figure cannot be read — the server withholds what
  // it cannot measure rather than sending a 0 or today's date
  // (PaymentService::gatewayRefundFacts), and the sentence withholds the
  // clause in turn.
  refundedMinor: z.number().nullable().optional(),
  refundedAt: z.string().nullable().optional(),
  // The currency this payment was charged in, so a refunded figure is never
  // printed under a symbol nobody sent. Absent from an API that predates it.
  currency: z.string().optional(),
  // Our own PAY- reference: the string the registry quotes back, and the one
  // the held copy names. Absent from an API that predates it.
  reference: z.string().optional(),
  invoice: z.object({
    id: z.number(),
    amountPaid: z.string(),
    status: z.enum(["PENDING", "PARTIALLY_PAID", "PAID", "OVERDUE"]),
  }),
})

export const PaymentHistoryItemSchema = z.object({
  id: z.number(),
  amount: z.string(),
  method: PaymentMethodSchema,
  referenceNumber: z.string(),
  status: PaymentStatusSchema,
  // False for a gateway payment whose checkout is not known to have opened
  // (PAY-12): it never opened, or has not opened yet. Absent from an API that
  // predates the flag.
  checkoutOpened: z.boolean().optional(),
  paidAt: z.string().datetime({ offset: true }),
})

export const PaymentHistoryResponseSchema = z.object({
  data: z.array(PaymentHistoryItemSchema),
})
