import { courseList } from "@/modules/portal/data/gradebook"
import { EMPTY, rollFigure } from "@/modules/portal/data/overview"
import type { OverviewFigure } from "@/modules/portal/data/overview"
import type { Discussion, MediaItem } from "@/modules/portal/seed"
import type { WireCourseAggregate } from "@/services/gradebookApi"
import type { WireInstitutionOverview } from "@/services/institutionOverviewApi"
import type { WireMessageThread } from "@/services/messagesApi"

/**
 * The dashboard's figures on the side the institution's own record does not
 * answer: the lecturer's four tiles, their side panel and their engagement
 * cards, plus the two admin tiles whose source can still be in flight.
 *
 * Every figure here was a literal shown to every reader in the estate — "2"
 * courses, "2,140" students, "72%" engagement, "CSC 201 · engagement 78%",
 * "Week 7". Bundle 24's rule is the one this file exists to keep: a figure the
 * page cannot compute renders the dash with the reason in words, never a
 * number nobody measured and never a zero (README:486, canvas IP:2317-2324).
 *
 * The sources are the queries the page already runs — the gradebook's course
 * aggregate, the media list, the discussions of the course on screen — so
 * nothing here fetches and nothing here rounds a number the server sent.
 */

/** A tile whose source has not answered: the dash, and no delta under it. */
export const UNMEASURED: OverviewFigure = { value: EMPTY, delta: "" }

/**
 * Engagement, which nothing measures yet.
 *
 * The canvas's own unmeasured form — "— · not measured yet" (IP:2317-2320) —
 * and the same pair activeThisWeekFigure() renders for the admin tile beside
 * it. The drawn accent on the delta goes with the measured figure: an accent
 * on "not measured yet" would colour the absence of a number.
 */
export const ENGAGEMENT_TILE: OverviewFigure = {
  value: EMPTY,
  delta: "not measured yet",
}

/**
 * Students on the roll, while the institution's figures are still in flight.
 *
 * The fallback this replaces sent `roll: { count: 0 }` into rollFigure(),
 * which printed "0" — a dashboard asserting an empty institution for as long
 * as the request took, and for good after it failed.
 */
export function rollTile(
  overview: WireInstitutionOverview | undefined
): OverviewFigure {
  return overview === undefined ? UNMEASURED : rollFigure(overview)
}

/**
 * Teaching staff — the lecturer row count, with the invitation state under it.
 *
 * Same rule as the roll: "0" · "all active" said this institution employs
 * nobody and that all nobody of them are active.
 */
export function teachingStaffTile(
  overview: WireInstitutionOverview | undefined,
  invitesPending: boolean
): OverviewFigure {
  if (overview === undefined) return UNMEASURED

  return {
    value: overview.teachingStaff.toLocaleString(),
    delta: invitesPending ? "invites pending" : "all active",
  }
}

/**
 * "My courses" — the offerings this lecturer is on this term, named underneath.
 *
 * Null while the gradebook has not answered: the course list is what every
 * other lecturer figure narrows by, so a dash here and a dash beside it are
 * one fact, not four.
 */
export function myCoursesTile(codes: string[] | null): OverviewFigure {
  if (codes === null) return UNMEASURED

  return { value: codes.length.toLocaleString(), delta: courseList(codes) }
}

/**
 * "My students" — the enrolments across those courses.
 *
 * The canvas's "across both" counts the fixture's two courses; this reader
 * may teach one, or five. The delta drops where there are no courses rather
 * than counting a cohort of none across none.
 */
export function myStudentsTile(
  courses: WireCourseAggregate[] | null
): OverviewFigure {
  if (courses === null) return UNMEASURED

  const enrolled = courses.reduce((n, c) => n + c.enrolledCount, 0)

  return {
    value: enrolled.toLocaleString(),
    delta:
      courses.length === 0
        ? ""
        : `across ${courses.length} course${courses.length === 1 ? "" : "s"}`,
  }
}

/**
 * "My media" — the shelf this lecturer's Media view draws, counted.
 *
 * The same narrowed list, so the tile and the shelf it points at cannot
 * disagree. Null until both the media and the courses that narrow it are in.
 */
export function myMediaTile(items: MediaItem[] | null): OverviewFigure {
  if (items === null) return UNMEASURED

  return { value: items.length.toLocaleString(), delta: "in the library" }
}

/** A row in the dashboard's side panel. */
export type TeachingSideRow = {
  k: string
  v: string
  tone?: "accent" | "warn"
}

/**
 * "My teaching", the lecturer's side panel.
 *
 * Bundle 34's rule for a panel of facts: a fact with no source has no row —
 * unlike a tile, which holds its place in a fixed grid of four. Three of the
 * four drawn rows have no source at all. Per-course engagement is the
 * Engagement tile's own unmeasured figure said twice, and "Next teaching
 * week" counts against a teaching calendar this estate does not keep; both
 * are omitted rather than dashed. Media awaiting transcode is a count of
 * rows, so it stays — including at zero, which is measured.
 */
export function teachingSideRows(items: MediaItem[] | null): TeachingSideRow[] {
  if (items === null) return []

  return [
    {
      k: "Media awaiting transcode",
      v: String(items.filter((m) => m.status === "PROCESSING").length),
    },
  ]
}

/** One of the dashboard's engagement cards. */
export type TeachingCard = {
  title: string
  sub: string
  rows: { k: string; v: string; pct: number }[]
}

/**
 * The lecturer's engagement row.
 *
 * "Live class attendance" is drawn from the ENDED classes' registers
 * (IP:2367); `mine` answers SCHEDULED and LIVE only and there is no register
 * endpoint yet, so the card is omitted rather than drawn over three invented
 * clinics. "Discussion involvement" is the canvas's own derivation — the
 * threads on screen, their posters over the enrolled cohort — and is omitted
 * while there are none, since a card of no bars is a heading with nothing
 * under it. "Marks by status" is already the term's own rows.
 */
export function teachingEngagement(
  discussions: Discussion[],
  marks: { k: string; v: string; pct: number }[]
): TeachingCard[] {
  return [
    ...(discussions.length === 0
      ? []
      : [
          {
            title: "Discussion involvement",
            sub: "Participants who posted",
            rows: discussions.slice(0, 3).map((d) => ({
              k: d.title,
              v: `${d.inv}%`,
              pct: d.inv,
            })),
          },
        ]),
    {
      title: "Marks by status",
      sub: "your grade rows this term",
      rows: marks,
    },
  ]
}

/**
 * The Messages badge — conversations with something unread in them.
 *
 * The canvas's own count (IP:2196), and the same list the Messages surface
 * draws, so the badge cannot disagree with the page it points at. The nav
 * hides it at zero and writes "9+" past nine; that formatting belongs to the
 * shell that draws the pill, not to the count.
 */
export function unreadThreads(
  threads: WireMessageThread[] | undefined
): number {
  if (threads === undefined) return 0

  return threads.filter((t) => t.unread).length
}
