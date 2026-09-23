"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import apiClient from "@/lib/clients/apiClient"
import { platformAuditEntrySchema } from "@/modules/platform-team/schemas"
import {
  platformTeamKeys,
  platformTeamService,
} from "@/modules/platform-team/services/platform-team.service"
import {
  AUDIT_STREAM_CAP,
  mergeStreamedAudit,
  newlyStreamedIds,
} from "@/modules/platform-team/store/audit-live"
import type {
  CreatePlatformUserPayload,
  PlatformAuditEntry,
} from "@/modules/platform-team/types"
import { errorMessage } from "@/lib/api-error"
import {
  missingPermission,
  reportRefusal,
} from "@/modules/platform-shared/MissingPermissionBanner"

/**
 * A refusal raises the persistent banner and nothing else.
 *
 * Naming the permission is what turns a dead end into a next step — and the
 * next step, going to a role and ticking that box, takes longer to act on than
 * a toast stays on screen. Pairing the banner with a toast said the same thing
 * twice and let the half that expires be the half the operator read.
 *
 * Returns true when the error was a refusal and the mutation should say no
 * more about it.
 */
function raisedAsRefusal(error: unknown): boolean {
  if (missingPermission(error) === null) return false

  reportRefusal(error)

  return true
}

export function usePlatformUsers() {
  return useQuery({
    queryKey: platformTeamKeys.users(),
    queryFn: () => platformTeamService.listUsers(),
  })
}

export function usePlatformRoles() {
  return useQuery({
    queryKey: platformTeamKeys.roles(),
    queryFn: () => platformTeamService.listRoles(),
    staleTime: 5 * 60 * 1000,
  })
}

export function usePlatformPermissions() {
  return useQuery({
    queryKey: platformTeamKeys.permissions(),
    queryFn: () => platformTeamService.listPermissions(),
    staleTime: 5 * 60 * 1000,
  })
}

export function usePlatformAudit(params: {
  tenantId?: number
  action?: string
  category?: string
  actorClass?: string
  search?: string
  /** The date filter, as whole Lagos days, both ends included. */
  from?: string
  to?: string
  page?: number
  perPage?: number
}) {
  return useQuery({
    queryKey: platformTeamKeys.audit(params),
    queryFn: () => platformTeamService.auditLog(params),
    // No interval: the page that owns this query streams new events from the
    // cursor endpoint instead (see usePlatformAuditLive). Re-fetching the
    // whole page every six seconds asked the database for fifty rows it had
    // already sent to read the handful at the top that were new, and it moved
    // the table under an operator who was reading row forty.
    placeholderData: (previous) => previous,
  })
}

/** Everything that has streamed in since the page under it was fetched. */
export type AuditStream = {
  cursor: number
  rows: PlatformAuditEntry[]
  /**
   * The ids the most recent arriving poll brought in — the rows still wearing
   * the fresh mark. A poll that brought nothing leaves it where it was
   * (MI:4737 clears the mark only when a new event arrives to take it).
   */
  latest: number[]
}

/**
 * Audit events newer than the id the console already holds.
 *
 * The feed POLLS a cursor (README:1467-1468) — every six seconds, per bundle
 * 12's stated numbers (README:1497). The endpoint names the cursor `after` and
 * requires it (routes/api/platform.php:340), so `from` being null means the
 * page has not yet learned where it is and the poll stays off until it has.
 *
 * The run of events lives in the query's own cache rather than in the page's
 * state: each poll reads what the last one left and advances from there, so
 * the accumulation happens where the fetch happens and the page has nothing to
 * keep in step.
 *
 * `generation` is the page underneath. Every time it is re-fetched it comes
 * back holding the events that had streamed in above it, and its 24h figures
 * are recounted to include them — so the run starts again from that page's
 * newest row. Passing the paged query's `dataUpdatedAt` makes each fetch its
 * own generation, and abandoning a cache entry is the whole of the reset.
 */
export function usePlatformAuditLive(
  from: number | null,
  generation: number,
  enabled: boolean
) {
  const queryClient = useQueryClient()
  const queryKey = [...platformTeamKeys.all, "audit-live", generation] as const

  return useQuery({
    queryKey,
    queryFn: async (): Promise<AuditStream> => {
      const held = queryClient.getQueryData<AuditStream>(queryKey)
      const after = held?.cursor ?? from ?? 0
      const batch = await fetchAuditSince(after)
      const heldRows = held?.rows ?? []
      const arrived = newlyStreamedIds(heldRows, batch.rows)

      return {
        // Never backwards: a cursor that regressed would re-deliver events
        // already on screen, every six seconds, for as long as the page stayed
        // open.
        cursor: Math.max(after, batch.cursor),
        rows: mergeStreamedAudit(heldRows, batch.rows),
        // The fresh mark moves to this tick's arrivals and comes off the last
        // one's; a quiet poll has nothing to move it to, so it stays put.
        latest: arrived.length === 0 ? (held?.latest ?? []) : arrived,
      }
    },
    enabled: enabled && from !== null,
    refetchInterval: 6_000,
    // A drop is a designed state with its own banner and its own Retry, so it
    // should show up on the next tick rather than after three silent retries.
    retry: false,
    // The generations left behind are answers to a question nobody will ask
    // again.
    gcTime: 30_000,
  })
}

