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
 * The canvas's form is "1h 42m · Dr. F. Adeyemi · Week 6" and nothing records
 * which teaching week a recording belongs to, so the third segment is left off
 * rather than invented. Raised with Design.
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
 * the institution's problem to see, not a row a student should open. The
 * canvas's `progress` — "watched to 48:20" — has no source at all; nothing in
 * either database records what a student has opened, let alone where they got
 * to. It is left empty rather than guessed at, and is raised with Design.
 */
export function toStudentMedia(m: WireMediaItem): MediaItem {
  const [kind, type] = KIND[m.kind]

  return {
    kind,
    type,
    course: m.courseLabel ?? "",
    title: m.title,
    meta: mediaMeta(m),
    progress: "",
    when: shortDate(m.createdAt),
  }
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
    // The canvas opens a row onto more detail and the wire carries one body,
    // so there is nothing further to show. Raised with Design.
    more: "",
  }
}

/** One of the institution's own announcements. */
export function toStudentAnnouncement(
  a: WireAnnouncement,
  institution: string
): Announcement {
  // "Registry · University of Lagos · to 100L". The audience is real now; the
  // author is not — published_by is a user id and no name is on the wire.
  const to =
    a.audience === null || a.audience.length === 0
      ? ""
      : `to ${a.audience.join(", ")}`

  return {
    kind: "GENERAL",
    title: a.title,
    when: shortDate(a.publishedAt),
    from: [institution, to].filter((part) => part !== "").join(" · "),
    body: a.content,
    more: "",
  }
}
