import { errorStatus } from "@/lib/api-error"
import apiClient from "@/lib/clients/apiClient"

/**
 * Billing → "Fee schedule · {session}" (bundle 68, README:1574-1585; drawn at
 * IP:1360-1394, state at IP:3216-3243).
 *
 * "Each programme TYPE (degree, PGD, business school, certificate, …) carries
 * its own fee schedule … A fee left unset renders 'not set — refuses to
 * charge' … A student is only ever charged their own programme type's fees."
 *
 * Two calls: what each of this institution's programme types costs this
 * session, and setting one of those amounts. Nothing here opens an invoice or
 * touches a payment — the write is the fee type's amount and the audit row
 * beside it, and it "applies from the next charge" (IP:1392).
 *
 * MINOR UNITS ON THE WIRE, BOTH WAYS. `amountMinor` is kobo, as everywhere
 * else in this module, while the card draws and the bursar types MAJOR units
 * — ₦45,000. The two are converted in `@/modules/portal/data/feeSchedule`
 * (`saveRequest` on the way out, `formatExact` on the way in) and nowhere
 * else: a draft of "50000" forwarded as `amountMinor` would be ₦500.00, a
 * figure the server has no way to tell from a deliberate one.
 */

/** One row of one group: a fee this programme type's students can be charged. */
export type WireScheduleFee = {
  id: number
  name: string
  /** Kobo, and null — never 0 — for a fee nobody has priced (IP:3233). */
  amountMinor: number | null
  /** Which money that figure is in; the card's formatter needs it. */
  currency: string
  /** "On admission" · "Each session" · "Per module" · "On enrolment". */
  when: string | null
  /**
   * False for a fee the institution deactivated. Its amount is still listed
   * — the schedule says what it WOULD charge — and it is the reader's only
   * explanation for why a charge under that name refuses.
   */
  isActive: boolean
}

/** One programme type, with the meta line drawn beside its name (IP:3217). */
export type WireScheduleGroup = {
  /** The display name: "Degree (Undergraduate)". */
  type: string
  /**
   * The key the WRITE is made against — "DEGREE" — which is not the display
   * name above it. `setAmount` sends this and never `type`.
   */
  typeKey: string
  programmeCount: number
  studentCount: number
  /** "24 programmes · 8,412 students", composed server-side. */
  meta: string
  fees: WireScheduleFee[]
}

export type WireFeeSchedule = {
  /** "2026/2027" — the card's title states it; null when none is active. */
  session: string | null
  sessionId: number | null
  groups: WireScheduleGroup[]
}

/**
 * What a set answers with.
 *
 * `fee.id` MAY DIFFER from the id that was patched: an institution-wide fee
 * row edited from one group's card is SPLIT rather than overwritten, so the
 * amount belongs to this type alone and the other types keep theirs
 * (FeeScheduleService::copyFor). Nothing may key off the id it sent — the
 * card re-reads itself after a save, which is the other half of the same
 * rule.
 */
export type ScheduleAmountSet = {
  typeKey: string
  fee: WireScheduleFee
}

/** The body of a set, in the units the endpoint validates. */
export type SetFeeAmount = {
  feeTypeId: number
  /** The group's `typeKey`, required — omitting it is a 422, not a default. */
  programCategory: string
  /** Kobo. Null clears the fee back to "not set — refuses to charge". */
  amountMinor: number | null
}

const AUTH = { access_token: true } as const

export const feeScheduleApi = {
  /**
   * The schedule for the institution's active session.
   *
   * No `session` parameter is sent: the endpoint defaults to the active one,
   * which is the session the card's own title states, and the card has no
   * drawn control for choosing another.
   */
  list: () => apiClient.get<WireFeeSchedule>("/fees/schedule", AUTH),

  /**
   * "Changing a fee never touches invoices already issued — it applies from
   * the next charge. Every change is logged with your name." (IP:1392.)
   *
   * `amountMinor` is KOBO. The card's editor is digits in naira and multiplies
   * on the way here (`saveRequest`); nothing else may call this with a figure
   * a person typed.
   */
  setAmount: ({ feeTypeId, programCategory, amountMinor }: SetFeeAmount) =>
    apiClient.patch<ScheduleAmountSet>(
      `/fees/schedule/${feeTypeId}`,
      { programCategory, amountMinor },
      AUTH
    ),
}

export const feeScheduleKeys = {
  all: ["fees", "schedule"] as const,
}

/**
 * A refusal is an answer, not a fault worth asking four times for.
 *
 * The read is gated on fees.read and never a self-scoped caller
 * (AuthorizesFee::requireStaff), which several accounts that reach Billing do
 * not hold. Under the app-wide default (retry: 3, Providers.tsx) each of them
 * would spend four round-trips on a 403 the first answer already gave. This
 * is the held queue's rule on the card above it, kept identical.
 */
export function retryScheduleRead(attempts: number, error: unknown): boolean {
  return errorStatus(error) !== 403 && attempts < 1
}

export const feeScheduleQueryOptions = {
  list: () => ({
    queryKey: feeScheduleKeys.all,
    queryFn: () => feeScheduleApi.list(),
    retry: retryScheduleRead,
  }),
}
