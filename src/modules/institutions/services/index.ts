import apiClient from "@/lib/clients/apiClient"

/**
 * The primary admin's invitation, as the drawer's Overview works it (bundle 67
 * ruling 37, README:1535-1538).
 *
 * ITS OWN READ, NOT A FIELD ON THE TENANT. `GET /tenants/{tenant}` already
 * serves the address, and the console could have taken the state from there —
 * but that response is `TenantController::present()`, which serves the
 * paginated ESTATE LIST as well as the drawer, and this state can only be had
 * by opening the institution's own database. On the list that is one tenant
 * connection per row, the cost the endpoint's own comment says it avoids. The
 * API therefore answers it on three routes of its own
 * (routes/api/platform.php:607-612), and this is the module that calls them.
 */

const AUTH = { access_token: true } as const

/**
 * The five states the endpoint reports, which is the shipped LECTURER
 * vocabulary — not the three the ruling names.
 *
 * Ruling 37 names INVITED/EXPIRED/ACTIVE and says "same rules as lecturer
 * rows"; those rows also carry REVOKED, reachable here only through this row's
 * own Revoke, and `null` — a school still provisioning, or one onboarded
 * before D8a with no primary admin recorded. Reporting either as one of the
 * three would be false, so both are in the type and the row answers for them.
 */
export type PrimaryAdminAccountStatus =
  | "ACTIVE"
  | "INVITED"
  | "EXPIRED"
  | "REVOKED"

/**
 * The invitation itself, field for field as the lecturer rows already ship it
 * (LecturerResource:64-75).
 *
 * `status` is resolved at READ time — an invitation past `expiresAt` reads
 * EXPIRED although the stored column still says INVITED — so a lapsed
 * invitation cannot read live because a sweeper did not run.
 */
export type PrimaryAdminInvitation = {
  status: PrimaryAdminAccountStatus
  expiresAt: string | null
  invitedAt: string | null
  invitedByName: string | null
  lastSentAt: string | null
}

/**
 * What all three routes answer with.
 *
 * `primaryAdmin` is byte-identical to the block `GET /tenants/{tenant}` serves
 * (PlatformTenantControlController::presentPrimaryAdmin), so the row paints one
 * address whichever read it painted from.
 *
 * `invitationSent` is on the RESEND answer alone — absent on revoke, not false
 * — so it is read only where it is sent. A resend that answers 200 with
 * `invitationSent: false` minted the link and failed to queue the message.
 */
export type PrimaryAdminState = {
  primaryAdmin: { name: string; email: string } | null
  accountStatus: PrimaryAdminAccountStatus | null
  invitation: PrimaryAdminInvitation | null
  invitationSent?: boolean
}

export const primaryAdminPath = (tenantId: number) =>
  `/platform/tenants/${tenantId}/primary-admin`

/**
 * Keyed with the tenant in the key, so two institutions cannot answer each
 * other's row from cache — and in the console's own platform namespace, beside
 * the fee-revenue card's key, which is the other drawer read that is its own
 * route for the same reason.
 */
export const primaryAdminKey = (tenantId: number) =>
  ["platform-primary-admin", tenantId] as const

export const primaryAdminService = {
  read: async (tenantId: number): Promise<PrimaryAdminState> =>
    (
      await apiClient.get<{ data: PrimaryAdminState }>(
        primaryAdminPath(tenantId),
        AUTH
      )
    ).data,

  /**
   * The row's Resend — and its "Invite again", which is the same call: a
   * revoked row re-invites while the revoked link stays dead
   * (InvitationService::resend, the lecturer-row rule the ruling points at).
   *
   * No body. The API takes the tenant from the route and the inviter from the
   * invitation being resent; there is nothing for the console to send.
   */
  resend: async (tenantId: number): Promise<PrimaryAdminState> =>
    (
      await apiClient.post<{ data: PrimaryAdminState }, undefined>(
        `${primaryAdminPath(tenantId)}/invitation/resend`,
        undefined,
        AUTH
      )
    ).data,

  revoke: async (tenantId: number): Promise<PrimaryAdminState> =>
    (
      await apiClient.delete<{ data: PrimaryAdminState }>(
        `${primaryAdminPath(tenantId)}/invitation`,
        AUTH
      )
    ).data,
}

/**
 * A school's administrators other than its primary admin — ruled 2026-12-15:
 * invited from the console only, by QHub staff, inside one institution
 * (TenantAdminInvitationService).
 *
 * Each row is the primary-admin row's shape (`accountStatus` plus an
 * `invitation` block), so the card reuses that row's controls, tones and
 * failure lines rather than a second set.
 */
export type AdditionalAdmin = {
  id: number
  name: string
  email: string
  accountStatus: PrimaryAdminAccountStatus | null
  invitation: PrimaryAdminInvitation | null
}

export type InviteAdminPayload = {
  firstName: string
  lastName: string
  email: string
}

/**
 * What an invite or a resend answers with. `emailed` is false when the
 * account and its link exist but the message did not queue — a failed send,
 * not a failed invite.
 */
export type AdditionalAdminWrite = {
  admin: AdditionalAdmin
  emailed?: boolean
}

export const additionalAdminsPath = (tenantId: number) =>
  `/platform/tenants/${tenantId}/admins`

export const additionalAdminsKey = (tenantId: number) =>
  ["platform-additional-admins", tenantId] as const

export const additionalAdminsService = {
  list: async (tenantId: number): Promise<AdditionalAdmin[]> =>
    (
      await apiClient.get<{ data: AdditionalAdmin[] }>(
        additionalAdminsPath(tenantId),
        AUTH
      )
    ).data,

  invite: async (
    tenantId: number,
    payload: InviteAdminPayload
  ): Promise<AdditionalAdminWrite> =>
    (
      await apiClient.post<{ data: AdditionalAdminWrite }, InviteAdminPayload>(
        `${additionalAdminsPath(tenantId)}/invitations`,
        payload,
        AUTH
      )
    ).data,

  /** Resend, and "Invite again" on a revoked row — the same call. */
  resend: async (
    tenantId: number,
    adminId: number
  ): Promise<AdditionalAdminWrite> =>
    (
      await apiClient.post<{ data: AdditionalAdminWrite }, undefined>(
        `${additionalAdminsPath(tenantId)}/${adminId}/invitation/resend`,
        undefined,
        AUTH
      )
    ).data,

  revoke: async (
    tenantId: number,
    adminId: number
  ): Promise<AdditionalAdminWrite> =>
    (
      await apiClient.delete<{ data: AdditionalAdminWrite }>(
        `${additionalAdminsPath(tenantId)}/${adminId}/invitation`,
        AUTH
      )
    ).data,
}
