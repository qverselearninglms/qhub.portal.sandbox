import { toNotice as toBellNotice } from "@/modules/learn/data/bell"
import { dayWat } from "@/modules/portal/data/calendar"
import type { Announcement } from "@/modules/portal/seed"
import type { PortalNotice } from "@/modules/portal/types"
import type {
  NoticeSeverity,
  WireAnnouncement,
  WirePlatformNotice,
} from "@/services/announcementsApi"
import type { WireNotification } from "@/services/notificationsApi"

/**
 * Announcements, two wire shapes to the one shape the canvas draws.
 *
 * The canvas draws a single list from two sources — Qverse's notices first,
 * then what the institution has sent — so both map to the same row. They agree
 * on almost nothing underneath: one calls the text `body` and the other
 * `content`, one is central and one is per-tenant, and the provenance line
 * under each row is written from different facts.
 *
 * Where the wire cannot answer, the row says nothing rather than guessing. An
 * omitted provenance segment means "not recorded"; it never means zero.
 */

/**
 * "28 Aug" — how an announcement is dated: day first, in WAT, never en-GB's
 * "Sept" (README bundle 60).
 *
 * No relative wording, unlike a ticket thread's "Yesterday · 14:20": the canvas
 * writes every announcement in the list as a bare day and month. A row with no
 * timestamp — an unpublished draft, which `/announcements/all` returns — is
 * left blank rather than dated by something else.
 */
export function announcementWhen(iso: string | null): string {
  if (iso === null) return ""

  return dayWat(iso)
}

/**
 * The provenance line under a Qverse notice, verbatim from the canvas.
 *
 * Fixed rather than composed: it is the same on both notices the canvas draws,
 * and it states a rule about the audience rather than reporting a fact about
 * the row.
 */
export const PLATFORM_META = "From Qverse · shown to staff only"

/** The three kinds the component has a tone for. */
const DRAWN_KINDS: readonly Announcement["kind"][] = [
  "MAINTENANCE",
  "FEATURE",
  "INCIDENT",
  "GENERAL",
]

/**
 * A backend type narrowed to a kind the component can draw.
 *
 * One thing falls through to GENERAL, and GENERAL is the
 * `platform_announcements.type` column's own default rather than a choice
 * made here: a notice with no type at all, which is every notice today — the
 * tenant-facing presenter sends severity and not type.
 * INCIDENT is no longer one of them: Design gave it --neg on --neg-bg, so an
 * incident notice can be told apart from a general one rather than collapsing
 * into it.
 */
function drawnKind(type: string | undefined): Announcement["kind"] {
  return DRAWN_KINDS.find((k) => k === type) ?? "GENERAL"
}

/** A notice from Qverse, as a row in the institution's list. */
export function toNotice(n: WirePlatformNotice): Announcement {
  return {
    kind: drawnKind(n.type),
    title: n.title,
    when: announcementWhen(n.publishedAt),
    body: n.body,
    meta: PLATFORM_META,
  }
}

/**
 * What the canvas's provenance line is written from — who sent it, who it
 * reached, and how many read it.
 *
 * All three are optional because the tenant `announcements` table records none
 * of them: `published_by` is a user id rather than a name, there is no
 * audience column, and there is no read tracking on this side at all. The
 * seam exists so the line has one place to be assembled when they arrive, and
 * so a caller that does know a segment can supply it.
 */
export type Provenance = {
  /**
   * The office it went out under, never the person who sent it.
   *
   * Design's rule (Q72): the institution's own record of what it has sent
   * names the office and the date. The person is recorded — `published_by`
   * is written on every row and the audit trail keeps it — but it is not
   * rendered on any surface, internal or otherwise.
   */
  sentAs?: string
  /** Levels for an admin, course codes for a lecturer. */
  audience?: string[]
  /**
   * Null and zero are different answers. Null omits the segment — nobody
   * counted. Zero states that it was counted and nobody has read it.
   */
  readPercent?: number | null
}

/**
 * "25 Aug · Registry · to 100L, 200L", minus whatever is unknown.
 *
 * Design's rule: parts drop with their separators, and the date is always
 * there. So a row whose office and audience are both unrecorded still says
 * when it went out rather than rendering an empty line.
 *
 * The office replaces what the canvas drafted as "Sent by R. Osei". Nothing
 * ever populated that, and Q72 settled what fills the seam: the office, and
 * the person never.
 *
 * `read by 64%` is not in that sentence any more. There is no read tracking
 * on this table and none is planned yet, so the seam stays and the promise
 * comes out of the documentation — a documented segment nothing can produce
 * reads as a bug in the code rather than an absence in the data.
 */
export function ourMeta(
  { sentAs, audience, readPercent }: Provenance,
  when?: string
): string {
  const segments: string[] = []

  if (when !== undefined && when !== "") segments.push(when)
  if (sentAs !== undefined && sentAs !== "") segments.push(sentAs)
  if (audience !== undefined && audience.length > 0) {
    segments.push(`to ${audience.join(", ")}`)
  }
  if (readPercent !== undefined && readPercent !== null) {
    segments.push(`read by ${readPercent}%`)
  }

  return segments.join(" · ")
}

