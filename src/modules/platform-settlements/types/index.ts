import type { z } from "zod"

import type {
  GATEWAY_FEE_BEARERS,
  SETTLEMENT_REFUSAL_CODES,
  SETTLEMENT_STATUSES,
  issueStatementSchema,
  recordRemittanceSchema,
  settlementFiguresSchema,
  settlementLineSchema,
  settlementRefusalEnvelopeSchema,
  settlementStatementListSchema,
  settlementStatementSchema,
  settlementStatementSummarySchema,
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
export type WithdrawStatementPayload = z.infer<typeof withdrawStatementSchema>

export type SettlementRefusalEnvelope = z.infer<
  typeof settlementRefusalEnvelopeSchema
>

/** `status` is a string on the wire; this is the set it is drawn from. */
export type SettlementStatus = (typeof SETTLEMENT_STATUSES)[number]
export type GatewayFeeBearer = (typeof GATEWAY_FEE_BEARERS)[number]
export type SettlementRefusalCode = (typeof SETTLEMENT_REFUSAL_CODES)[number]
