/**
 * Announcements FROM the platform team TO the institutions it hosts.
 *
 * Not to be confused with `src/modules/content`, which is an institution
 * announcing to its own students and staff. Same word, opposite direction.
 */

export type AnnouncementSeverity = "INFO" | "WARNING" | "CRITICAL"

/**
 * What kind of announcement it is — the TYPE chip the console draws.
 *
 * Severity is how loudly a notice is shown; type is what it is about. The
 * list filters on this one, and the two must not be conflated: an incident
 * shown in the warning tone is still an incident.
 */
export type AnnouncementType =
  | "GENERAL"
  | "MAINTENANCE"
  | "INCIDENT"
  | "FEATURE"

export type AnnouncementAudience = "ALL" | "SELECTED" | "CATEGORY"

/** What the platform console sees. */
export interface PlatformAnnouncement {
  id: number
  title: string
  body: string
  severity: AnnouncementSeverity
  type: AnnouncementType
  audience: AnnouncementAudience
  audienceCategory: string | null
  isPublished: boolean
  isLive: boolean
  /**
   * Waiting on a clock rather than on a person.
   *
   * An unpublished announcement is NOT automatically scheduled: a draft is
   * waiting for somebody to finish it. The console's SCHEDULED status is this
   * flag and nothing else.
   */
  isScheduled: boolean
  /** Cancelled is a discard, not a pause — the list never carries one. */
  isCancelled: boolean
  /** Set while it is queued to go out on its own clock. */
  scheduledFor: string | null
  publishedAt: string | null
  expiresAt: string | null
  notifyStaff: boolean
  notifiedCount: number | null
  recipientCount: number | null
  author: string | null
  createdAt: string | null
}

/**
 * A row of the console list.
 *
 * The list resolves two numbers the single-announcement endpoints do not, and
 * both are counted in INSTITUTIONS, never in people: how far the announcement
 * reaches, and how much of that reach has read it. A read rate drawn from a
 * per-person numerator over a per-institution denominator would print rates
 * over 100%, so the two are measured in the same unit here.
 */
export interface PlatformAnnouncementRow extends PlatformAnnouncement {
  /** Institutions it reaches. Resolved for every row, so never null. */
  recipientCount: number
  /** Institutions that have read it. 0 when none have, never null. */
  readCount: number
}

export interface AnnouncementDetail extends PlatformAnnouncement {
  recipients: Array<{ id: number; name: string; slug: string }>
  /**
   * Dismissals BY PERSON, and deliberately NOT called readCount.
   *
   * The list row's `readCount` is institutions that have read it; this is
   * people. Two admins at one institution is 2 here and 1 there, and a
   * per-person numerator over the console's per-institution denominator prints
   * read rates well over 100% — so the two counts no longer share a name. The
   * console's read rate still comes from the list, where both sides of the
   * fraction are institutions.
   */
  dismissalCount: number
}

/**
 * What the console asks the list for: a tab, a chip, and a page of rows.
 *
 * A type rather than an interface so it satisfies the client's
 * `Record<string, unknown>` params — an interface carries no index signature.
 */
export type AnnouncementListParams = {
  /** The tab, as the API names it. Omitted for "All". */
  status?: "live" | "draft" | "scheduled" | "sent"
  /** The type chip, as the enum spells it. Omitted for "All". */
  type?: AnnouncementType
  page?: number
  limit?: number
}

export interface AnnouncementList {
  data: PlatformAnnouncementRow[]
  meta: {
    liveCount: number
    draftCount: number
    /** Every institution but the archived ones — what an ALL audience reaches. */
    reachableInstitutions: number
    /**
     * Rows matching the current tab and chip — the footer's first number.
     *
     * Not the length of `data`, which is one page of them.
     */
    total: number
    page: number
    perPage: number
    lastPage: number
    /**
     * Every announcement in the console, whatever the tab — the footer's
     * second number and the All tab's count.
     */
    allCount: number
    /** The Scheduled tab and stat. Counted across the console, not the page. */
    scheduledCount: number
    /** The Sent tab. Published, which is wider than live. */
    sentCount: number
    /** The next send that is actually coming, or null when none is waiting. */
    nextScheduledFor: string | null
    /** The Sent (30d) stat, counted over thirty days as its label says. */
    sentLast30Days: number
    /**
     * The Avg read rate stat, already rounded to the whole percent the console
     * draws. Null, never zero, when nothing sent can be measured at all: "no
     * data" and "nobody read it" are different.
     */
    avgReadRatePct: number | null
  }
}

export interface AudiencePreview {
  count: number
  institutions: Array<{ id: number; name: string; slug: string }>
}

/**
 * What an institution sees — deliberately narrower. No author, no recipient
 * list, no sense of how large the estate is.
 */
export interface InstitutionNotice {
  id: number
  title: string
  body: string
  severity: AnnouncementSeverity
  publishedAt: string | null
  expiresAt: string | null
  dismissed: boolean
}

export interface AnnouncementDraft {
  title: string
  body: string
  severity: AnnouncementSeverity
  type?: AnnouncementType
  audience: AnnouncementAudience
  audienceCategory?: string | null
  tenantIds?: number[]
  expiresAt?: string | null
  notifyStaff?: boolean
}
