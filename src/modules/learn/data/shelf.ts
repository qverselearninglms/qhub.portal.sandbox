import type { Announcement } from "@/modules/learn/components/Announcements"
import type { MediaItem } from "@/modules/learn/components/MediaLibrary"
import type { ContentKind } from "@/modules/learn/types"
import { dayWat } from "@/modules/portal/data/calendar"
import type {
  NoticeType,
  WireAnnouncement,
  WirePlatformNotice,
} from "@/services/announcementsApi"
import {
  LEVEL_NOT_MAPPED,
  type WireMediaItem,
} from "@/services/institutionMediaApi"

/**
 * The two read-only shelves a student has: what their institution has told
 * them, and what their lecturers have published.
 */

/**
 * "4 Sep" — day first, in WAT, never en-GB's "Sept" (README bundle 60).
 */
export function shortDate(iso: string | null): string {
  if (iso === null) return ""

  return dayWat(iso)
}

const KIND: Record<WireMediaItem["kind"], [ContentKind, MediaItem["type"]]> = {
  VIDEO: ["video", "Video"],
  AUDIO: ["audio", "Audio"],
  PDF: ["pdf", "PDF"],
}

/** "1h 42m" and "58m", as the canvas writes them. */
export function duration(seconds: number | null): string {
  if (seconds === null) return ""

  const hours = Math.floor(seconds / 3600)
  const minutes = Math.round((seconds % 3600) / 60)

  return hours === 0
    ? `${minutes}m`
    : `${hours}h ${String(minutes).padStart(2, "0")}m`
}

/**
 * "1h 42m · Dr. F. Adeyemi".
 *
 * Two segments, which is the whole line: Design took the canvas's third
 * segment — "Week 6" — off the design (Q63). The teaching week was fixture
 * flavour rather than something the platform records, and a media item already
 * carries its course.
 *
 * The duration is empty on every row today for a different reason:
 * `duration_seconds` is null until the upload pipeline writes it. That is a
 * missing value, not a missing segment, so the segment stays.
 */
export function mediaMeta(m: WireMediaItem): string {
  return [duration(m.durationSeconds), m.tutor ?? ""]
    .filter((part) => part !== "")
    .join(" · ")
}

/**
 * A lecture on a student's shelf.
 *
 * Only what is watchable: a recording still transcoding or one that failed is
 * the institution's problem to see, not a row a student should open.
 *
 * `progress` — the canvas's "watched to 48:20" — is empty and carries no
 * caption. Design ruled it that way (Q62): nothing in either database records
 * what a student has opened, and a stand-in like "Not started" would be a
 * claim about the student rather than about the system. Per-student progress
 * is wanted — a table and a heartbeat, resume point per student and media item
 * — but it queues behind the upload pipeline.
 */
export function toStudentMedia(m: WireMediaItem): MediaItem {
  const [kind, type] = KIND[m.kind]

  return {
    id: m.id,
    kind,
    type,
    course: m.courseLabel ?? "",
    title: m.title,
    meta: mediaMeta(m),
    progress: "",
    when: shortDate(m.createdAt),
  }
}

/**
 * Only the media attached to one course.
 *
 * Operates on WIRE rows, before `toStudentMedia`, so an item attached to NO
 * course is dropped rather than silently grouped under whichever course the
 * student happens to have open. A course's own Media tab drew the entire
 * institution shelf — identical props to the standalone one — so every course
 * showed every other course's material.
 */
export function forCourse(
  rows: WireMediaItem[],
  courseId: number
): WireMediaItem[] {
  return rows.filter((m) => m.courseId === courseId)
}

export function isWatchable(m: WireMediaItem): boolean {
  return m.status === "READY"
}

/**
 * What a platform notice's type is called on the student's screen.
 *
 * MAINTENANCE and INCIDENT keep their own tones — README ruling E: an
 * incident carries the negative one, and it used to collapse into GENERAL
 * here, so a platform incident reached students in the same blue as a
 * feature note. FEATURE has no tone of its own on this screen and takes
 * GENERAL, which is the column's own default rather than a choice made here.
 */
const NOTICE_KIND: Record<NoticeType, Announcement["kind"]> = {
  GENERAL: "GENERAL",
  MAINTENANCE: "MAINTENANCE",
  INCIDENT: "INCIDENT",
  FEATURE: "GENERAL",
}

/**
 * A notice from Qverse, as the student sees it.
 *
 * The id travels as `dismissId` and never as a read: ruling E gives a
 * platform notice a quiet ✕ and no confirm, and dismissing it is the whole
 * of what a reader does with it — there is no notification row of theirs for
 * it to clear.
 *
 * CRITICAL is the one severity that changes where the row is drawn rather
 * than how: ruling E pins it above the feed. The other two sort no
 * differently from the order the server sent them in.
 */
