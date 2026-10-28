import { z } from "zod"

import {
  ACCESS_WAYS,
  COLLECTION_MODES,
  WAYS_TO_PAY,
  type FeeCollectionUpdate,
} from "../types"

/**
 * WHAT THE FEE-COLLECTION PUT WILL ACCEPT — mirrored from
 * `PlatformTenantFeeCollectionController::update`, rule for rule.
 *
 * ===================================================================
 * THE REFUSAL SENTENCES ARE THE CANVAS'S, AND THE SERVER'S
 * ===================================================================
 * `Fee Collection.dc.html:39` writes the bank card's error slot and picks
 * between two sentences; the controller holds the same two as
 * `SAY_ACCOUNT_NUMBER` and `SAY_BANK_AND_NAME`, and `SAY_A_WAY_TO_PAY` for an
 * emptied set. They are repeated below so that a value this schema refuses
 * and a value the server refuses read as ONE rule — the alternative is a
 * screen and an API telling an operator two different things about one
 * mistake, which is exactly what the controller's own comment says it was
 * written to avoid.
 *
 * WHAT THIS DOES NOT MAKE THE CLIENT: the author of a refusal. When a request
 * does go out and comes back 422, the sentence shown is the one the SERVER
 * sent (`{ message, error: { code } }`, read through
 * `envelopeMessage`/`serverWords`) and never this file's copy of it. These
 * messages exist so the form can refuse a value before sending it, in the
 * same words.
 *
 * ===================================================================
 * NOTHING HERE PARSES A RESPONSE
 * ===================================================================
 * The read's shape is written down in `../types` and taken on trust, the way
 * `platform-adjustments/schemas` records: every nullable there is checked
 * against the line that emits it. This file is the REQUEST side only.
 */

/** `PlatformTenantFeeCollectionController::SAY_ACCOUNT_NUMBER`. */
export const SAY_ACCOUNT_NUMBER =
  "Enter the 10-digit account number — students copy it from their app."

/** `PlatformTenantFeeCollectionController::SAY_BANK_AND_NAME`. */
export const SAY_BANK_AND_NAME =
  "Students need the bank and account name to pay."

/** `PlatformTenantFeeCollectionController::SAY_A_WAY_TO_PAY`. */
export const SAY_A_WAY_TO_PAY = "Keep at least one way to pay."

export const collectionModeSchema = z.enum(COLLECTION_MODES)

export const accessWaySchema = z.enum(ACCESS_WAYS)

export const wayToPaySchema = z.enum(WAYS_TO_PAY)

/**
 * A NUBAN: exactly ten digits, and never arithmetic.
 *
 * BOTH RULES, as the controller has both (`size:10` and
 * `regex:/^[0-9]{10}$/`) and both carrying the same sentence. One would do for
 * the shape — the regex already fixes the length — but a nine-digit value and
 * a ten-character value with a letter in it are the same mistake to an
 * operator, and the controller answers them with one sentence. So does this.
 */
export const bankAccountNumberSchema = z
  .string()
  .length(10, { message: SAY_ACCOUNT_NUMBER })
  .regex(/^[0-9]{10}$/, { message: SAY_ACCOUNT_NUMBER })

/**
 * The access rate, in KOBO.
 *
 * AN INTEGER, AND 0 IS ALLOWED. A school Qverse has waived the access charge
 * for is a real arrangement, and the controller is explicit that the refusal
 * which would otherwise catch a zero belongs to the contract and not to this
 * endpoint. The ceiling is the controller's `max:100000000`.
 */
export const accessRateMinorSchema = z.number().int().min(0).max(100_000_000)

/**
 * The PUT body.
 *
 * EVERY KEY OPTIONAL, because every server rule is `sometimes` and the drawn
 * screen writes one key per click. The three bank fields are nullable, so
 * clearing one is a sendable request.
 *
 * `waysToPay` CARRIES A MINIMUM THE VALIDATOR DOES NOT. The server's rules
 * stop at `array` + `in`; an emptied set is refused one step later, by the
 * typed `COLLECTION_NO_WAY_TO_PAY` guard, in `SAY_A_WAY_TO_PAY`'s words —
 * asked of the stored column rather than of `waysToPay()`, which exists to
 * never answer "none" and so could never fail. The canvas refuses the same
 * thing at the same moment, before any request (`:41`: unchecking the last
 * chip says "Keep at least one way to pay." and nothing is sent). So `min(1)`
 * here is that drawn refusal, not an extra rule of this file's.
 */
export const updateFeeCollectionSchema = z.object({
  mode: collectionModeSchema.optional(),
  accessVia: accessWaySchema.optional(),
  accessRateMinor: accessRateMinorSchema.optional(),

  bankName: z.string().max(120).nullable().optional(),
  bankAccountNumber: bankAccountNumberSchema.nullable().optional(),
  bankAccountName: z.string().max(160).nullable().optional(),

  waysToPay: z
    .array(wayToPaySchema)
    .min(1, { message: SAY_A_WAY_TO_PAY })
    .optional(),
})

/**
 * The one-line pin that the schema and the wire type cannot drift apart: a
 * schema whose output is not a legal PUT body stops compiling here.
 */
const _wireBody: z.ZodType<FeeCollectionUpdate> = updateFeeCollectionSchema

/**
 * The two refusals this endpoint can answer, by code.
 *
 * A caller switches on the CODE and renders the server's `message`: both
 * sentences are composed for the operator server-side, and the client's own
 * copies above exist only to refuse a value before it is sent.
 */
export const COLLECTION_REFUSAL_CODES = [
  /** 422 — a school-collecting mode with no account named in full. */
  "COLLECTION_BANK_NOT_SET",
  /** 422 — an explicitly empty set of ways to pay, in any mode. */
  "COLLECTION_NO_WAY_TO_PAY",
] as const

export type CollectionRefusalCode = (typeof COLLECTION_REFUSAL_CODES)[number]

/** The wire shape of a refusal: `{ message, error: { code } }`. */
export const collectionRefusalEnvelopeSchema = z.object({
  message: z.string(),
  error: z.object({ code: z.enum(COLLECTION_REFUSAL_CODES) }),
})

/**
 * WHICH BANK SENTENCE, chosen as the canvas chooses it.
 *
 * `Fee Collection.dc.html:39` computes one error slot for the bank card:
 * the account-number sentence when the number is not ten digits, the
 * bank-and-name sentence otherwise, and nothing when all three fields are
 * filled. The controller picks between the same two the same way (:217-219).
 *
 * It is here rather than in a component because it is a rule and not a
 * layout, and because the console and the server must not disagree about
 * which of two sentences a half-filled account deserves.
 */
export function drawnBankError(bank: {
  name: string | null
  accountNumber: string | null
  accountName: string | null
}): string | null {
  if (!bankAccountNumberSchema.safeParse(bank.accountNumber ?? "").success) {
    return SAY_ACCOUNT_NUMBER
  }

  const named =
    (bank.name ?? "").trim() !== "" && (bank.accountName ?? "").trim() !== ""

  return named ? null : SAY_BANK_AND_NAME
}
