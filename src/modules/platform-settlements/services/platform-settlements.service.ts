import apiClient from "@/lib/clients/apiClient"
import {
  issueStatementSchema,
  recordRemittanceSchema,
  withdrawStatementSchema,
} from "@/modules/platform-settlements/schemas"
import type {
  RecordRemittancePayload,
  SettlementStatement,
  SettlementStatementSummary,
  WithdrawStatementPayload,
} from "@/modules/platform-settlements/types"

const AUTH = { access_token: true } as const

/** `/api/v1` is already in the client's base URL (see global.config). */
const statementsPath = (tenantId: number) =>
  `/platform/tenants/${tenantId}/statements`

const periodPath = (tenantId: number, period: string) =>
  `${statementsPath(tenantId)}/${period}`

/*
 * These six routes answer with a BARE body — `response()->json($work())`, and
 * nothing in the `api` group wraps it. So no `{ data }` unwrapping anywhere
 * in this service, unlike the console's other platform reads.
 */

export const platformSettlementsService = {
  /**
   * Every month the tenant has, as SUMMARY rows — seven keys each, not whole
   * statements. Needs `settlements.read`.
   */
  listStatements: (tenantId: number): Promise<SettlementStatementSummary[]> =>
    apiClient.get<SettlementStatementSummary[]>(statementsPath(tenantId), AUTH),

  /** One whole month. Needs `settlements.read`. */
  getStatement: (
    tenantId: number,
    period: string
  ): Promise<SettlementStatement> =>
    apiClient.get<SettlementStatement>(periodPath(tenantId, period), AUTH),

  /**
   * The month as a CSV attachment, returned as the file itself.
   *
   * A blob rather than a plain `<a href>`: the API needs the bearer and a link
   * carries no headers (platform-reports' `download` makes the same call for
   * the same reason). It stops at the file — handing it to the browser is the
   * surface's business, and no download surface is designed yet.
   */
  statementCsv: (tenantId: number, period: string): Promise<Blob> =>
    apiClient.get<Blob>(`${periodPath(tenantId, period)}/csv`, {
      ...AUTH,
      responseType: "blob",
    }),

  /** Issue the month — pins the figures. Needs `settlements.issue`. */
  issueStatement: (
    tenantId: number,
    period: string
  ): Promise<SettlementStatement> =>
    apiClient.post<SettlementStatement, Record<string, never>>(
      `${periodPath(tenantId, period)}/issue`,
      issueStatementSchema.parse({}),
      AUTH
    ),

  /** Record the bank transfer. Needs `settlements.remit`. */
  recordRemittance: (
    tenantId: number,
    period: string,
    payload: RecordRemittancePayload
  ): Promise<SettlementStatement> =>
    apiClient.post<SettlementStatement, RecordRemittancePayload>(
      `${periodPath(tenantId, period)}/remittance`,
      recordRemittanceSchema.parse(payload),
      AUTH
    ),

  /** Withdraw an issued month. Needs `settlements.issue`. */
  withdrawStatement: (
    tenantId: number,
    period: string,
    payload: WithdrawStatementPayload
  ): Promise<SettlementStatement> =>
    apiClient.post<SettlementStatement, WithdrawStatementPayload>(
      `${periodPath(tenantId, period)}/withdrawal`,
      withdrawStatementSchema.parse(payload),
      AUTH
    ),
}

/**
 * `statement()` is a child of `statements()`, so invalidating the tenant's
 * index also invalidates every month cached under it — which is what an act
 * needs, since it changes that month AND the list it sits in.
 */
export const platformSettlementKeys = {
  all: ["platform-settlements"] as const,
  statements: (tenantId: number) =>
    [...platformSettlementKeys.all, "statements", tenantId] as const,
  statement: (tenantId: number, period: string) =>
    [...platformSettlementKeys.statements(tenantId), period] as const,
}