/**
 * What an empty shelf says, and WHICH empty it is — B160 §6 and B161 §6.
 *
 * The component had ONE empty state, keyed on "nothing is showing", which
 * covered two different situations with one sentence. §6 asks the new reason
 * to replace "only the first state", so the two have to be told apart first:
 *
 *  - NOTHING REACHES THIS STUDENT AT ALL (`anyItems` false). Ordinarily an
 *    early-term state; with `LEVEL_NOT_MAPPED` it is because their rung is one
 *    the platform's media vocabulary cannot name, and §6 names that.
 *  - SOMETHING REACHES THEM BUT THE FILTER EXCLUDED IT (`anyItems` true and
 *    `narrowedTo` set). The reason cannot apply here: rows did arrive.
 *
 * THE ORDER IS LOAD-BEARING. A reason is only ever the explanation when there
 * are no rows at all — if rows arrived, the filter is what emptied the view,
 * whatever the envelope says.
 *
 * THE EXISTING SENTENCE IS THE ONE IN THE COMPONENT, not the one B161 quotes.
 * §6 lists the first state as `✓ existing` and gives it as "No course
 * materials yet. Your lecturers' uploads appear here." That string is in
 * neither repo; the shipped copy is the one below, from
 * `MediaLibrary.tsx`. Replacing the quoted string would have replaced nothing
 * and left two empty states on the surface.
 *
 * A REASON WITH NO RUNG TO NAME falls back rather than rendering "undefined".
 */
export const SHELF_EMPTY_UNFILTERED =
  "Nothing in the library yet — materials appear as your lecturers publish them."

export function emptyShelfLine(state: {
  reason: string | null
  rung: string | null
  /** The course the view is narrowed to, or null when it is not narrowed. */
  narrowedTo: string | null
  /** Whether the read returned any row at all, before client-side filtering. */
  anyItems: boolean
}): string {
  if (!state.anyItems) {
    return state.reason === LEVEL_NOT_MAPPED && state.rung
      ? `Course materials for ${state.rung} aren't available yet.`
      : SHELF_EMPTY_UNFILTERED
  }

  return state.narrowedTo
    ? `Nothing for ${state.narrowedTo} yet.`
    : SHELF_EMPTY_UNFILTERED
}

export function toStudentNotice(n: WirePlatformNotice): Announcement {
  return {
    // Total by construction, as the ternary it replaces was. The type is
    // optional on the wire, and a value this client does not know is the
    // column's own default rather than a row it cannot draw: `kind` picks the
    // tone, and an unmapped one would leave the row reaching into TONE for a
    // pair that is not there.
    kind: NOTICE_KIND[n.type ?? "GENERAL"] ?? "GENERAL",
    title: n.title,
    when: shortDate(n.publishedAt),
    from: "Qverse platform",
    body: n.body,
    dismissId: n.id,
    pinned: n.severity === "CRITICAL",
  }
}

/**
 * One of the institution's own announcements.
 *
 * "Registry · University of Lagos · to 100L" — the office, the institution,
 * and who it was addressed to.
 *
 * The office is the announcement's own `sentAs`, never its author. A student
 * acts on the authority of an office, and putting a named member of staff in
 * front of every student in the institution is a disclosure nobody asked for;
 * `publishedBy` stays a bare id on the wire so there is nothing here to
 * resolve even by accident. A row with no office recorded drops the segment
 * along with its separator.
 */
export function toStudentAnnouncement(
  a: WireAnnouncement,
  institution: string
): Announcement {
  const to =
    a.audience === null || a.audience.length === 0
      ? ""
      : `to ${a.audience.join(", ")}`

  return {
    // Opening it is reading it (ruling E), and this is what the receipt is
    // posted against. An announcement id, never the notification's: the
    // reader may hold several rows for one announcement — one per channel
    // that was attempted — and reading it clears all of them at once.
    readId: a.id,
    // A course announcement is a different kind of thing from the registry's,
    // and the canvas has a tone for it.
    kind: a.sentAsCourse === null ? "GENERAL" : "COURSE",
    title: a.title,
    when: shortDate(a.publishedAt),
    // A lecturer's course announcement is bylined by the course code alone.
    // The code is the authority the student recognises, and the row reached
    // them because they are in that course — so the institution and the
    // audience would both be telling them something they already know. The
    // institution's own announcements keep office · institution · audience,
    // each segment dropping with its separator. Never the person, either way.
    from:
      a.sentAsCourse === null
        ? [a.sentAs ?? "", institution, to]
            .filter((part) => part !== "")
            .join(" · ")
        : a.sentAsCourse,
    body: a.content,
  }
}