/**
 * One of the institution's own announcements.
 *
 * Always GENERAL: the canvas draws every row the institution sent with the
 * general pill. The wire's `category` is free-form text on a different axis
 * and is deliberately not read into the pill, which names a type.
 *
 * The numeric id is kept alongside, the way a ticket keeps its own, so publish
 * and delete have something to address.
 */
export function toOurAnnouncement(
  a: WireAnnouncement,
  provenance: Provenance = {}
): Announcement & { id: number } {
  const when = announcementWhen(a.publishedAt)

  return {
    id: a.id,
    kind: "GENERAL",
    title: a.title,
    when,
    // `content` on this shape, `body` on a platform notice.
    body: a.content,
    // The row's own office wins over anything the caller supplies — including
    // when the row has none. Letting a caller's office stand in for a missing
    // one would put a byline on the single row that has deliberately gone out
    // without one, which is the case the column exists to keep honest.
    meta: ourMeta(
      {
        ...provenance,
        sentAs: a.sentAsCourse ?? a.sentAs ?? undefined,
        // The wire has carried this since audiences shipped; the line simply
        // never read it.
        audience: a.audience ?? undefined,
      },
      when
    ),
  }
}

/**
 * The list as the canvas orders it: Qverse's notices first, then the
 * institution's own, each in the order the server sent it.
 *
 * How much of the tail a reader sees is the caller's — the canvas shows an
 * admin all of it and a lecturer the first four.
 */
export function toAnnouncementFeed(
  notices: WirePlatformNotice[],
  ours: WireAnnouncement[],
  provenance: Provenance = {}
): Announcement[] {
  return [
    ...notices.map(toNotice),
    ...ours.map((a) => toOurAnnouncement(a, provenance)),
  ]
}

/**
 * How loudly, in the order the server already lists them.
 *
 * `AnnouncementService::liveFor()` orders `FIELD(severity, 'CRITICAL',
 * 'WARNING', 'INFO')` then newest first, and the rule the banner needs —
 * "CRITICAL notices pin above the feed" (README ruling E) — is the first step
 * of that same order. The list is repeated here rather than trusted from the
 * wire so the one notice the banner lifts out is chosen by a rule this side
 * can state and test, and it agrees with the server's by construction.
 */
const SEVERITY_ORDER: readonly NoticeSeverity[] = [
  "CRITICAL",
  "WARNING",
  "INFO",
]

function severityRank(n: WirePlatformNotice): number {
  const at = SEVERITY_ORDER.indexOf(n.severity)

  // A severity this client does not know sorts below the three it does,
  // rather than above them by accident of indexOf's -1.
  return at === -1 ? SEVERITY_ORDER.length : at
}

/**
 * When it went out, as a number to sort on. 0 — the epoch — for a notice with
 * no publication time, which sorts it below every dated one and leaves two
 * undated notices equal rather than producing a NaN comparison.
 */
function publishedOrder(n: WirePlatformNotice): number {
  if (n.publishedAt === null) return 0

  const at = Date.parse(n.publishedAt)

  return Number.isNaN(at) ? 0 : at
}

/**
 * The one notice the Overview banner carries, or null.
 *
 * The newest live notice from Qverse, with a CRITICAL one pinned above the
 * rest (README ruling E). Null when there is none — the banner is hidden
 * rather than drawn around a fixed sentence, which is what it used to hold:
 * one maintenance window, shown to every institution permanently.
 *
 * Dismissed notices are dropped here and nowhere else. The server marks them
 * rather than withholding them precisely so the Announcements list can still
 * show what this reader has waved away while the banner filters on the flag.
 */
export function bannerNotice(
  notices: WirePlatformNotice[]
): WirePlatformNotice | null {
  return (
    notices
      .filter((n) => !n.dismissed)
      // A copy from filter(), so the caller's list is not reordered.
      .sort(
        (a, b) =>
          severityRank(a) - severityRank(b) ||
          publishedOrder(b) - publishedOrder(a)
      )
      .at(0) ?? null
  )
}

/**
 * The banner's single line: the notice's headline, then what it means.
 *
 * The canvas draws one text slot (IP:293) and the string it draws — a
 * maintenance window followed by " — the portal pauses for up to two hours;
 * nothing is lost" — is a headline and its consequence in that slot. A
 * notice carries the two as `title` and `body`, so they are joined the way
 * the drawn line joins them. A notice with an empty body is its title alone,
 * never a title with a dangling dash.
 */
export function noticeLine(n: WirePlatformNotice): string {
  const body = n.body.trim()

  return body === "" ? n.title : `${n.title} — ${body}`
}

/**
 * What the bell holds: this session's receipts, then the server's own list.
 *
 * Two sources, and they are not the same kind of thing. A receipt is what
 * just happened in this tab — a mark released, a payment accepted, a refusal
 * the server explained — and it exists only until the page is reloaded; a
 * notification is a row somebody wrote to this user, which outlives the tab.
 * The receipts sit on top because they are the newer of the two by
 * definition.
 *
 * The notification side is mapped by the student app's own bell (bell.ts):
 * one wire shape, one set of drawn time forms, and no second copy of either.
 * The list arrives IN_APP-only — `NotificationController::index()` serves
 * that channel and no other — which is the bell's rule (README ruling E)
 * held server-side rather than filtered again here.
 */
export function portalBell(
  receipts: PortalNotice[],
  notifications: WireNotification[]
): PortalNotice[] {
  return [...receipts, ...notifications.map(toBellNotice)]
}
