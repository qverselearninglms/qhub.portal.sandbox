"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { institutionKeys } from "@/modules/institutions/hooks/query-keys"
import { institutionsService } from "@/modules/institutions/services/institutions.service"
import type {
  Institution,
  ProvisioningProgress,
  ProvisionInstitutionPayload,
  UpdateInstitutionStatusPayload,
} from "@/modules/institutions/types"
import { PROVISIONING_QUEUED_TOAST } from "@/modules/institutions/wizardAdmin"
import { observabilityKeys } from "@/modules/platform-observability/services/observability.service"
import apiClient from "@/lib/clients/apiClient"
import { envelopeMessage, errorMessage } from "@/lib/api-error"

export function useProvisionInstitution() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: ProvisionInstitutionPayload) =>
      institutionsService.provision(payload),
    onSuccess: () => {
      // The POST's 202: the run is only queued, so nothing is ready and nobody
      // is invited yet. Bundle 65 ruling 9(a) gives this moment its own toast,
      // with no description; "{name} is ready" fires on the run's completion
      // event instead (ProvisioningPanel, claimRunCompletion).
      toast.success(PROVISIONING_QUEUED_TOAST)
      queryClient.invalidateQueries({ queryKey: institutionKeys.lists() })
    },
    onError: (error) => {
      // Provisioning failures are the interesting ones — surface the API's
      // reason (which step failed) rather than a generic message.
      toast.error("Provisioning failed", {
        description: errorMessage(error, "Could not create the institution."),
      })
    },
  })
}

export function useUpdateInstitutionStatus() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: number
      payload: UpdateInstitutionStatusPayload
    }) => institutionsService.updateStatus(id, payload),
    onSuccess: (institution: Institution) => {
      toast.success(
        `${institution.name} is now ${institution.status.toLowerCase()}`
      )
      queryClient.invalidateQueries({ queryKey: institutionKeys.all })
    },
    onError: (error) => {
      toast.error("Could not change status", {
        description: errorMessage(error, "The change was not applied."),
      })
    },
  })
}

/**
 * How far a provisioning run has got.
 *
 * Polled rather than streamed: provisioning holds one PHP-FPM worker for its
 * whole duration and the poll lands on a different one, which is the only
 * reason the progress it reports is real rather than decorative.
 */
export function useProvisioningProgress(tenantId: number | null) {
  return useQuery({
    queryKey: ["platform", "provisioning", tenantId],
    queryFn: () => institutionsService.provisioning(tenantId as number),
    enabled: tenantId !== null && tenantId > 0,
    // Stop polling once there is nothing left to watch. A run waiting on a
    // person is not making progress, and neither is one that timed out.
    refetchInterval: (query: { state: { data?: ProvisioningProgress } }) => {
      const data = query.state.data

      if (!data) return 3_000

      const settled =
        data.status === "SUCCEEDED" ||
        data.status === "FAILED" ||
        data.timedOut ||
        data.awaitingCredential

      return settled ? false : 3_000
    },
  })
}

/**
 * Where a retry is posted.
 *
 * Its own function because the tenant id is the whole difference between a
 * retry and a second registration, and because it makes the path assertable
 * without a renderer.
 */
export function retryProvisioningPath(tenantId: number): string {
  return `/platform/tenants/${tenantId}/provisioning/retry`
}

/**
 * Re-run the failed run that already exists.
 *
 * Not a second registration. The wizard's answers are not resent — the run's
 * own stored payload is what the API re-dispatches — so this request carries
 * no body at all, and in particular neither `slug` nor `domain`. That is the
 * point of it: a FAILED build keeps the tenant row (ARCHIVED) and the
 * tenant_domains row created with it, and both unique rules on the register
 * endpoint are unscoped, so resubmitting the wizard 422s on both fields every
 * time. The canvas draws the same thing (MI:8172 re-runs the SAME run), and
 * the progress endpoint already reads for it ("Returns the LATEST run, so a
 * retry after a failure is what the console follows").
 */
export function useRetryProvisioning(tenantId: number | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (): Promise<ProvisioningProgress> =>
      (
        await apiClient.post<{ data: ProvisioningProgress }>(
          retryProvisioningPath(tenantId as number),
          undefined,
          { access_token: true }
        )
      ).data,
    onSuccess: () => {
      // The same moment the register's 202 is — a run queued, nothing built
      // yet — so it gets ruling 9(a)'s toast rather than a second sentence
      // saying the same thing.
      toast.success(PROVISIONING_QUEUED_TOAST)
      // The panel's poll stops itself on a settled run (useProvisioningProgress
      // returns false for FAILED), so without this the re-dispatched run would
      // never be watched.
      void queryClient.invalidateQueries({
        queryKey: ["platform", "provisioning", tenantId],
      })
      // The failed build left the institution ARCHIVED; re-running moves it,
      // so the list behind the dialog is stale either way.
      void queryClient.invalidateQueries({ queryKey: institutionKeys.lists() })
    },
    onError: (error) =>
      toast.error("Could not retry provisioning", {
        // The refusal's own words, which sit only inside the error envelope —
        // as with resume, whose refusals this endpoint is gated beside.
        description: envelopeMessage(error, "The run is unchanged."),
      }),
  })
}

export function useResumeProvisioning(tenantId: number | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (password: string) =>
      institutionsService.resumeProvisioning(tenantId as number, password),
    onSuccess: () => {
      toast.success("Credential stored — provisioning resumed")
      void queryClient.invalidateQueries({
        queryKey: ["platform", "provisioning", tenantId],
      })
    },
    onError: (error) =>
      toast.error("Could not resume provisioning", {
        // The refusal's own words (PROVISIONING_NOT_RESUMABLE), which sit
        // only inside the error envelope.
        description: envelopeMessage(error, "The run is unchanged."),
      }),
  })
}

/** Where a nudge to an institution's registry is posted. */
export function contactRegistryPath(tenantId: number): string {
  return `/platform/tenants/${tenantId}/contact`
}

/** What the nudge endpoint answers with once it has stamped the contact. */
export type RegistryContact = {
  contactedAt: string | null
  contactedToday: boolean
}

/**
 * Nudge an institution's registry from its estate row.
 *
 * Bundle 67 ruling 18 (README:1496-1498), carrying the bundle 6 spec
 * (README:156): "Contact registry" (one nudge/day, then "Contacted today").
 * The day's limit is the API's — TenantLifecycleService::contactRegistry
 * refuses a second nudge with a 409 — so this sends no body at all: the note
 * the endpoint accepts belongs to the drawer's relationship record, not to a
 * one-press row action.
 *
 * Deliberately toastless. Every other mutation here shouts from the corner of
 * the screen because the thing it changed is the whole screen; this one is
 * about one row among six, and its refusal names that row ("This institution
 * has already been contacted today."), so the row is where it is read.
 */
export function useContactRegistry(tenantId: number) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (): Promise<RegistryContact> =>
      (
        await apiClient.post<{ data: RegistryContact }>(
          contactRegistryPath(tenantId),
          undefined,
          { access_token: true }
        )
      ).data,
    onSuccess: () => {
      // Both lists carry the state now: the tenants list the institutions
      // queries read, and the estate rollup the console table is drawn from.
      void queryClient.invalidateQueries({ queryKey: institutionKeys.lists() })
      void queryClient.invalidateQueries({
        queryKey: observabilityKeys.overview(),
      })
    },
  })
}
