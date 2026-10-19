import apiClient from "@/lib/clients/apiClient"
import {
  grantWaiverSchema,
  issueDiscountCodeSchema,
  switchDiscountCodeSchema,
} from "@/modules/platform-adjustments/schemas"
import type {
  DeleteDiscountCodeResult,
  DiscountCode,
  GrantWaiverPayload,
  IssueDiscountCodePayload,
  SwitchDiscountCodePayload,
  Waiver,
} from "@/modules/platform-adjustments/types"

const AUTH = { access_token: true } as const

const waiversPath = (tenantId: number) =>
  `/platform/tenants/${tenantId}/waivers`

const codesPath = (tenantId: number) =>
  `/platform/tenants/${tenantId}/discount-codes`

/**
 * A wrapped list, unlike the settlements routes beside these.
 *
 * `TenantWaiverService:137` and `TenantDiscountCodeService:127` both declare
 * `{ data, meta }`. Unwrapped here once, so no surface has to remember which
 * of the estate's two envelopes this particular pair uses — and so a client
 * cannot quietly read `undefined` and draw an empty card.
 */
type Wrapped<T> = { data: T[]; meta: Record<string, unknown> }

export const platformAdjustmentsService = {
  /** Every waiver this school has. Needs `contracts.read`. */
  listWaivers: (tenantId: number): Promise<Waiver[]> =>
    apiClient
      .get<Wrapped<Waiver>>(waiversPath(tenantId), AUTH)
      .then((answer) => answer.data),

  /** Grant one. Needs `contracts.manage` — it changes what a school is owed. */
  grantWaiver: (
    tenantId: number,
    payload: GrantWaiverPayload
  ): Promise<unknown> =>
    apiClient.post<unknown, GrantWaiverPayload>(
      waiversPath(tenantId),
      grantWaiverSchema.parse(payload),
      AUTH
    ),

  /**
   * Remove one. Needs `contracts.manage`.
   *
   * REMOVAL IS NOT RETROSPECTIVE and the card says so: a waiver applies when
   * a matric registers, and invoices already raised under it do not change.
   */
  removeWaiver: (tenantId: number, waiverId: number): Promise<unknown> =>
    apiClient.delete<unknown>(`${waiversPath(tenantId)}/${waiverId}`, AUTH),

  /** Every code. Needs `contracts.read`. */
  listDiscountCodes: (tenantId: number): Promise<DiscountCode[]> =>
    apiClient
      .get<Wrapped<DiscountCode>>(codesPath(tenantId), AUTH)
      .then((answer) => answer.data),

  /** Issue one. Needs `contracts.manage`. */
  issueDiscountCode: (
    tenantId: number,
    payload: IssueDiscountCodePayload
  ): Promise<unknown> =>
    apiClient.post<unknown, IssueDiscountCodePayload>(
      codesPath(tenantId),
      issueDiscountCodeSchema.parse(payload),
      AUTH
    ),

  /**
   * Switch one on or off. Needs `contracts.manage`.
   *
   * A PATCH and not a DELETE: switching a code off keeps it, and keeping it
   * is what lets the adjustment log say a code was withdrawn rather than
   * that one stopped existing.
   */
  switchDiscountCode: (
    tenantId: number,
    codeId: number,
    payload: SwitchDiscountCodePayload
  ): Promise<unknown> =>
    apiClient.patch<unknown, SwitchDiscountCodePayload>(
      `${codesPath(tenantId)}/${codeId}`,
      switchDiscountCodeSchema.parse(payload),
      AUTH
    ),

  /**
   * Ask for one to go. Needs `contracts.manage`.
   *
   * NOT NECESSARILY A DELETE, which is why the answer is typed. A code that
   * has been USED is switched off and kept — the record of who got a
   * discount has to survive — and only an unused one is removed. The server
   * decides and reports which in `outcome`, with the use count read before
   * anything changed.
   */
  deleteDiscountCode: (
    tenantId: number,
    codeId: number
  ): Promise<DeleteDiscountCodeResult> =>
    apiClient.delete<DeleteDiscountCodeResult>(
      `${codesPath(tenantId)}/${codeId}`,
      AUTH
    ),
}

export const platformAdjustmentKeys = {
  all: ["platform-adjustments"] as const,
  waivers: (tenantId: number) =>
    [...platformAdjustmentKeys.all, "waivers", tenantId] as const,
  discountCodes: (tenantId: number) =>
    [...platformAdjustmentKeys.all, "discount-codes", tenantId] as const,
}