type LiveAuditPayload = {
  data: {
    cursor: number
    data: unknown[]
  }
}

/**
 * The live feed calls the tenant column `tenant` where the paged log calls it
 * `institution`; both mean the school the event happened to. The table reads
 * one shape, so the rename happens here rather than in the row.
 */
async function fetchAuditSince(
  after: number
): Promise<{ cursor: number; rows: PlatformAuditEntry[] }> {
  const payload = await apiClient.get<LiveAuditPayload>(
    "/platform/live/audit",
    {
      access_token: true,
      params: { after, limit: AUDIT_STREAM_CAP },
    }
  )

  const rows = payload.data.data.map((row) => {
    const wire = row as { tenant?: string | null }

    return platformAuditEntrySchema.parse({
      ...wire,
      institution: wire.tenant ?? null,
    })
  })

  return { cursor: payload.data.cursor, rows }
}

export function useCreatePlatformUser() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: CreatePlatformUserPayload) =>
      platformTeamService.createUser(payload),
    onSuccess: (user) => {
      toast.success(`${user.username} added to the team`)
      queryClient.invalidateQueries({ queryKey: platformTeamKeys.users() })
    },
    onError: (error) => {
      if (raisedAsRefusal(error)) return

      toast.error("Could not add that account", {
        description: errorMessage(error, "Check the details and try again."),
      })
    },
  })
}

export function useUpdatePlatformUser() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: number
      payload: { isActive?: boolean; roleIds?: number[] }
    }) => platformTeamService.updateUser(id, payload),
    onSuccess: () => {
      toast.success("Account updated")
      queryClient.invalidateQueries({ queryKey: platformTeamKeys.users() })
    },
    onError: (error) => {
      if (raisedAsRefusal(error)) return

      // The lockout guard returns 409 with a specific explanation — surfacing
      // the API's own message is the whole value here.
      toast.error("Could not update that account", {
        description: errorMessage(error, "The change was not applied."),
      })
    },
  })
}

export function useCreateRole() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: {
      name: string
      description: string
      permissionIds?: number[]
    }) => platformTeamService.createRole(payload),
    onSuccess: () => {
      toast.success("Role created")
      queryClient.invalidateQueries({ queryKey: platformTeamKeys.all })
    },
    onError: (error) => {
      if (raisedAsRefusal(error)) return

      toast.error("Could not create that role", {
        description: errorMessage(error, "Try again."),
      })
    },
  })
}

export function useUpdateRole() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      roleId,
      ...payload
    }: {
      roleId: number
      name?: string
      description?: string
    }) => platformTeamService.updateRole(roleId, payload),
    onSuccess: () => {
      toast.success("Role updated")
      queryClient.invalidateQueries({ queryKey: platformTeamKeys.all })
    },
    onError: (error) => {
      if (raisedAsRefusal(error)) return

      // The API refuses renaming a built-in role and says why; that reason is
      // more useful than a generic failure.
      toast.error("Could not update that role", {
        description: errorMessage(error, "The change was not applied."),
      })
    },
  })
}

export function useDeleteRole() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (roleId: number) => platformTeamService.deleteRole(roleId),
    onSuccess: () => {
      toast.success("Role deleted")
      queryClient.invalidateQueries({ queryKey: platformTeamKeys.all })
    },
    onError: (error) => {
      if (raisedAsRefusal(error)) return

      toast.error("Could not delete that role", {
        description: errorMessage(error, "Try again."),
      })
    },
  })
}

export function useUpdateRolePermissions() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      roleId,
      permissionIds,
    }: {
      roleId: number
      permissionIds: number[]
    }) => platformTeamService.updateRolePermissions(roleId, permissionIds),
    onSuccess: () => {
      toast.success("Role permissions saved")
      queryClient.invalidateQueries({ queryKey: platformTeamKeys.roles() })
    },
    onError: (error) => {
      if (raisedAsRefusal(error)) return

      toast.error("Could not save permissions", {
        description: errorMessage(error, "The change was not applied."),
      })
    },
  })
}
