import apiClient from "@/lib/clients/apiClient"
import {
  savePayDaySchema,
  saveShareRateSchema,
} from "@/modules/platform-handouts/schemas"
import type { HandoutSalesBlock } from "@/modules/platform-handouts/types"
import type {
  SavePayDayPayload,
  SaveShareRatePayload,
} from "@/modules/platform-handouts/schemas"

const AUTH = { access_token: true } as const

/** `/api/v1` is already in the client's base URL (see global.config). */
const BASE = "/platform/handout-sales"

/**
 * HANDOUT SALES, EVERY SCHOOL — B210 §4.
 *
 * ===================================================================
 * EVERY WRITE ANSWERS WITH THE WHOLE BLOCK
 * ===================================================================
 * The API recomputes and returns the entire page after each write, as its
 * sibling money surfaces do, so a caller never has to re-fetch to learn what
 * its own click did. Each mutation below therefore returns `HandoutSalesBlock`
 * and the hook writes it straight into the cache.
 *
 * ===================================================================
 * THE BODY IS WRAPPED IN `{ data }`
 * ===================================================================
 * Unlike platform-settlements, whose six routes answer bare, this controller
 * returns `response()->json(['data' => ...])` on every method including the
 * writes. Forgetting the unwrap gives an object whose every field is
 * undefined, with no error anywhere — so it is done once, here.
 */
export const platformHandoutsService = {
  /** The whole §4 page. Needs `handouts.read`. */
  block: async (): Promise<HandoutSalesBlock> =>
    (await apiClient.get<{ data: HandoutSalesBlock }>(BASE, AUTH)).data,

  /**
   * §4's "Bank file (CSV)". Needs `handouts.read`.
   *
   * A blob rather than a plain `<a href>`: the API needs the bearer and a
   * link carries no headers — the same reason the settlements CSV comes
   * through the client.
   */
  bankFile: (): Promise<Blob> =>
    apiClient.get<Blob>(`${BASE}/bank-file`, {
      ...AUTH,
      responseType: "blob",
    }),

  /** §4's "Mark ₦{total} paid". Needs `handouts.manage`. */
  markPaid: async (): Promise<HandoutSalesBlock> =>
    (
      await apiClient.post<{ data: HandoutSalesBlock }>(
        `${BASE}/pay-day/paid`,
        {},
        AUTH
      )
    ).data,

  /** §4's Verify button. Needs `handouts.manage`. */
  verifyAccount: async (accountId: number): Promise<HandoutSalesBlock> =>
    (
      await apiClient.post<{ data: HandoutSalesBlock }>(
        `${BASE}/accounts/${accountId}/verification`,
        {},
        AUTH
      )
    ).data,

  /** §4's "Save pay day". Needs `handouts.manage`. */
  savePayDay: async (payload: SavePayDayPayload): Promise<HandoutSalesBlock> =>
    (
      await apiClient.put<{ data: HandoutSalesBlock }>(
        `${BASE}/pay-day`,
        savePayDaySchema.parse(payload),
        AUTH
      )
    ).data,

  /** §4's "Qverse's share of each sale". Needs `handouts.manage`. */
  saveShareRate: async (
    payload: SaveShareRatePayload
  ): Promise<HandoutSalesBlock> =>
    (
      await apiClient.put<{ data: HandoutSalesBlock }>(
        `${BASE}/share-rate`,
        saveShareRateSchema.parse(payload),
        AUTH
      )
    ).data,
}

export const platformHandoutKeys = {
  all: ["platform", "handout-sales"] as const,
  block: () => [...platformHandoutKeys.all, "block"] as const,
}
