import { z } from "zod"

/**
 * Waivers and discount codes — the two writable halves of the Settlements
 * tab's third card group (Settlements.dc.html:158-204).
 *
 * BOTH INDEXES ARE WRAPPED, `{ data, meta }`, and that is the one thing most
 * likely to be got wrong here: the settlements routes beside them answer a
 * BARE body, so a client that assumes one envelope for the whole surface
 * reads `undefined` for the rows and renders an empty card with no error.
 * `TenantWaiverService:137` and `TenantDiscountCodeService:127` both declare
 * the wrapper in their own `@return`.
 *
 * Nothing here is parsed at runtime — these schemas are the written record
 * of the wire, read through `z.infer`, so every nullable is checked against
 * the emitting line rather than against a sample response.
 */

/**
 * One entry in the adjustment log.
 *
 * `sentence` IS COMPOSED SERVER-SIDE by `AdjustmentLogSentences` and
 * rendered verbatim — the card, a later export and anything else must not
 * word one grant three ways. It is never null: the read filters to the six
 * actions the registry knows, so there is no entry it cannot speak for.
 *
 * `at` is an ISO instant and NOT a formatted date, because this console
 * renders every date in Lagos and has a sweep that fails a surface which
 * formats one any other way.
 */
export const adjustmentLogEntrySchema = z
  .object({
    id: z.number(),
    sentence: z.string(),
    action: z.string(),
    by: z.string().nullable(),
    at: z.string().nullable(),
  })
  .passthrough()

export const adjustmentLogSchema = z.object({
  data: z.array(adjustmentLogEntrySchema),
  meta: z.record(z.string(), z.unknown()),
})

/**
 * One fee, as the two composers' selects offer it.
 *
 * TWO FLAGS AND NOT ONE, because they default OPPOSITE WAYS and answer
 * different questions: `allows_waivers` is TRUE unless a school says
 * otherwise, `allows_codes` is FALSE unless it does. A select built from
 * one of them is wrong for the other composer.
 */
export const feeOptionSchema = z
  .object({
    id: z.number(),
    name: z.string(),
    category: z.string().nullable(),
    isActive: z.boolean(),
    allowsWaivers: z.boolean(),
    allowsCodes: z.boolean(),
  })
  .passthrough()

export const feeOptionListSchema = z.object({
  data: z.array(feeOptionSchema),
  meta: z.record(z.string(), z.unknown()),
})

/**
 * One student on the admission list.
 *
 * `registered` decides whether a waiver written now can still reach an
 * invoice — an already-raised one is never rewritten — which is the same
 * fact the waiver list shows after the event.
 */
export const admissionStudentSchema = z
  .object({
    matricNumber: z.string(),
    surname: z.string().nullable(),
    firstName: z.string().nullable(),
    registered: z.boolean(),
  })
  .passthrough()

export const admissionStudentListSchema = z.object({
  data: z.array(admissionStudentSchema),
  meta: z.record(z.string(), z.unknown()),
})

/**
 * `FeeWaiver::KINDS` — the two things a reduction can be called.
 *
 * CAPITALISED ON THE WIRE, and that is not a display choice: the constants
 * ARE "Scholarship" and "Waiver" (FeeWaiver:25-31), the controller validates
 * `Rule::in(FeeWaiver::KINDS)`, and the row comes back carrying the same
 * string the card prints. Sending the lowercase form is a 422.
 *
 * This file had them lowercase first, by analogy with `DISCOUNT_MODES` just
 * below — which really is lowercase. Two enums in one module with opposite
 * casing, which is why neither is assumed and both are pinned.
 */
export const WAIVER_KINDS = ["Scholarship", "Waiver"] as const

/**
 * `FeeWaiver::PERCENTS` — the four the server will accept, and no others.
 *
 * A closed set rather than a number, because `Rule::in(FeeWaiver::PERCENTS)`
 * refuses anything else: offering a free-text percentage would be offering
 * a 422.
 */
export const WAIVER_PERCENTS = [25, 50, 75, 100] as const

/**
 * `FeeDiscountCode::MODES` — LOWERCASE on the wire (`FeeAdjustments:79-81`),
 * unlike `WAIVER_KINDS` directly above. Checked, not inferred.
 */
export const DISCOUNT_MODES = ["pct", "flat"] as const

/**
 * One waiver (`TenantWaiverService::row`, :228-241).
 *
 * `feeTypeId` null means EVERY fee, which `coversEveryFee` says in a boolean
 * so no surface has to infer it from the null. `feeName` is null for the
 * same reason and also when the fee has since been deleted.
 *
 * `grantedByName` is the actor's name as the row KEPT it — a copy taken at
 * grant time, not a join, so it survives the account being removed. Null
 * only on a row written before the column existed.
 */
