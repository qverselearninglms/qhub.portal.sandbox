import type { Announcement } from "@/modules/portal/seed"
import type {
  WireAnnouncement,
  WirePlatformNotice,
} from "@/services/announcementsApi"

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
 * The canvas's own month names, rather than a locale's.
 *
 * The same rule data/overview.ts states: en-GB abbreviates September as
 * "Sept" and the canvas writes "Sep" throughout, so the names are listed here
 * and are the same everywhere the product runs.
 */
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
]

/**
 * "Aug 28" — how the canvas dates an announcement.
 *
 * No relative wording, unlike a ticket thread's "Yesterday 14:20": the canvas
 * writes every announcement in the list as a bare month and day. A row with no
 * timestamp — an unpublished draft, which `/announcements/all` returns — is
 * left blank rather than dated by something else.
 */
export function announcementWhen(iso: string | null): string {
  if (iso === null) return ""

  const at = new Date(iso)

  return `${MONTHS[at.getMonth()]} ${at.getDate()}`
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
 * "Aug 25 · Registry · to 100L, 200L", minus whatever is unknown.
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
