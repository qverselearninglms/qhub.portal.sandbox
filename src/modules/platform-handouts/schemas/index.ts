import { z } from "zod"

/**
 * WHAT THE §4 CONSOLE SENDS — B210 §4.
 *
 * Only the two settings carry a body; the three acts (mark paid, verify) send
 * nothing, because what they do is fixed by the route and the run they land
 * on. There is no schema for the read: `apiClient.get<T>` is a type assertion
 * and not a parse, and adding a parse here would be the only one on the
 * console's platform reads.
 */

/**
 * §4: "Days 29-31 aren't offered, so every month has a pay day."
 *
 * The same 1–28 the server's `HandoutPayDay::assertDay()` enforces. Both ends
 * check it: this one so the button can refuse before a round trip, that one
 * because a client-side check is never the control.
 */
export const savePayDaySchema = z.object({
  day_of_month: z.number().int().min(1).max(28),
})

/**
 * §4: "Use a rate between 0 and 50%" / "at most two decimal places".
 *
 * SENT AS A STRING, deliberately. The server validates what was TYPED, and a
 * number here would make 10.005 indistinguishable from 10.01 before the rule
 * that refuses it ever runs. The messages below are §4's own, so the field can
 * say them without waiting for the server to.
 */
export const saveShareRateSchema = z.object({
  percent: z
    .string()
    .trim()
    .min(1, "Enter a percentage.")
    .refine((v) => /^\d+(\.\d{1,2})?$/.test(v), {
      message: "Use at most two decimal places.",
    })
    .refine((v) => Number(v) >= 0 && Number(v) <= 50, {
      message: "Use a rate between 0 and 50%.",
    }),
})

export type SavePayDayPayload = z.infer<typeof savePayDaySchema>
export type SaveShareRatePayload = z.infer<typeof saveShareRateSchema>
