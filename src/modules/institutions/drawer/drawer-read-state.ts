/**
 * The Institution drawer's three read states — B163.
 *
 * WHAT THIS REPLACES. The shipped loader was `if (!data) return null`, so an
 * open drawer with nothing to show rendered NOTHING and the operator saw the
 * estate list behind it. Three different situations collapsed into that one
 * blank: a first read in flight, a read that failed, and a query evicted from
 * cache. B163 draws all three, and this module holds the rules and the words
 * so each can be asserted once without a DOM.
 *
 * WHY A QUERY GETS EVICTED, since it is the case that produced the bug. The
 * session banner lives on `/platform/signin`, a different route, so the idle
 * deadline UNMOUNTS the platform tree. The drawer's query loses its only
 * observer, the default `gcTime` of five minutes starts, and the operator is
 * by definition away for at least the thirty-minute deadline — so the entry
 * is garbage-collected before they return. The restore then remounts the
 * drawer with no data. `useInstitution` raises `gcTime` past the deadline for
 * that reason; see the note there.
 *
 * ON `placeholderData`, which B163 §3 names: it is deliberately NOT used.
 * React Query already retains `data` across a refetch of the same key, which
 * is the whole of what §3 asks for on screen. A bare `keepPreviousData` would
 * hold the PREVIOUS institution's record under the next institution's id —
 * the defect `PeopleTab.test.ts` ("holds the last answer for a page turn and
 * for nothing else") and `portal/page.tsx` ("NO placeholderData") already
 * guard against. The load-bearing half of §3's data-layer line is `gcTime`.
 */

import { clockWat } from "@/lib/datetime"

/** The four states the drawer can be in, in the canvas's own vocabulary. */
export type DrawerReadState = "loading" | "failed" | "stale" | "loaded"

/**
 * Which state the drawer is in.
 *
 * Total over the two booleans that matter, and `data` decides first: §3 is
 * explicit that the fall back to the failure card happens "only when there is
 * no data at all", so a failed REFETCH keeps what it has and wears a chip
 * rather than throwing the operator out of the record they were reading.
 */
export function drawerReadState({
  hasData,
  failed,
}: {
  hasData: boolean
  failed: boolean
}): DrawerReadState {
  if (hasData) return failed ? "stale" : "loaded"

  return failed ? "failed" : "loading"
}

/**
 * The line under the skeleton (MI:2386).
 *
 * NULL when no name is in hand. §1 takes the name from "the estate list row
 * the operator clicked, which is already in hand" — true of a click, and NOT
 * true of the path that produced this bug: a session restore navigates
 * straight to `/platform/{id}`, where the drawer opens from the URL with no
 * clicked row, and the estate list that would name it is still loading. The
 * canvas has no name-less wording, so this answers null and the surface draws
 * the skeleton without the line rather than composing one. Reported to Design
 * rather than filled in; see DESIGN_NOTE_B163_loading_line_without_a_name.
 */
/**
 * The name-less wording, ruled by B172 §4.
 *
 * It returned NULL without a name, and the line simply did not draw. That was
 * the honest shipped answer while the question was open — the three candidate
 * wordings were all authored copy nobody had drawn — and the case is reached
 * on exactly the path B163 exists to fix: a session restore or a bookmark to
 * `/platform/{id}`, where there is no clicked row and the estate list that
 * would name the institution is still in flight.
 *
 * B172 §4: "'Loading this institution…' (the canvas's `|| \"this
 * institution\"`) stands as the name-less wording for the drawer. It's
 * reviewed copy as of this ruling. Never use the id."
 *
 * So the canvas's own fallback at `Marketing Intelligence.dc.html:8959` is
 * now reviewed rather than an unreachable demo guard, and it is lifted
 * verbatim. The id is still never used: "Loading institution 41…" names a
 * database row at an operator, which §4 forbids and which no other console
 * surface does.
 */
export const DRAWER_LOADING_UNNAMED = "Loading this institution…"

export function drawerLoadingLine(name: string | null | undefined): string {
  const named = (name ?? "").trim()

  return named === "" ? DRAWER_LOADING_UNNAMED : `Loading ${named}…`
}

/** The failure card's title (MI:2397). */
export const DRAWER_FAILED_TITLE = "This institution didn't load"

/**
 * The sentence to use when the envelope carried none (MI:2398, §2).
 *
 * Drawn copy, which is what makes it a legitimate `errorMessage` fallback —
 * `api-error.ts` is explicit that a client-composed sentence for a wordless
 * refusal is authored copy, and that a Design-drawn one is exactly this.
 */
export const DRAWER_FAILED_FALLBACK =
  "The read failed or your connection dropped."

/** Both sentences are followed by this one (§2). */
export const DRAWER_NOTHING_CHANGED = "Nothing was changed."

/** The failure card's body: the server's words, then the standing assurance. */
export function drawerFailureBody(why: string): string {
  return `${why} ${DRAWER_NOTHING_CHANGED}`
}

/** The primary button, which says what it is doing while it does it (§2). */
export function drawerRetryLabel(retrying: boolean): string {
  return retrying ? "Retrying…" : "Retry"
}

/**
 * The header's warn chip when a later read failed (MI:2432).
 *
 * The canvas renders `Couldn't refresh · showing {{ dStaleAt }} · Retry` with
 * `dStaleAt: "data from 14:22"`, which is §3's "showing data from {HH:MM}".
 */
export function drawerStaleChip(at: string): string {
  return `Couldn't refresh · showing data from ${at} · Retry`
}

/**
 * {HH:MM} for the chip — on the LAGOS clock, not the operator's own.
 *
 * Takes the epoch milliseconds React Query already stamps on a query
 * (`dataUpdatedAt`) so the chip names when the data on screen was read, not
 * when the refresh failed.
 *
 * WAT, because the console shows every other time that way (bundle 63 ruling
 * 8) and `console-dates.test.ts` enforces it repo-wide. The first version of
 * this read `getHours()` off a local `Date`, so staff outside Nigeria would
 * have been told their data was read at an hour that matched nothing else on
 * the screen. That guard caught it.
 *
 * Empty when there is no readable stamp. Unreachable from the stale state,
 * which has data by definition and so has a successful fetch behind it, but
 * the chip is suppressed rather than drawn half-written if it ever is.
 */
export function drawerStaleAt(updatedAt: number): string {
  if (!Number.isFinite(updatedAt) || updatedAt <= 0) return ""

  return clockWat(new Date(updatedAt))
}

/**
 * The skeleton's shapes, exactly as drawn (MI:2382-2385).
 *
 * Eight muted bars down the left rail at these widths, four tile shapes and
 * one card shape in the body. Constants rather than literals in the markup so
 * the count the ruling names is one thing a test can read.
 */
export const DRAWER_SKELETON_BARS = [
  "70%",
  "60%",
  "78%",
  "52%",
  "66%",
  "58%",
  "74%",
  "48%",
] as const

/** Four tile shapes above the card shape (MI:2384). */
export const DRAWER_SKELETON_TILES = [1, 2, 3, 4] as const
