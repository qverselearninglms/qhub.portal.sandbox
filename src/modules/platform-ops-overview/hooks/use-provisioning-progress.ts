"use client"

import { useQuery } from "@tanstack/react-query"

import apiClient from "@/lib/clients/apiClient"

export type ProvisioningStep = {
  key: string
  label: string
  done: boolean
}

export type ProvisioningProgress = {
  /** Every value TenantProvisioningRun::progress() reports — widen both together. */
  status:
    | "QUEUED"
    | "RUNNING"
    | "PAUSED_AWAITING_CREDENTIAL"
    | "SUCCEEDED"
    | "FAILED"
  /** Who is running it, and where it is going. Both drawn as columns. */
  owner: string | null
  environment: string | null
  startedAt: string | null
  completed: number
  total: number
  percent: number
  steps: ProvisioningStep[]
  /** The step it was attempting when it died. Null unless it failed. */
  failedAt: string | null
  error: string | null
  finishedAt: string | null
  /**
   * RULINGS_B158 §2's step clock, widened here because this type and
   * `provisioningProgressSchema` describe ONE cached object: both hooks use
   * the query key `["platform","provisioning",tenantId]` against the same
   * endpoint, so React Query shares the entry between them.
   *
   * Optional, matching the schema's `.nullish()`. Null for every status but
   * RUNNING — see TenantProvisioningRun::progress(), which gates it there so
   * a stuck queue cannot read as a step that has been running for forty
   * minutes.
   */
  currentStepStartedAt?: string | null
}

/**
 * How far an onboarding has got.
 *
 * Polls every two seconds while the build is still going and stops the moment
 * it finishes — a completed build that keeps asking is noise on a server that
 * has other work. Two seconds because the whole thing takes about nine on the
 * shared server, and a bar that only moves twice is not a bar.
 */
export function useProvisioningProgress(tenantId: number) {
  return useQuery({
    queryKey: ["platform", "provisioning", tenantId],
    queryFn: async () =>
      (
        await apiClient.get<{ data: ProvisioningProgress }>(
          `/platform/tenants/${tenantId}/provisioning`,
          { access_token: true }
        )
      ).data,
    refetchInterval: (query) => {
      const status = query.state.data?.status

      return status === "QUEUED" || status === "RUNNING" ? 2000 : false
    },
  })
}
