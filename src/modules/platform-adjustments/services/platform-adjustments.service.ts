import apiClient from "@/lib/clients/apiClient"
import {
  grantWaiverSchema,
  issueDiscountCodeSchema,
  switchDiscountCodeSchema,
} from "@/modules/platform-adjustments/schemas"
import type {
  AdjustmentLogEntry,
  AdmissionStudent,
  DeleteDiscountCodeResult,
  DiscountCode,
  FeeOption,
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

const feeTypesPath = (tenantId: number) =>
  `/platform/tenants/${tenantId}/fee-types`

const admissionListPath = (tenantId: number) =>
  `/platform/tenants/${tenantId}/admission-list`

export const platformAdjustmentsService = {
  /** Every fee, for the two composers' selects. Needs `contracts.read`. */
  listFeeTypes: (tenantId: number): Promise<FeeOption[]> =>
    apiClient
      .get<Wrapped<FeeOption>>(feeTypesPath(tenantId), AUTH)
      .then((answer) => answer.data),

  /**
   * The admission list, for the waiver composer's student select.
   *
   * ONE PAGE, AND A BIG ONE. The endpoint pages and this select does not:
   * a waiver is granted against a matric somebody has in front of them, and
   * a dropdown that silently held the first twenty-five of nine hundred
   * students would be a list that looks complete and is not. `perPage` is
   * asked for explicitly so the number is visible here rather than
   * inherited from a default that can move.
   */
  listAdmissionStudents: (tenantId: number): Promise<AdmissionStudent[]> =>
    apiClient
      .get<Wrapped<AdmissionStudent>>(admissionListPath(tenantId), {
        ...AUTH,
        params: { perPage: 500 },
      })
      .then((answer) => answer.data),

  /**
   * The school's adjustment log — twenty, newest first.
   *
   * The CAP IS THE SERVER'S and the drawn card's: `meta.total` carries the
   * real count beside it, so nothing here pages or asks for more.
   */
  listAdjustmentLog: (tenantId: number): Promise<AdjustmentLogEntry[]> =>
    apiClient
      .get<
        Wrapped<AdjustmentLogEntry>
      >(`/platform/tenants/${tenantId}/adjustment-log`, AUTH)
      .then((answer) => answer.data),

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
  log: (tenantId: number) =>
    [...platformAdjustmentKeys.all, "log", tenantId] as const,
  feeTypes: (tenantId: number) =>
    [...platformAdjustmentKeys.all, "fee-types", tenantId] as const,
  admissionStudents: (tenantId: number) =>
    [...platformAdjustmentKeys.all, "admission-students", tenantId] as const,
  waivers: (tenantId: number) =>
    [...platformAdjustmentKeys.all, "waivers", tenantId] as const,
  discountCodes: (tenantId: number) =>
    [...platformAdjustmentKeys.all, "discount-codes", tenantId] as const,
}
