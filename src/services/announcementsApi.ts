import apiClient from "@/lib/clients/apiClient"

/**
 * Announcements, in both directions.
 *
 * The word means two opposite things on an institution's host, and the backend
 * says so itself: `/announcements` is the institution announcing to its own
 * students, and `/platform-notices` is Qverse announcing to the institution.
 * They are different tables in different databases with different vocabularies,
 * and the canvas draws them in one list — so both live here, kept apart by
 * name rather than merged into a single wire type.
 *
 * `/announcements` (index) is the one endpoint here the backend leaves
 * unauthenticated. It is still requested with the bearer: the portal reads it
 * as a signed-in institution, and the other five routes on that prefix are
 * behind `auth:api` plus the `announcements.manage` permission.
 */

/**
 * The tenant table's four, LOWERCASE.
 *
 * Deliberately not reusing TicketPriority, which is the same four words
 * UPPERCASE — `Ticket::PRIORITIES` is ['LOW','NORMAL','HIGH','URGENT'] while
 * CreateAnnouncementRequest validates `in:low,normal,high,urgent`. Sending
 * "NORMAL" here fails validation; sending "normal" to the ticket endpoints
 * fails there. The two lists are typed separately so neither can be passed
 * where the other belongs.
 */
export const ANNOUNCEMENT_PRIORITIES = [
  "low",
  "normal",
  "high",
  "urgent",
] as const

export type AnnouncementPriority = (typeof ANNOUNCEMENT_PRIORITIES)[number]

/** PlatformAnnouncement::SEVERITIES — how loudly the portal shows a notice. */
export type NoticeSeverity = "INFO" | "WARNING" | "CRITICAL"

/**
 * PlatformAnnouncement::TYPES — the type chips, and what the canvas's pill
 * names. INCIDENT is the backend's fourth; the canvas draws three.
 */
export type NoticeType = "GENERAL" | "MAINTENANCE" | "INCIDENT" | "FEATURE"

/**
 * A notice from Qverse, as an institution sees it.
 *
 * `type` is optional because a reader cannot rely on it: the column is
 * `NOT NULL DEFAULT 'GENERAL'` and AnnouncementService::presentForInstitution()
 * does serialise it alongside severity, so it arrives on every row a current
 * host sends — but the two say different things (what kind of notice it is,
 * and how loudly), and a mapper that assumed the field would be there has
 * nothing to fall back on against an older host. Every mapper here falls back
 * to the column's own default rather than guessing.
 */
export type WirePlatformNotice = {
  id: number
  title: string
  body: string
  severity: NoticeSeverity
  publishedAt: string | null
  expiresAt: string | null
  /** Whether this reader has already dismissed it. */
  dismissed: boolean
  type?: NoticeType
}

/**
 * One of the institution's own announcements.
 *
 * The body field is `content`, not `body` — the platform notice above uses
 * `body`, and the two shapes sit next to each other in the same list.
 * `publishedBy` is a user id, not a name.
 */
export type WireAnnouncement = {
  id: number
  title: string
  content: string
  /** Free-form, max 30 chars. Not an enum, and not the canvas's pill. */
  category: string
  /**
   * Who it was addressed to — levels for an admin, course codes for a
   * lecturer. Null means everybody, which is what every row posted before
   * targeting existed did.
   */
  audience: string[] | null
  priority: AnnouncementPriority
  /**
   * The office it went out under — the public byline. Null is a poster who
   * declined to attribute, and drops the segment; it never falls back to the
   * person, which is what `sent_as` exists to prevent.
   */
  sentAs: string | null
  /**
   * A tutor's byline instead of an office: the course, and its code, which is
   * what the reader sees. The two never appear together.
   */
  sentAsCourseId: number | null
  sentAsCourse: string | null
  /** A user id, and only ever that. Never resolved into a byline. */
  publishedBy: number
  isPublished: boolean
  publishedAt: string | null
  expiresAt: string | null
  createdAt: string | null
}

/**
 * A course a tutor may send an announcement as.
 *
 * The id is what the wire wants and the code is what the reader is shown, so
 * both travel — the client has no catalogue to resolve one into the other.
 */
export type SendableCourse = { id: number; code: string }

/** Both announcement listings paginate; the notices listing does not. */
export type WireAnnouncementPage = {
  data: WireAnnouncement[]
  meta: { total: number; page: number; limit: number }
}

export type AnnouncementListParams = {
  limit?: number
  category?: string
  priority?: AnnouncementPriority
}

/** What the backend accepts when the composer sends. */
export type CreateAnnouncement = {
  title: string
  content: string
  category: string
  /**
   * Levels for an admin, course codes for a lecturer — two vocabularies, one
   * field. Omitted means everybody, which is not the same as an empty list.
   */
  audience?: string[]
  /**
   * One of the offices the poster holds — the server refuses any other, so
   * this cannot be typed by the client. Omitted means unattributed.
   */
  sentAs?: string | null
  /** A course the sender teaches. Refused server-side if they do not. */
  sentAsCourseId?: number | null
  priority?: AnnouncementPriority
  expiresAt?: string | null
  isPublished?: boolean
}

