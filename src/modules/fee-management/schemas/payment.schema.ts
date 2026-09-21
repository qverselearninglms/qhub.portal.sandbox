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
