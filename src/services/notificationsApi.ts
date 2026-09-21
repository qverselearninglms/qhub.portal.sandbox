import apiClient from "@/lib/clients/apiClient"

/**
 * The signed-in user's own notifications.
 *
 * Self-scoped rather than permission-gated: the controller filters on the
 * caller's own id and there is no `userId` parameter, so nobody can read
 * anybody else's list through it — including an admin.
 *
 * A real producer already writes these. Publishing an announcement fans out
 * to the targeted students, which is why this listing is worth reading rather
 * than a seam waiting for content.
 */

/**
 * PENDING | SENT | FAILED | READ.
 *
 * There is no `isRead` boolean anywhere on the wire: unread means the status
 * is not READ, which deliberately includes FAILED — a notification that never
 * got out is not one the reader has dealt with.
 */
export type NotificationStatus = "PENDING" | "SENT" | "FAILED" | "READ"

export type WireNotification = {
  id: number
  /** Max 200 characters; the producers truncate to it. */
  subject: string
  /**
   * Plain text, never markup — no producer emits any. It can be long: an
   * announcement fan-out puts the whole announcement body here, so a row that
   * shows it must clamp it rather than trust it to be short.
   */
  body: string
  /**
   * What it is about. "ANNOUNCEMENT" for the announcement fan-out; null for
   * anything that does not say, which is every row written before the column
   * existed.
   */
  topic: string | null
  channel: "EMAIL" | "SMS" | "IN_APP" | "PUSH"
  status: NotificationStatus
  /** Null means it never went out — still pending, or failed. Not "zero". */
  sentAt: string | null
  /** Null means unread, and agrees with `status` by construction. */
  readAt: string | null
  createdAt: string | null
}

/**
 * Hand-rolled, NOT Laravel's paginator envelope: no `links`, no
 * `current_page`, no `last_page`. Reaching for those gets undefined.
 *
 * `unreadCount` ignores whatever filter the request carried — it is always
 * the reader's global unread total, which is exactly what a bell badge wants
 * and would be wrong for anything else. `unreadAnnouncements` is the same
 * count narrowed to the announcement fan-out, because Design's rule is that
 * the bell counts notifications and the Announcements badge counts
 * announcements. Both travel with the list so a badge and the rows beside it
 * can never be a request apart.
 */
export type WireNotificationPage = {
  data: WireNotification[]
  meta: {
    total: number
    page: number
    limit: number
    unreadCount: number
    unreadAnnouncements: number
  }
}

const AUTH = { access_token: true } as const

export const notificationsApi = {
  /**
   * The bell's list, and both badges with it.
   *
   * `channel=IN_APP` is asked for rather than assumed. README ruling E: the
   * bell shows the IN_APP channel only — the other three leave a row behind
   * as a delivery record (an email that was posted, an SMS that failed for
   * want of a provider) and none of them is something a reader can open, so
   * none can ever become READ. `NotificationController::index()` now serves
   * that channel and no other, so this parameter cannot widen the answer;
   * it is here so the request says what the screen is asking for instead of
   * relying on a server-side scope to be the thing it wanted.
   */
  list: (limit = 20) =>
    apiClient.get<WireNotificationPage>("/notifications", {
      ...AUTH,
      params: { limit, channel: "IN_APP" },
    }),

  markRead: (id: number) =>
    apiClient.patch<unknown>(`/notifications/${id}/read`, undefined, AUTH),

  markAllRead: () =>
    apiClient.patch<unknown>("/notifications/read-all", undefined, AUTH),
}

export const notificationsQueryOptions = {
  mine: (limit = 20) => ({
    queryKey: ["notifications", limit] as const,
    queryFn: () => notificationsApi.list(limit),
  }),
}