export type UpdateAnnouncement = Partial<
  Omit<CreateAnnouncement, "isPublished">
>

/** Every one of these is authenticated; apiClient attaches the bearer only
 *  for requests that ask for it. */
const AUTH = { access_token: true } as const

export const announcementsApi = {
  /** Live notices from Qverse, for any signed-in user of the institution. */
  notices: () =>
    apiClient
      .get<{ data: WirePlatformNotice[] }>("/platform-notices", AUTH)
      .then((r) => r.data ?? []),

  /** 204, no body. */
  dismissNotice: (id: number) =>
    apiClient.post<void>(`/platform-notices/${id}/read`, undefined, AUTH),

  /**
   * Opening an announcement IS reading it (README ruling E).
   *
   * There is no "mark read" control anywhere and nothing for the reader to
   * press: the screen that drew the announcement posts the receipt. It marks
   * every unread notification this reader holds for that announcement, and
   * answers with how many it moved — so a client can tell a receipt that
   * changed something from one that did not without a second request.
   *
   * 404 for an announcement this reader cannot see, which is the same answer
   * as one that does not exist; the two are not distinguished on purpose.
   */
  read: (id: number) =>
    apiClient
      .post<{
        data: { id: number; notificationsRead: number }
      }>(`/content/announcements/${id}/read`, undefined, AUTH)
      .then((r) => r.data),

  /** Published and unexpired only, priority-ordered then newest first. */
  list: (params: AnnouncementListParams = {}) =>
    apiClient.get<WireAnnouncementPage>("/content/announcements", {
      ...AUTH,
      params,
    }),

  /** Drafts and expired ones too. Needs `announcements.manage`. */
  all: (params: AnnouncementListParams = {}) =>
    apiClient.get<WireAnnouncementPage>("/content/announcements/all", {
      ...AUTH,
      params,
    }),

  /**
   * Whether this user may publish, and which offices they may send under.
   *
   * One question, because they have one answer: the composer is only drawn
   * for somebody the send will accept, and the chips only offer an authority
   * they hold. Both are decided server-side, so neither is a permission rule
   * the client keeps a second copy of.
   *
   * An empty list alongside `canPublish` is a real answer — somebody who may
   * send but whom the organisation chart cannot place.
   */
  offices: () =>
    apiClient
      .get<{
        data: {
          canPublish: boolean
          offices: string[]
          courses: SendableCourse[]
        }
      }>("/content/announcements/offices", AUTH)
      .then((r) => r.data ?? { canPublish: false, offices: [], courses: [] }),

  show: (id: number) =>
    apiClient
      .get<{ data: WireAnnouncement }>(`/content/announcements/${id}`, AUTH)
      .then((r) => r.data),

  // The writes below return the announcement at the top level, NOT under a
  // `data` key — only index, all and show wrap. Reaching for `.data` on any of
  // these gets undefined rather than an error.
  create: (payload: CreateAnnouncement) =>
    apiClient.post<WireAnnouncement, CreateAnnouncement>(
      "/content/announcements",
      payload,
      AUTH
    ),

  update: (id: number, payload: UpdateAnnouncement) =>
    apiClient.patch<WireAnnouncement, UpdateAnnouncement>(
      `/content/announcements/${id}`,
      payload,
      AUTH
    ),

  /** Returns only the three fields it changed, not the whole announcement. */
  publish: (id: number) =>
    apiClient.patch<{
      id: number
      isPublished: boolean
      publishedAt: string | null
    }>(`/content/announcements/${id}/publish`, undefined, AUTH),

  unpublish: (id: number) =>
    apiClient.patch<WireAnnouncement>(
      `/content/announcements/${id}/unpublish`,
      undefined,
      AUTH
    ),

  /** 204, no body. Needs `announcements.manage`. */
  remove: (id: number) =>
    apiClient.delete<void>(`/content/announcements/${id}`, AUTH),
}

export const announcementsQueryOptions = {
  notices: () => ({
    queryKey: ["platform-notices"] as const,
    queryFn: () => announcementsApi.notices(),
  }),
  ours: (params: AnnouncementListParams = {}) => ({
    queryKey: ["announcements", params] as const,
    queryFn: () => announcementsApi.list(params),
  }),
  all: (params: AnnouncementListParams = {}) => ({
    queryKey: ["announcements", "all", params] as const,
    queryFn: () => announcementsApi.all(params),
  }),
  offices: () => ({
    queryKey: ["announcements", "offices"] as const,
    queryFn: () => announcementsApi.offices(),
  }),
  announcement: (id: number) => ({
    queryKey: ["announcements", id] as const,
    queryFn: () => announcementsApi.show(id),
  }),
}
