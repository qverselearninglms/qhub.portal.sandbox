import type { z } from "zod"

import type {
  GATEWAY_FEE_BEARERS,
  OUTSTANDING_INVOICE_STATUSES,
  REVENUE_SCHOOL_STATUSES,
  SETTLEMENT_REFUSAL_CODES,
  SETTLEMENT_STATUSES,
  answeredRevenueSchoolSchema,
  estateOutstandingSchema,
  estateRevenueBySourceSchema,
  estateRevenueCsvQuerySchema,
  estateRevenueFeeSourceSchema,
  estateRevenueMonthSchema,
  estateRevenueQuerySchema,
  estateRevenueSchema,
  estateRevenueSchoolSchema,
  estateRevenueTotalsSchema,
  incompleteRevenueSchoolSchema,
  issueStatementSchema,
  outstandingInvoiceRowSchema,
  recordedRefundSchema,
  recordRemittanceSchema,
  recordStatementRefundSchema,
  settlementFiguresSchema,
  settlementLineSchema,
  settlementRefusalEnvelopeSchema,
  settlementStatementListSchema,
  settlementStatementSchema,
  settlementStatementSummarySchema,
  unreachableRevenueSchoolSchema,
  withdrawStatementSchema,
} from "@/modules/platform-settlements/schemas"

export type SettlementFigures = z.infer<typeof settlementFiguresSchema>
export type SettlementLine = z.infer<typeof settlementLineSchema>

/** One full month, from the read and from all three acts. */
export type SettlementStatement = z.infer<typeof settlementStatementSchema>

/**
 * One row of the index. Seven keys, and NOT a `SettlementStatement`: it has
 * no lines, no figures and no remittance detail.
 */
export type SettlementStatementSummary = z.infer<
  typeof settlementStatementSummarySchema
>
export type SettlementStatementList = z.infer<
  typeof settlementStatementListSchema
>

export type IssueStatementPayload = z.infer<typeof issueStatementSchema>
export type RecordRemittancePayload = z.infer<typeof recordRemittanceSchema>
export type RecordStatementRefundPayload = z.infer<
  typeof recordStatementRefundSchema
>
export type RecordedRefund = z.infer<typeof recordedRefundSchema>
export type WithdrawStatementPayload = z.infer<typeof withdrawStatementSchema>

export type SettlementRefusalEnvelope = z.infer<
  typeof settlementRefusalEnvelopeSchema
>

/** `status` is a string on the wire; this is the set it is drawn from. */
export type SettlementStatus = (typeof SETTLEMENT_STATUSES)[number]
export type GatewayFeeBearer = (typeof GATEWAY_FEE_BEARERS)[number]
export type SettlementRefusalCode = (typeof SETTLEMENT_REFUSAL_CODES)[number]

/* -------------------------------------------------------------------------
 * Estate revenue
 * ---------------------------------------------------------------------- */

export type EstateRevenueQuery = z.infer<typeof estateRevenueQuerySchema>

/** The CSV's query — the same two months, and no `schools`. */
export type EstateRevenueCsvQuery = z.infer<typeof estateRevenueCsvQuerySchema>

/** A school that answered, and therefore HAS figures. */
export type AnsweredRevenueSchool = z.infer<typeof answeredRevenueSchoolSchema>

/** Its database did not open. The retryable kind of missing. */
export type UnreachableRevenueSchool = z.infer<
  typeof unreachableRevenueSchoolSchema
>

/** It answered and could not be priced. Retrying changes nothing. */
export type IncompleteRevenueSchool = z.infer<
  typeof incompleteRevenueSchoolSchema
>

/**
 * The two kinds of missing school, as one type for the places that genuinely
 * treat them alike (counting them, listing their slugs). It is NOT the type
 * for a strip that offers Retry: only `UnreachableRevenueSchool` is.
 */
export type MissingRevenueSchool =
  | UnreachableRevenueSchool
  | IncompleteRevenueSchool

/** Discriminated on `status`: only `"ok"` narrows the figures to present. */
export type EstateRevenueSchool = z.infer<typeof estateRevenueSchoolSchema>

export type EstateRevenueTotals = z.infer<typeof estateRevenueTotalsSchema>
export type EstateRevenueFeeSource = z.infer<
  typeof estateRevenueFeeSourceSchema
>
export type EstateRevenueBySource = z.infer<typeof estateRevenueBySourceSchema>
export type EstateRevenueMonth = z.infer<typeof estateRevenueMonthSchema>
export type OutstandingInvoiceRow = z.infer<typeof outstandingInvoiceRowSchema>
export type EstateOutstanding = z.infer<typeof estateOutstandingSchema>

/**
 * The whole read. `totals`, `bySource`, `months` and `outstanding` are null
 * when no school answered — null, never zero.
 */
export type EstateRevenue = z.infer<typeof estateRevenueSchema>

export type RevenueSchoolStatus = (typeof REVENUE_SCHOOL_STATUSES)[number]
export type OutstandingInvoiceStatus =
  (typeof OUTSTANDING_INVOICE_STATUSES)[number]
