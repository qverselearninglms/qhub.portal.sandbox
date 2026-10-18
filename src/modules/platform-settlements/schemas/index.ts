import { z } from "zod"

/**
 * Money, as this API sends it: an INTEGER in minor units (kobo), and freely
 * NEGATIVE — a refund line, or a month that nets backwards. Never a float,
 * never assumed to be positive.
 */
const minorAmount = z.number().int()

/**
 * The statuses a month moves through. The wire type is a plain string, so the
 * schemas keep it one; this is the list for a later surface to switch on.
 */
export const SETTLEMENT_STATUSES = [
  "DRAFT",
  "ISSUED",
  "REMITTED",
  "VOID",
] as const

/** Who carries the gateway fee. Also a plain string on the wire. */
export const GATEWAY_FEE_BEARERS = ["school", "qverse"] as const

/**
 * The month's totals. Every one of them is a SIGNED integer kobo amount —
 * there is no non-negative figure on this object.
 *
 * `catchall` keeps any key the server adds without a schema change, and types
 * it as the same signed integer.
 */
export const settlementFiguresSchema = z
  .object({
    /** Negative on a month whose refunds exceeded its collections. */
    grossMinor: minorAmount,
    gatewayFeeMinor: minorAmount,
    /** Follows gross: negative when the month ran backwards. */
    commissionMinor: minorAmount,
    /** Negative when the month nets backwards. */
    netMinor: minorAmount,
    /** Negative when a month is carried forward. */
    carriedMinor: minorAmount,
  })
  .catchall(minorAmount)

/**
 * One payment on the month.
 *
 * Permissive by design (`passthrough`): a field added server-side arrives on
 * the row rather than failing the parse of the whole statement.
 */
export const settlementLineSchema = z
  .object({
    paymentId: z.number(),
    paymentReference: z.string(),
    invoiceNumber: z.string(),
    payerName: z.string().nullable(),
    matricNumber: z.string().nullable(),
    feeName: z.string(),
    settlementCategory: z.string(),
    eventAt: z.string(),
    late: z.string().nullable(),
    refund: z.boolean().optional(),
    invoiceAmountMinor: minorAmount,
    paidMinor: minorAmount,
    schoolShareMinor: minorAmount,
    gatewayFeeMinor: minorAmount,
    commissionBps: z.number().int(),
    commissionMinor: minorAmount,
    netMinor: minorAmount,
    payerBoreCharge: z.boolean().optional(),
  })
  .passthrough()

/** One month of settlement, as the read and all three acts return it. */
export const settlementStatementSchema = z.object({
  period: z.string(),
  status: z.string(),
  /** Composed server-side; rendered verbatim. */
  statusLabel: z.string(),
  reference: z.string().nullable(),
  carriedForward: z.boolean(),
  closedWithNothingToRemit: z.boolean(),
  closedNettingToZero: z.boolean(),
  /** True once issued: the figures are frozen. */
  pinned: z.boolean(),
  /** A composed history sentence. Rendered verbatim, never re-worded. */
  auditSentence: z.string().nullable(),
  gatewayFeeBearer: z.string(),
  remitTo: z.string().nullable(),
  payableTo: z.string().nullable(),
  shortName: z.string().nullable(),
  figures: settlementFiguresSchema,
  lines: z.array(settlementLineSchema),
  directPaid: z.array(z.record(z.string(), z.unknown())),
  issuedAt: z.string().nullable(),
  issuedByName: z.string().nullable(),
  remittedAt: z.string().nullable(),
  remittedReference: z.string().nullable(),
})

/**
 * One row of the index — a SUMMARY, not a month.
 *
 * `RemittanceStatementMonths::all()` emits exactly these seven keys and
 * nothing else: no `lines`, no `figures`, no `payableTo`, no `remitTo`, no
 * `shortName`, no `pinned`, no `auditSentence`. It is a separate schema from
 * `settlementStatementSchema` rather than a partial of it because the repo
 * does not parse responses — a list typed as the full month would degrade
 * silently to wrong types at every call site instead of throwing.
 */
export const settlementStatementSummarySchema = z.object({
  period: z.string(),
  status: z.string(),
  /** Composed server-side — includes the line count. Rendered verbatim. */
  statusLabel: z.string(),
  carriedForward: z.boolean(),
  /**
   * Signed integer kobo. Computed live for a month with no issued statement,
   * so it is present and meaningful on a DRAFT row too.
   */
  netMinor: minorAmount,
  reference: z.string().nullable(),
  /** ISO, null until the month is issued. */
  issuedAt: z.string().nullable(),
})

/** The index: a bare array of summary rows, with no `{ data }` envelope. */
export const settlementStatementListSchema = z.array(
  settlementStatementSummarySchema
)

/** POST …/issue takes no body. */
export const issueStatementSchema = z.object({})

/**
 * POST …/remittance — the bank transfer reference.
 *
 * `TenantStatementService::REFERENCE_MAX = 60`, measured with `mb_strlen` on
 * the TRIMMED string: 60 characters, not 60 bytes. Trimming first is what
 * makes the client agree with the server on both ends — a whitespace-only
 * reference trims to empty and fails `min(1)` here, as the server refuses it
 * with STATEMENT_REFERENCE_REQUIRED.
 */
export const recordRemittanceSchema = z.object({
  reference: z.string().trim().min(1).max(60),
})

/** POST …/withdrawal — why the issued month is being withdrawn. */
export const withdrawStatementSchema = z.object({
  reason: z.string().min(1),
})

/**
 * Every refusal this module can be handed, by the status it arrives as.
 *
 * A caller switches on the CODE and never on the message: the message is
 * composed server-side for the operator and is the sentence to show — there is
 * no client-side copy for any of these.
 */
export const SETTLEMENT_REFUSAL_CODES = [
  // 403 — four-eyes: this person may not perform this act on this statement.
  "STATEMENT_ISSUER_CANNOT_REMIT",
  "STATEMENT_ISSUER_CANNOT_VOID",
  "STATEMENT_VOIDER_CANNOT_REISSUE",
  "STATEMENT_ISSUER_CANNOT_REFUND",
  // 404
  "STATEMENT_PERIOD_INVALID",
  // 409
  "STATEMENT_MOVE_NOT_ALLOWED",
  "STATEMENT_MONTH_NOT_OVER",
  "STATEMENT_PREVIOUS_MONTH_NOT_ISSUED",
  "STATEMENT_LATER_MONTH_ISSUED",
  "STATEMENT_NOTHING_TO_REMIT",
  "STATEMENT_NO_REMIT_ACCOUNT",
  "STATEMENT_CHARGE_PAYER_UNKNOWN",
  "BURSARY_NO_CONTACT",
  // 422
  "STATEMENT_REFERENCE_REQUIRED",
  "STATEMENT_REFERENCE_TOO_LONG",
  "STATEMENT_VOID_REASON_REQUIRED",
  "STATEMENT_PIN_NOT_ALLOWED",
  "BURSARY_NAME_REQUIRED",
  "BURSARY_EMAIL_INVALID",
] as const

/** The wire shape of a refusal: `{ message, error: { code } }`. */
export const settlementRefusalEnvelopeSchema = z.object({
  message: z.string(),
  error: z.object({ code: z.enum(SETTLEMENT_REFUSAL_CODES) }),
})