export const waiverSchema = z
  .object({
    id: z.number(),
    matricNumber: z.string(),
    feeTypeId: z.number().nullable(),
    feeName: z.string().nullable(),
    coversEveryFee: z.boolean(),
    percent: z.number().int(),
    kind: z.string(),
    reason: z.string(),
    grantedByName: z.string().nullable(),
    /** ISO 8601. */
    grantedAt: z.string().nullable(),
    /**
     * WHETHER THIS MATRIC HAS ALREADY REGISTERED, and so whether the waiver
     * can still reach an invoice.
     *
     * Added by the INDEX and not by `row()` (TenantWaiverService:158-160):
     * the index reads the registered matrics once and folds the flag onto
     * every row, because asking per row would be a query per waiver. Reading
     * only `row()` misses it — which is how it was missed here first time.
     *
     * The card turns it into "· already registered — applies to future
     * invoices only", which is the whole reason a waiver that changes
     * nothing today is still worth granting.
     */
    alreadyRegistered: z.boolean(),
  })
  .passthrough()

export const waiverListSchema = z.object({
  data: z.array(waiverSchema),
  meta: z.record(z.string(), z.unknown()),
})

/**
 * One discount code (`TenantDiscountCodeService::row`, :271-286).
 *
 * `value` IS A DISPLAY STRING and not a number — `displayValue()` composes
 * it, so a percentage and a flat amount arrive already spelled the way they
 * should be read. A surface doing arithmetic on it is reading the wrong
 * field.
 *
 * `maxUses` is 0 for unlimited, which is why it is not nullable.
 * `expiresOn` is a bare date (`Y-m-d`), not an instant: a code expires on a
 * day, and attaching a time would make it expire at a different moment in
 * every timezone the console is read from.
 */
export const discountCodeSchema = z
  .object({
    id: z.number(),
    code: z.string(),
    feeTypeId: z.number().nullable(),
    feeName: z.string().nullable(),
    coversEveryFee: z.boolean(),
    mode: z.string(),
    value: z.string(),
    /** 0 means unlimited. */
    maxUses: z.number().int(),
    timesUsed: z.number().int(),
    /** `Y-m-d`, or null for a code that does not expire. */
    expiresOn: z.string().nullable(),
    isActive: z.boolean(),
    createdByName: z.string().nullable(),
    createdAt: z.string().nullable(),
  })
  .passthrough()

export const discountCodeListSchema = z.object({
  data: z.array(discountCodeSchema),
  meta: z.record(z.string(), z.unknown()),
})

/**
 * Granting a waiver (`PlatformTenantWaiverController::store`, :46-57).
 *
 * `reason` IS NOT `required` ON THE SERVER AND IS NOT OPTIONAL HERE. The
 * controller takes it as a length rule only and refuses emptiness with a
 * TYPED code carrying the drawn sentence — "Give a reason — it's printed on
 * the student's invoice and the school's statement." — because Laravel's own
 * `required` trims, and would answer that same mistake with a different
 * envelope and no drawn copy. Sending a blank one is therefore a legitimate
 * request that gets a designed refusal, so the client must be able to make
 * it; what it must not do is send the key absent.
 */
export const grantWaiverSchema = z.object({
  matricNumber: z.string().min(1).max(30),
  /** Null covers every fee. */
  feeTypeId: z.number().int().min(1).nullable(),
  percent: z.number().int(),
  kind: z.string(),
  reason: z.string(),
})

/** Issuing a code (`PlatformTenantDiscountCodeController::store`, :47-52). */
export const issueDiscountCodeSchema = z.object({
  code: z.string().min(1).max(32),
  feeTypeId: z.number().int().min(1).nullable(),
  mode: z.string(),
  value: z.number(),
  /** 0 is unlimited; the server defaults it when the key is absent. */
  maxUses: z.number().int().min(0).optional(),
  expiresOn: z.string().nullable().optional(),
})

/** `PATCH …/discount-codes/{code}` — the switch, and nothing else. */
export const switchDiscountCodeSchema = z.object({
  isActive: z.boolean(),
})

/**
 * What a DELETE actually did (`TenantDiscountCodeService:229-234`).
 *
 * THE DELETE IS TWO-PATHED and the caller cannot know which path it took
 * before asking: a code that has been USED is switched off and kept, so the
 * record of who got a discount survives; an unused one is deleted outright.
 * The server decides and says which, and `timesUsed` is read BEFORE anything
 * changed so the sentence can name the count.
 *
 * A surface that assumed "delete" and said so would tell an operator a code
 * is gone while it is sitting switched off in the list below.
 */
export const DELETE_OUTCOMES = ["deleted", "switched_off"] as const

export const deleteDiscountCodeResultSchema = z
  .object({
    outcome: z.string(),
    timesUsed: z.number().int(),
    code: discountCodeSchema.nullable(),
  })
  .passthrough()
