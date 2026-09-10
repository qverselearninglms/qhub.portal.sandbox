import type { Announcement } from "@/modules/learn/components/Announcements"
import type { MediaItem } from "@/modules/learn/components/MediaLibrary"
import type { ContentKind } from "@/modules/learn/types"
import type {
  WireAnnouncement,
  WirePlatformNotice,
} from "@/services/announcementsApi"
import type { WireMediaItem } from "@/services/institutionMediaApi"

/**
 * The two read-only shelves a student has: what their institution has told
 * them, and what their lecturers have published.
 *
 * The canvas's month names, not a locale's: en-GB writes "Sept" where the
 * canvas writes "Sep".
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

export function shortDate(iso: string | null): string {
  if (iso === null) return ""

  const at = new Date(iso)

  return `${MONTHS[at.getMonth()]} ${at.getDate()}`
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
 * A notice from Qverse, as the student sees it.
 *
 * MAINTENANCE keeps its own tone; everything else the student's screen can
 * draw is GENERAL, which is the column's own default rather than a choice
 * made here.
 */
export function toStudentNotice(n: WirePlatformNotice): Announcement {
  return {
    kind: n.type === "MAINTENANCE" ? "MAINTENANCE" : "GENERAL",
    title: n.title,
    when: shortDate(n.publishedAt),
    from: "Qverse platform",
    body: n.body,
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
    // A course announcement is a different kind of thing from the registry's,
    // and the canvas has a tone for it.
    kind: a.sentAsCourse === null ? "GENERAL" : "COURSE",
    title: a.title,
    when: shortDate(a.publishedAt),
    // The office, or a tutor's course code in its place — never both, and
    // never the person.
    from: [a.sentAsCourse ?? a.sentAs ?? "", institution, to]
      .filter((part) => part !== "")
      .join(" · "),
    body: a.content,
  }
}
