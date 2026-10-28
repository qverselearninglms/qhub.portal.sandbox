import apiClient from "@/lib/clients/apiClient"

import type { FeeCollection, FeeCollectionUpdate } from "../types"

/**
 * The console's two per-school fee-collection calls — the shipped
 * `/platform/tenants/{tenant}/fee-collection` pair, and nothing else.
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
}
