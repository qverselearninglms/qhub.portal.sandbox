import apiClient from "@/lib/clients/apiClient"
import type {
  CreatePlatformUserPayload,
  PermissionCatalog,
  PlatformAuditEntry,
  PlatformRole,
  PlatformUser,
} from "@/modules/platform-team/types"

const AUTH = { access_token: true } as const

/**
 * What a People row shows in place of "last seen" (MI:1316-1325, bundle 61).
 *
 * INVITED while the link is still good, EXPIRED once it is not; null is an
 * account that has been set up — and a revoked one alike — which keeps its
 * last-seen line. Derived server-side from the latest INVITE token rather
 * than stored (PlatformAccountSecurityService::invitationStatuses), so a link
 * that expires while the list sits open reads EXPIRED on the next fetch with
 * nothing having written a row.
 */
export type PlatformInvitationState = "INVITED" | "EXPIRED"

/**
 * A platform account as the team index presents it.
 *
 * `invitation` is not on the zod account schema because that schema is the
 * shape the invite dialog writes; this is the shape the list reads.
 */
export type PlatformTeamMember = PlatformUser & {
  invitation: PlatformInvitationState | null
}

/**
 * A resend answers with the row AND whether the message went.
 *
 * Kept beside the row rather than inside it, as the API keeps it: it is not a
 * fact about the account, it is what happened to one message, once
 * (PlatformTeamController::resendInvitation).
 */
export type ResentInvitation = PlatformTeamMember & { invitationSent: boolean }

export const platformTeamService = {
  listUsers: async (): Promise<PlatformTeamMember[]> =>
    (
      await apiClient.get<{ data: PlatformTeamMember[] }>(
        "/platform/team",
        AUTH
      )
    ).data,

  createUser: async (
    payload: CreatePlatformUserPayload
  ): Promise<PlatformUser> =>
    apiClient.post<PlatformUser, CreatePlatformUserPayload>(
      "/platform/team",
      payload,
      AUTH
    ),

  updateUser: async (
    id: number,
    payload: { isActive?: boolean; roleIds?: number[] }
  ): Promise<PlatformUser> =>
    apiClient.patch<PlatformUser, typeof payload>(
      `/platform/team/${id}`,
      payload,
      AUTH
    ),

  /**
   * The People row's Resend (MI:1322): a fresh 24-hour link, and the one
   * already sent dies. Offered on INVITED and EXPIRED rows alike — an expired
   * invitation is resent, not re-invited, which is what keeps the person's
   * roles.
   */
  resendInvitation: async (id: number): Promise<ResentInvitation> =>
    apiClient.post<ResentInvitation, undefined>(
      `/platform/team/${id}/invitation/resend`,
      undefined,
      AUTH
    ),

  /**
   * The same row's Revoke (MI:1323): the link dies and the address is free to
   * be invited again. The row stays on the list, with no invitation state and
   * no roles.
   */
  revokeInvitation: async (id: number): Promise<PlatformTeamMember> =>
    apiClient.delete<PlatformTeamMember>(
      `/platform/team/${id}/invitation`,
      AUTH
    ),

  listRoles: async (): Promise<PlatformRole[]> =>
    (await apiClient.get<{ data: PlatformRole[] }>("/platform/roles", AUTH))
      .data,

  listPermissions: async (): Promise<PermissionCatalog> =>
    (
      await apiClient.get<{ data: PermissionCatalog }>(
        "/platform/permissions",
        AUTH
      )
    ).data,

  createRole: async (payload: {
    name: string
    description: string
    permissionIds?: number[]
  }) =>
    apiClient.post<{ data: PlatformRole }, typeof payload>(
      "/platform/roles",
      payload,
      AUTH
    ),

  updateRole: async (
    roleId: number,
    payload: { name?: string; description?: string }
  ) =>
    apiClient.patch<{ data: PlatformRole }, typeof payload>(
      `/platform/roles/${roleId}`,
      payload,
      AUTH
    ),

  deleteRole: (roleId: number) =>
    apiClient.delete<void>(`/platform/roles/${roleId}`, AUTH),

  updateRolePermissions: async (
    roleId: number,
    permissionIds: number[]
  ): Promise<unknown> =>
    apiClient.put(
      `/platform/roles/${roleId}/permissions`,
      { permissionIds },
      AUTH
    ),

  auditLog: async (
    params: {
      tenantId?: number
      action?: string
      category?: string
      actorClass?: string
      search?: string
      /**
       * The drawn date filter, as whole Lagos days with both ends included —
       * the two the read already understands (PlatformTeamController
       * ::platformAuditRows / ::tenantAuditRows, "The drawn date filter and
       * its custom range").
       */
      from?: string
      to?: string
      page?: number
      perPage?: number
    } = {}
  ) =>
    apiClient.get<{
      data: PlatformAuditEntry[]
      meta: {
        total: number
        currentPage: number
        lastPage: number
        perPage: number
        /**
         * Where the live feed should carry on from: the largest
         * `platform_audit_logs` id the server holds, unfiltered
         * (PlatformTeamController::auditLog).
         *
         * The feed merges two id spaces now — QHub's trail and the mirror of
         * the institutions' own — and only one of them is an id the cursor
         * endpoint understands, so the newest row on a page is no longer a
         * cursor. The server names the cursor instead.
         */
        liveCursor: number
        summary: {
          events24h: number
          actors24h: number
          tenants24h: number
          security24h: number
          dataEvents24h: number
        }
      }
    }>("/platform/audit", { ...AUTH, params }),
}

export const platformTeamKeys = {
  all: ["platform-team"] as const,
  users: () => [...platformTeamKeys.all, "users"] as const,
  roles: () => [...platformTeamKeys.all, "roles"] as const,
  permissions: () => [...platformTeamKeys.all, "permissions"] as const,
  audit: (params: object) =>
    [...platformTeamKeys.all, "audit", params] as const,
}
