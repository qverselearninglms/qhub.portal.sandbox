import type { MediaItem, MediaType } from "@/modules/portal/seed"
import type { WireMediaItem } from "@/services/institutionMediaApi"

/**
 * Media, wire shape to the shape the canvas draws.
 *
 * The canvas's month names again, not a locale's: en-GB writes "Sept" where
 * the canvas writes "Sep".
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

/** VIDEO → Video. The canvas filters on title case; the backend stores upper. */
const KIND: Record<WireMediaItem["kind"], MediaType> = {
  VIDEO: "Video",
  AUDIO: "Audio",
  PDF: "PDF",
}

/**
 * "1.8 GB" and "940 MB", as the canvas writes them.
 *
 * Gigabytes carry one decimal and megabytes none — that is what the canvas
 * shows in both forms, not a rule invented here.
 */
export function formatSize(bytes: number): string {
  if (bytes >= 1_000_000_000) {
    return `${(bytes / 1_000_000_000).toFixed(1)} GB`
  }

  return `${Math.round(bytes / 1_000_000)} MB`
}

/**
 * "1h 42m" and "58m".
 *
 * Minutes are zero-padded only when hours precede them — the canvas writes
 * "1h 02m" but "58m", so the padding belongs to the two-part form.
 */
export function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.round((seconds % 3600) / 60)

  if (hours === 0) {
    return `${minutes}m`
  }

  return `${hours}h ${String(minutes).padStart(2, "0")}m`
}

/**
 * "1.8 GB · 1h 42m", or just the size when there is no duration.
 *
 * The canvas's PDF form is "8.2 MB · 34 pages", and nothing in the backend
 * stores a page count — so a PDF shows its size alone rather than a fabricated
 * length. Raised with Design.
 */
export function sizeLen(m: WireMediaItem): string {
  const size = formatSize(m.bytes)

  return m.durationSeconds === null
    ? size
    : `${size} · ${formatDuration(m.durationSeconds)}`
}

/** "Aug 24" — the canvas's short form. */
export function mediaWhen(iso: string | null): string {
  if (iso === null) return ""

  const at = new Date(iso)

  return `${MONTHS[at.getMonth()]} ${at.getDate()}`
}

export function toMediaItem(m: WireMediaItem): MediaItem {
  return {
    id: String(m.id),
    type: KIND[m.kind],
    title: m.title,
    // A missing tutor is left empty rather than named "Unknown" — the canvas
    // has no such label and inventing one would put a word in its mouth.
    by: m.tutor ?? "",
    course: m.courseLabel ?? "",
    // The canvas draws one target; several levels read as a list.
    target: m.levels.join(", "),
    sizeLen: sizeLen(m),
    when: mediaWhen(m.createdAt),
    // Estate-wide means Qverse delivered it; anything else was uploaded here.
    src: m.estateWide ? "PLATFORM" : "PORTAL",
    status: m.status,
    // Verbatim from the transcoder — a reason paraphrased is a reason nobody
    // can act on.
    failedReason: m.failedReason,
  }
}
