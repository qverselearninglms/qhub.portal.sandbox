import apiClient from "@/lib/clients/apiClient"
import {
  estateRevenueCsvQuerySchema,
  estateRevenueQuerySchema,
  issueStatementSchema,
  recordRemittanceSchema,
  recordStatementRefundSchema,
  withdrawStatementSchema,
} from "@/modules/platform-settlements/schemas"
import type {
  EstateRevenue,
  EstateRevenueCsvQuery,
  EstateRevenueQuery,
  RecordedRefund,
  RecordRemittancePayload,
  RecordStatementRefundPayload,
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

/**
 * NOT UNDER `statementsPath`. The refund is recorded against a PAYMENT, so
 * the route is `…/tenants/{t}/payments/{p}/refund` — reusing the statements
 * path here would 404 at runtime and nothing earlier would catch it.
 */
const refundPath = (tenantId: number, paymentId: number) =>
  `/platform/tenants/${tenantId}/payments/${paymentId}/refund`

/** The estate read — no tenant in the path; it crosses all of them. */
const REVENUE_PATH = "/platform/settlements/revenue"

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
  /**
   * The months, UNWRAPPED FROM `{ months: [...] }`.
   *
   * THIS CRASHED THE SETTLEMENTS TAB IN PRODUCTION, and the way it crashed is
   * the reason the unwrap is spelled out here rather than fixed quietly.
   *
   * `PlatformTenantStatementController::index` answers
   * `['months' => ...]` (:189) with no `data` envelope, while this was typed
   * as a bare array — and `apiClient.get<T>` is a type ASSERTION over the
   * body, not a parse, so nothing checked it. The caller then did
   *
   *     const months = data ?? []
   *     if (months.length === 0) return "No months to show yet."
   *     const selected = period ?? months[0]!.period
   *
   * and `{months: [...]}` has no `length`, so `0 === undefined` was false, the
   * empty guard passed, and `months[0]` was undefined:
   * "Cannot read properties of undefined (reading 'period')" — a white screen
   * on a tab that had a correct empty state sitting right above the throw.
   *
   * `?? []` on the way out, because an answer without the key is an answer
   * with no months, and the caller's empty state is the right thing to show.
   */
  listStatements: async (
    tenantId: number
  ): Promise<SettlementStatementSummary[]> =>
    (
      await apiClient.get<{ months?: SettlementStatementSummary[] }>(
        statementsPath(tenantId),
        AUTH
      )
    ).months ?? [],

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

  /**
   * The month's statement as its own HTML page. Needs `settlements.read`.
   *
   * TEXT AND NOT A BLOB, unlike the CSV beside it. The CSV is a file to
   * save, so a Blob is what a download wants; this is a page to READ, and
   * the surface opens it in a tab. It still has to come through the client
   * rather than a plain `<a href>` for the reason the CSV does — the API
   * needs the bearer and a link carries no headers.
   */
  statementDocument: (tenantId: number, period: string): Promise<string> =>
    apiClient.get<string>(`${periodPath(tenantId, period)}/document`, {
      ...AUTH,
      responseType: "text",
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

  /**
   * Record that a payment was refunded. Needs `settlements.remit`.
   *
   * A RECORD, NOT A MOVEMENT — the money goes back outside Qverse. The
   * answer is the writer's own shape rather than a month, because the
   * statement's figures do not move until the refund is priced onto one.
   */
  recordRefund: (
    tenantId: number,
    paymentId: number,
    payload: RecordStatementRefundPayload
  ): Promise<RecordedRefund> =>
    apiClient.post<RecordedRefund, RecordStatementRefundPayload>(
      refundPath(tenantId, paymentId),
      recordStatementRefundSchema.parse(payload),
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

  /**
   * Revenue across every school, for a month or a span of them. Needs
   * `settlements.read`.
   *
   * The query is parsed on the way out, as every outbound payload in this
   * module is: it is the one place that refuses an empty `schools` array,
   * which axios would otherwise drop from the query string and turn into an
   * estate-wide read (see `estateRevenueQuerySchema`). A non-empty array
   * serialises as `schools[]=a&schools[]=b`, which is the form the API reads.
   */
  estateRevenue: (query: EstateRevenueQuery): Promise<EstateRevenue> =>
    apiClient.get<EstateRevenue>(REVENUE_PATH, {
      ...AUTH,
      params: estateRevenueQuerySchema.parse(query),
    }),

  /**
   * The same read as a CSV attachment, uncapped — every outstanding row, not
   * the hundred the JSON carries.
   *
   * A blob for the same reason `statementCsv` is one: the API needs the
   * bearer and a plain link carries no headers. It stops at the file; handing
   * it to the browser belongs to a surface, and none is designed yet.
   *
   * Refuses with REVENUE_NO_SCHOOL_RESPONDED (409) when nobody answered —
   * there is nothing to put in a file — which the JSON read does not do: it
   * answers with nulls and the two missing-school lists instead.
   */
  estateRevenueCsv: (query: EstateRevenueCsvQuery): Promise<Blob> =>
    apiClient.get<Blob>(`${REVENUE_PATH}/csv`, {
      ...AUTH,
      params: estateRevenueCsvQuerySchema.parse(query),
      responseType: "blob",
    }),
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
  /**
   * A sibling of `statements()`, not a child: the estate read is not a
   * tenant's, and no tenant's act should invalidate it by accident. The
   * query is part of the key, so a narrowed retry caches beside the full
   * read rather than over it.
   */
  revenue: (query: EstateRevenueQuery) =>
    [...platformSettlementKeys.all, "revenue", query] as const,
}
