import apiClient from "@/lib/clients/apiClient"

import type {
  AlumniOfficeEventCard,
  AlumniOfficeRequestRow,
  AlumniOfficeSettings,
  AlumniRequestStatus,
} from "../types"
import type { SaveAnEventDto, SetRequestFeesDto } from "../schemas/event.schema"

/**
 * The alumni office's API — B219 §20/§22/§23.
 *
 * ===================================================================
 * TWO READS SIT ON PATHS THAT LOOK WRONG, AND HAVE TO
 * ===================================================================
 * `GET /alumni/request-queue` and `GET /alumni/event-list` are the office's
 * reads. The obvious `/requests` and `/events` are the GRADUATE's own, declared
 * in the member route file which mounts FIRST on the same `alumni` prefix —
 * Laravel matches the first registration, so an office call to either lands in
 * the member handler and is served that officer's own orders.
 *
 * It fails in the most expensive way available: the route registers, the call
 * returns 200, and the queue is simply one person's shopping. Verified with
 * `php artisan route:list`, not assumed.
 *
 * The writes are unaffected — no POST, PUT or DELETE on those paths exists in
 * the member file.
 */
const BASE = "/alumni"
const AUTH = { access_token: true } as const

export const alumniService = {
  // ── The registry's queue ─────────────────────────────────────────────────

  async listRequestQueue(): Promise<AlumniOfficeRequestRow[]> {
    const res = await apiClient.get<{
      data: { requests: AlumniOfficeRequestRow[] }
    }>(`${BASE}/request-queue`, AUTH)

    return res.data.requests
  },

  /**
   * One step forward, answered with the WHOLE queue.
   *
   * The server returns the list rather than the row because the verb a row can
   * take next has changed with it, and the console would otherwise recompute a
   * rule the server already owns.
   */
  async advanceRequest(
    id: number,
    step: Extract<AlumniRequestStatus, "SENT" | "READY" | "COLLECTED">
  ): Promise<AlumniOfficeRequestRow[]> {
    const path = {
      SENT: "sent",
      READY: "ready",
      COLLECTED: "collected",
    }[step]

    const res = await apiClient.post<{
      data: { requests: AlumniOfficeRequestRow[] }
    }>(`${BASE}/requests/${id}/${path}`, {}, AUTH)

    return res.data.requests
  },

  // ── The events tab and its composer ──────────────────────────────────────

  async listEvents(): Promise<AlumniOfficeEventCard> {
    const res = await apiClient.get<{ data: AlumniOfficeEventCard }>(
      `${BASE}/event-list`,
      AUTH
    )

    return res.data
  },

  async createEvent(body: SaveAnEventDto): Promise<AlumniOfficeEventCard> {
    const res = await apiClient.post<{ data: AlumniOfficeEventCard }>(
      `${BASE}/events`,
      body,
      AUTH
    )

    return res.data
  },

  async updateEvent(
    id: number,
    body: SaveAnEventDto
  ): Promise<AlumniOfficeEventCard> {
    const res = await apiClient.put<{ data: AlumniOfficeEventCard }>(
      `${BASE}/events/${id}`,
      body,
      AUTH
    )

    return res.data
  },

  async publishEvent(id: number): Promise<AlumniOfficeEventCard> {
    const res = await apiClient.post<{ data: AlumniOfficeEventCard }>(
      `${BASE}/events/${id}/publish`,
      {},
      AUTH
    )

    return res.data
  },

  /**
   * "Delete the draft" — and the server refuses anything else.
   *
   * A published event is CANCELLED instead, which keeps its seats, its
   * invoices and the refunds owed against it. Deleting one would take
   * somebody's paid ticket with it.
   */
  async deleteDraft(id: number): Promise<AlumniOfficeEventCard> {
    const res = await apiClient.delete<{ data: AlumniOfficeEventCard }>(
      `${BASE}/events/${id}`,
      AUTH
    )

    return res.data
  },

  async cancelEvent(id: number): Promise<AlumniOfficeEventCard> {
    const res = await apiClient.post<{ data: AlumniOfficeEventCard }>(
      `${BASE}/events/${id}/cancel`,
      {},
      AUTH
    )

    return res.data
  },

  /** "Mark refunded" — after the money has moved, never before. */
  async markRefunded(
    eventId: number,
    refundId: number
  ): Promise<AlumniOfficeEventCard> {
    const res = await apiClient.post<{ data: AlumniOfficeEventCard }>(
      `${BASE}/events/${eventId}/refunds/${refundId}/paid`,
      {},
      AUTH
    )

    return res.data
  },

  // ── Settings ─────────────────────────────────────────────────────────────

  async getSettings(): Promise<AlumniOfficeSettings> {
    const res = await apiClient.get<{ data: AlumniOfficeSettings }>(
      `${BASE}/settings`,
      AUTH
    )

    return res.data
  },

  async setRequestFees(body: SetRequestFeesDto): Promise<AlumniOfficeSettings> {
    const res = await apiClient.put<{ data: AlumniOfficeSettings }>(
      `${BASE}/settings/request-fees`,
      body,
      AUTH
    )

    return res.data
  },

  /**
   * Open or close a tier to NEW members.
   *
   * `open` is sent explicitly and is required by the server: a missing key
   * would read as false and silently close a tier the officer meant to open.
   */
  async switchTier(slug: string, open: boolean): Promise<AlumniOfficeSettings> {
    const res = await apiClient.put<{ data: AlumniOfficeSettings }>(
      `${BASE}/settings/tiers/${slug}`,
      { open },
      AUTH
    )

    return res.data
  },
}
