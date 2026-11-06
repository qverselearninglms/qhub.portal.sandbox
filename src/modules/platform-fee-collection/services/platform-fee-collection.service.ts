import apiClient from "@/lib/clients/apiClient"

import type {
  FeeCollection,
  FeeCollectionApiUpdate,
  FeeCollectionUpdate,
} from "../types"

/**
 * The console's per-school fee-collection calls — the four shipped routes
 * under `/platform/tenants/{tenant}/fee-collection`.
 *
 * IT USED TO BE TWO, AND THE OTHER TWO HAD NO CALLER AT ALL. `PUT …/api` and
 * `PUT …/api/key` have been routed and tested server-side since B152, and
 * nothing in this app called either — so the drawn payment-API card could not
 * be written even though the GET was already serving its whole contents under
 * `api`.
 *
 * THERE IS NO `test`, NO `sync` AND NO `dismiss` HERE, and that is the route
 * table's answer rather than an omission on this file's part: those three
 * verbs exist only on the SCHOOL's own host (`routes/api/fee.php`). The
 * console configures the connection before a school goes live — `updateApi`
 * refuses with `TENANT_ALREADY_LIVE` once it is, saying "its payments API is
 * its own to change in its portal" — and the operating of it is the school's.
 * The card draws no button for a verb this file cannot call.
 *
 * THE ENVELOPE IS UNWRAPPED HERE, ONCE, AT THE EDGE. Both routes answer
 * `{ data: { … } }` and the PUT answers the SAME body as the GET (the
 * controller ends `response()->json(['data' => $result])` with `asJson()`'s
 * payload), so nothing above this file knows the answer was wrapped and
 * nothing above it has to tell a read's shape from a write's.
 *
 * TWO GRANTS, NOT ONE: the read needs `infrastructure.read` and the write
 * `infrastructure.manage` (`routes/api/platform.php:701-704`) — the same pair
 * the academic-calendar owner and the broadcast platform beside it in the
 * drawer use. So a 403 on the PUT does not mean the tab may not be opened.
 */

const AUTH = { access_token: true } as const

const base = (tenantId: number): string =>
  `/platform/tenants/${tenantId}/fee-collection`

const unwrap = (answer: { data: FeeCollection }): FeeCollection => answer.data

export const platformFeeCollectionService = {
  /** GET — the mode, the bursary account, the ways to pay and the access fee. */
  show: (tenantId: number): Promise<FeeCollection> =>
    apiClient.get<{ data: FeeCollection }>(base(tenantId), AUTH).then(unwrap),

  /**
   * PUT — any subset of the seven writable keys.
   *
   * A PARTIAL BODY IS THE NORMAL CASE, not an optimisation: every server rule
   * is `sometimes` and the drawn screen writes on each click. Sending the
   * whole object instead would resend values nobody touched — and, because
   * the two refusals are asked of the SETTLED state, a resend of a stale bank
   * account is a refusal an operator did not earn.
   */
  update: (
    tenantId: number,
    body: FeeCollectionUpdate
  ): Promise<FeeCollection> =>
    apiClient
      .put<{ data: FeeCollection }>(base(tenantId), body, AUTH)
      .then(unwrap),

  /**
   * PUT `…/api` — the endpoint, the unit, the schedule and the field map.
   *
   * Answers the SAME body as the GET, like the pair above, so the card has
   * one shape to read whichever call produced it.
   */
  updateApi: (
    tenantId: number,
    body: FeeCollectionApiUpdate
  ): Promise<FeeCollection> =>
    apiClient
      .put<{ data: FeeCollection }>(`${base(tenantId)}/api`, body, AUTH)
      .then(unwrap),

  /**
   * PUT `…/api/key` — the key, write-only.
   *
   * `present` AND `nullable` ON THE SERVER, so an empty string is how the key
   * is CLEARED rather than how it is left alone; there is no partial form of
   * this call. Nothing reads the value back: the answer carries `keySet`, and
   * the card composes its placeholder from that boolean.
   */
  storeKey: (tenantId: number, key: string | null): Promise<FeeCollection> =>
    apiClient
      .put<{ data: FeeCollection }>(`${base(tenantId)}/api/key`, { key }, AUTH)
      .then(unwrap),
}
