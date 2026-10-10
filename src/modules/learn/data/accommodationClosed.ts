import { longDate, sessionName } from "@/modules/learn/data/accommodationCycle"
import type { WireMyCycle } from "@/services/myAccommodationApi"

/**
 * "Applications aren't open" — `acClosedOn` / `acClosedText`, the one-card state
 * a student who has not applied sees in every phase except `open`.
 *
 * Canvas: `Student App.dc.html`:1270 (the whole card is one line) and
 * `accommodation.js`:672 for the select, :673 for the text.
 *
 * THE COMPLEMENT OF THE INTRO, EXACTLY. `acClosedOn` is `!formOn && reapply &&
 * ph !== "open"` where the intro's is `ph === "open"` (js:671-672), so over a
 * student who may re-apply the two states partition the phases and can never
 * both be drawn.
 */

/** The card's heading, a literal (template:1270). */
export const APPLICATIONS_NOT_OPEN = "Applications aren't open"

/**
 * The second sentence of the closed branch, verbatim (js:673).
 *
 * Exported so a test can assert the words without re-typing a sentence that
 * names a real office and makes a real promise about the waitlist.
 */
export const LATE_REQUESTS_TAIL =
  "Late requests go to the Student Affairs hall office — beds that free up go to the waitlist first."

/**
 * The card's body, in whichever of its two branches the phase selects.
 *
 * `draft` — the registry has made the cycle and not opened it — gets the
 * forward-looking sentence with the open date. ALL FOUR OF THE OTHER PHASES
 * share the backward-looking one: `closed`, `offers`, `checkin` and `session`
 * all take the else branch in the canvas, so a student arriving during
 * allocation reads the same card as one arriving mid-session. That is the
 * canvas's own grouping and is lifted as it stands.
 *
 * Null — no card — in three cases, each of them a reported gap rather than a
 * sentence written here:
 *
 *   · `cycle === null`, an institution whose registry has made no cycle. The
 *     API serves it as a state (controller:145-147); the canvas's store always
 *     holds a cycle, so there is no drawn copy for "there is no cycle".
 *   · the cycle carries no session name, which both branches open by quoting.
 *   · the branch's own date is not served, which is the hole in "Applications
 *     for 2026/2027 open on ." The heading above it is a literal and stands.
 */
export function applicationsClosedText(
  cycle: WireMyCycle | null
): string | null {
  const session = sessionName(cycle)

  if (cycle === null || session === null) return null

  if (cycle.phase === "draft") {
    const opens = longDate(cycle.appOpenAt)

    return opens === null
      ? null
      : `Applications for ${session} open on ${opens}.`
  }

  const closed = longDate(cycle.appCloseAt)

  return closed === null
    ? null
    : `Applications for ${session} closed on ${closed}. ${LATE_REQUESTS_TAIL}`
}
