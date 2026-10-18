"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import {
  platformSettlementKeys,
  platformSettlementsService,
} from "@/modules/platform-settlements/services/platform-settlements.service"
import type {
  RecordRemittancePayload,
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

export function useWithdrawStatement() {
  return useActOnStatement(({ tenantId, period, payload }: WithdrawalAct) =>
    platformSettlementsService.withdrawStatement(tenantId, period, payload)
  )
}
