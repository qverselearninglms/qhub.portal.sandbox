import { z } from "zod"

/**
 * A held payment, as the console reads one — S7.10's "Held payments" card
 * (gateway.js:203-207).
 *
 * A HOLD IS A PAYMENT QVERSE DID NOT ACCEPT: the gateway reported a
 * different amount from the invoice, so nothing was settled and the money
 * is sitting with the provider. The bursary sends it back outside Qverse
 * and the console records that it happened.
 *
 * PERMISSIVE (`passthrough`), as the settlements reads are: the server's
 * row carries eighteen keys and this names the ones the drawn card reads,
 * so a field added server-side arrives on the row rather than failing the
 * parse of the whole queue.
 */
export const heldPaymentSchema = z
  .object({
    paymentId: z.number(),

    /** What the card prints as the row's identity (`p.id`, :3437). */
    reference: z.string(),

    payer: z.object({
      name: z.string(),

      /**
       * The matric number, and NULLABLE: a payer with no admission record
       * has none, and the server emits null rather than inventing one.
       */
      identifier: z.string().nullable(),
    }),

    /** Null when the fee was deleted after the payment was taken. */
    fee: z.object({ name: z.string().nullable() }),

    expectedMinor: z.number(),

    /**
     * WHAT ARRIVED, OR NULL WHEN THE GATEWAY DID NOT SAY.
     *
     * The drawn card prints "unreadable" for this and the confirm says "the
     * gateway didn't report an amount" — both of which exist because a
     * money surface may never print a guessed figure. `gatewayUnreadable`
     * is the server's own flag for the same fact; the null is what the card
     * branches on, and the flag is asserted beside it so the two cannot
     * drift apart silently.
     */
    receivedMinor: z.number().nullable(),
    gatewayUnreadable: z.boolean().optional(),

    /** An ISO instant. The card renders it in Lagos, as every console date is. */
    heldSince: z.string().nullable(),

    /**
     * THE GATEWAY'S OWN REFUND, not the bursary's.
     *
     * These populate only when the hold's mismatch run carries
     * `gateway_refund` — the provider sent the money back by itself. A
     * refund recorded from THIS console moves the payment to REFUNDED, and
     * a payment that is not PENDING is not held, so it leaves the queue
     * rather than appearing in it with these filled in.
     */
    refundedMinor: z.number().nullable(),
    refundedAt: z.string().nullable(),
  })
  .passthrough()

/** The wrapped index, as every platform list read answers. */
export const heldPaymentListSchema = z.object({
  data: z.array(heldPaymentSchema),
  meta: z.record(z.string(), z.unknown()),
})

/**
 * POST …/held-payments/{payment}/refund.
 *
 * NO AMOUNT. The figure is the gateway's own reported amount, read off the
 * row under a lock inside the service — the drawn confirm names it and does
 * not offer it for editing, and a client-supplied figure would be a second
 * opinion on a number the provider reported.
 */
export const markHeldRefundedSchema = z.object({
  reason: z.string().max(500).optional(),
})

/**
 * Every refusal this card can be handed, by the code.
 *
 * `PAYMENT_NOT_HELD` is the one an operator will actually meet: two people
 * deciding at once is the ordinary case, and the second of them must lose.
 * The sentence is the server's and is rendered verbatim.
 */
export const HELD_PAYMENT_REFUSAL_CODES = ["PAYMENT_NOT_HELD"] as const
