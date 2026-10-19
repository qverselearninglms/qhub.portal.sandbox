"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import {
  platformSettlementKeys,
  platformSettlementsService,
} from "@/modules/platform-settlements/services/platform-settlements.service"
import type {
  EstateRevenueCsvQuery,
  EstateRevenueQuery,
  RecordedRefund,
  RecordRemittancePayload,
  RecordStatementRefundPayload,
  SettlementStatement,
  WithdrawStatementPayload,
} from "@/modules/platform-settlements/types"

/**
 * No toasts here, unlike platform-team's hooks.
 *
 * Every refusal in this module arrives with a sentence the server composed
 * for the operator, and the rule is to render it verbatim. A toast needs a
 * title and a fallback line, and neither has been drawn — so the data layer
 * surfaces the error and the designed surface says the words. Read the code
 * with `settlementRefusal()` from the module root.
 */

type StatementAct = { tenantId: number; period: string }
type RemittanceAct = StatementAct & { payload: RecordRemittancePayload }
type WithdrawalAct = StatementAct & { payload: WithdrawStatementPayload }

/** Keyed by PAYMENT, not by period — the only act here that is. */
type RefundAct = {
  tenantId: number
  paymentId: number
  payload: RecordStatementRefundPayload
}

export function useTenantStatements(tenantId: number, enabled = true) {
  return useQuery({
    queryKey: platformSettlementKeys.statements(tenantId),
    queryFn: () => platformSettlementsService.listStatements(tenantId),
    enabled: enabled && Number.isFinite(tenantId),
  })
}

export function useTenantStatement(
  tenantId: number,
  period: string,
  enabled = true
) {
  return useQuery({
    queryKey: platformSettlementKeys.statement(tenantId, period),
    queryFn: () => platformSettlementsService.getStatement(tenantId, period),
    enabled: enabled && Number.isFinite(tenantId) && period !== "",
  })
}

/**
 * What every act does to the cache.
 *
 * The month it answers with is the fresh one, so it goes straight into that
 * month's entry; invalidating the tenant's index then refetches the list and
 * the month alike, because the month's key is a child of the index's.
 */
function useActOnStatement<TVariables extends StatementAct>(
  act: (variables: TVariables) => Promise<SettlementStatement>
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: act,
    onSuccess: (statement: SettlementStatement, variables: TVariables) => {
      queryClient.setQueryData(
        platformSettlementKeys.statement(variables.tenantId, statement.period),
        statement
      )
      queryClient.invalidateQueries({
        queryKey: platformSettlementKeys.statements(variables.tenantId),
      })
    },
  })
}

export function useIssueStatement() {
  return useActOnStatement(({ tenantId, period }: StatementAct) =>
    platformSettlementsService.issueStatement(tenantId, period)
  )
}

export function useRecordRemittance() {
  return useActOnStatement(({ tenantId, period, payload }: RemittanceAct) =>
    platformSettlementsService.recordRemittance(tenantId, period, payload)
  )
}

/**
 * Recording a refund — the one act here that CANNOT use
 * `useActOnStatement`.
 *
 * That helper writes the answer into the month's own cache entry keyed by
 * `statement.period`, and this endpoint answers `{paymentId, refundedMinor,
 * status, recordedAt}` — there is no period on it, and `setQueryData` would
 * put a refund record where a statement belongs and blank the month.
 *
 * SO IT INVALIDATES INSTEAD. The refund becomes a negative line on whatever
 * month it is priced onto, which is read-time work the client cannot
 * predict — the index key is the parent of every month's, so refetching it
 * refetches the month too, and the server decides which one changed.
 */
export function useRecordStatementRefund() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ tenantId, paymentId, payload }: RefundAct) =>
      platformSettlementsService.recordRefund(tenantId, paymentId, payload),
    onSuccess: (_recorded: RecordedRefund, { tenantId }: RefundAct) => {
      void queryClient.invalidateQueries({
        queryKey: platformSettlementKeys.statements(tenantId),
      })
    },
  })
}

export function useWithdrawStatement() {
  return useActOnStatement(({ tenantId, period, payload }: WithdrawalAct) =>
    platformSettlementsService.withdrawStatement(tenantId, period, payload)
  )
}

/**
 * Revenue across the estate.
 *
 * Two gates beyond the caller's own `enabled`:
 *
 * - an unset `from`, so a month picker that has not been filled in yet does
 *   not fetch — the same guard `useTenantStatement` puts on `period`;
 * - an EMPTY `schools`, which is a retry of nothing. The service refuses it
 *   (axios would drop it from the query string and the server would read
 *   every school), and disabling the query means the common case — a
 *   selection the operator has cleared — simply does not fetch rather than
 *   surfacing an error nobody has drawn words for.
 *
 * The read answers partially: a school that did not respond comes back in
 * `unreachable` or `incomplete` with null figures, and the whole response is
 * still a success. A failed query here is a refusal or a transport failure,
 * never a missing school.
 */
export function useEstateRevenue(query: EstateRevenueQuery, enabled = true) {
  return useQuery({
    queryKey: platformSettlementKeys.revenue(query),
    queryFn: () => platformSettlementsService.estateRevenue(query),
    enabled: enabled && query.from !== "" && query.schools?.length !== 0,
  })
}

/**
 * Ask for the month's statement as a page.
 *
 * A mutation for the same reason the exports are: it is an act with a
 * moment, it is not cached, and it resolves with the document rather than
 * doing anything with it. Opening it is the surface's business.
 */
export function useStatementDocument() {
  return useMutation({
    mutationFn: ({ tenantId, period }: StatementAct) =>
      platformSettlementsService.statementDocument(tenantId, period),
  })
}

/**
 * Ask for one month's CSV.
 *
 * A mutation for the same reason the estate export is one: it is an act with
 * a moment, it is not cached, and it resolves with the file rather than
 * doing anything with it. Saving it is the surface's business.
 */
export function useStatementCsv() {
  return useMutation({
    mutationFn: ({ tenantId, period }: StatementAct) =>
      platformSettlementsService.statementCsv(tenantId, period),
  })
}

/**
 * Ask for the CSV.
 *
 * A mutation rather than a query because an export is an act with a moment:
 * it is fired by an operator, it is not cached, and it has a refusal of its
 * own (REVENUE_NO_SCHOOL_RESPONDED) that the surface must be able to catch.
 * It resolves with the file and does nothing with it — saving it is the
 * surface's business, and none is designed yet.
 */
export function useExportEstateRevenueCsv() {
  return useMutation({
    mutationFn: (query: EstateRevenueCsvQuery) =>
      platformSettlementsService.estateRevenueCsv(query),
  })
}
