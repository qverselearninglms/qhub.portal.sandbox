import type {
  WireMyApplication,
  WireMyCycle,
} from "@/services/myAccommodationApi"
import { trackerIsDrawn } from "@/modules/learn/data/accommodationTracker"

/**
 * WHICH OF THE SEVEN DRAWN STATES THIS SCREEN IS IN.
 *
 * All seven are one screen in the canvas — one template block, one store, and
 * seven `sc-if`s over it (Student App.dc.html:1227-1410) — so there is one
 * predicate and not seven, and this is it.
 *
 * NAMED AND EXPORTED RATHER THAN INLINED IN THE VIEW, for the reason
 * `learnRestoreOpens` is: a condition written inside a component can only be
 * asserted by grepping the page's source text, and a source-text assertion
 * cannot tell a selector that resolves correctly from one whose inputs are
 * always undefined. Every row of the table below is called by a test.
 *
 * ===================================================================
 * THE CANVAS'S OWN SELECTION LOGIC (accommodation.js:667-672, 731-735)
 * ===================================================================
 *
 *     const formOn  = !!S.form && ph === "open";                     // js:667
 *     const reapply = !a || a.status === "WITHDRAWN";                 // js:670
 *     out.acFormOn   = formOn;                                        // js:668
 *     out.acStepsOn  = !formOn && !!a;                                // js:668
 *     out.acIntroOn  = !formOn && reapply && ph === "open";           // js:671
 *     out.acClosedOn = !formOn && reapply && ph !== "open";           // js:672
 *     out.acTrackOn  = !formOn && !!a && trackStatuses.indexOf(status) >= 0;
 *     out.acOfferOn  = !formOn && status === "OFFERED";               // js:733
 *     out.acPaidOn   = !formOn && status === "PAID";                  // js:734
 *     out.acResOn    = !formOn && status === "CHECKED_IN";            // js:735
 *
 * ===================================================================
 * THE ONLY REAL PRECEDENCE IS `formOn` OVER EVERYTHING
 * ===================================================================
 * Every other state is guarded by `!formOn`, so the form is not an overlay: it
 * REPLACES whatever card is underneath. Below it the six cards cannot collide,
 * and that is provable rather than hoped. `Application` has exactly twelve
 * statuses (Application.php:69-91, and the count is pinned at tracker
 * test:978); the eight `TRACK_STATUSES`, plus OFFERED, PAID and CHECKED_IN,
 * plus WITHDRAWN — the one status that is both absent from `TRACK_STATUSES`
 * and inside `reapply` — partition all twelve with no overlap and no
 * remainder. So the order the cards are tested in is a convenience for the
 * reader; `reapply` is tested first all the same, because that is the term
 * WITHDRAWN would otherwise fall past on its way to no card at all.
 *
 * ===================================================================
 * WHICH CYCLE EACH TERM READS ITS PHASE OFF
 * ===================================================================
 * The canvas cannot answer this: its store holds one cycle and the API serves
 * two. `formOn`, the intro and the closed notice are the branches with NO
 * application to read a cycle off, so they read `GET /me/cycle` — which is the
 * `cycle` argument here — and they read the server's own `applicationsOpen`
 * rather than comparing the phase string themselves. Everything drawn BESIDE
 * an application reads `application.cycle` instead, inside the card's own model
 * (MyAccommodationController:734-766): `Cycle::applicantCycle()` ranks `draft`
 * above `session`, so for a resident between sessions the two reads are
 * different rows, and a card drawn from both printed a bed under the wrong
 * session's name. Nothing in this file touches `application.cycle`.
 *
 * `cycle === null` IS A SERVED STATE (controller:145-147) AND HAS NO DRAWN
 * CARD. It is not open, so it selects the closed notice, whose sentence
 * `applicationsClosedText` then withholds — the heading is drawn alone. The
 * missing card is reported, not filled.
 */

/** Which one card is drawn under the rail. */
export type AccommodationCard =
  | "intro"
  | "closed"
  | "offer"
  | "paid"
  | "resident"
  | "tracker"

export type AccommodationScreen = {
  /** `acFormOn` (js:668). While it is true, `card` is null. */
  formOn: boolean
  /** `acStepsOn` (js:668) — the five-dot rail, above whatever `card` names. */
  stepsOn: boolean
  /** The one card, or null while the form is up or the status is undrawn. */
  card: AccommodationCard | null
}

/**
 * The one status that is inside `reapply` and outside `TRACK_STATUSES`
 * (js:670). Named because the partition argument above turns on it.
 */
export const WITHDRAWN = "WITHDRAWN"

/**
 * `ph === "open"`, as the server answers it.
 *
 * `applicationsOpen` is `Cycle::PHASE_OPEN` computed server-side
 * (controller:172), so the phase string is never compared here. A null cycle is
 * not open: there is no cycle to be open.
 */
function applicationsOpen(cycle: WireMyCycle | null): boolean {
  return cycle !== null && cycle.applicationsOpen
}

/** The six cards, in the order the reader should read them. */
function cardFor(
  application: WireMyApplication | null,
  open: boolean
): AccommodationCard | null {
  /*
   * `reapply` FIRST (js:670), because it is the only branch that answers for
   * `application === null` and every branch below it reads `.status`.
   *
   * WITHDRAWN's SAFETY IS THE PARTITION AND NOT THIS POSITION, which was worth
   * checking rather than assuming: moving this branch below the tracker was
   * tried and changed no answer, because WITHDRAWN matches nothing else. What
   * the position buys is the null, and the test that pins WITHDRAWN to the
   * intro asserts the partition — that `TRACK_STATUSES` really does exclude it
   * — rather than this line's order.
   */
  if (application === null || application.status === WITHDRAWN) {
    return open ? "intro" : "closed"
  }

  if (application.status === "OFFERED") return "offer"
  if (application.status === "PAID") return "paid"
  if (application.status === "CHECKED_IN") return "resident"
  if (trackerIsDrawn(application.status)) return "tracker"

  /*
   * A THIRTEENTH STATUS DRAWS NOTHING. The twelve partition exhaustively
   * today, so this is unreachable; a status added server-side would reach it,
   * and it has no drawn card by definition. No card is the honest answer and
   * the rail above it still draws, because the application is real.
   */
  return null
}

export function accommodationScreen({
  application,
  cycle,
  draftOpen,
}: {
  /** `GET /me/application`, or null for a student who has not applied. */
  application: WireMyApplication | null
  /** `GET /me/cycle`'s cycle — the APPLICANT cycle, never the application's. */
  cycle: WireMyCycle | null
  /**
   * `S.form` (js:667) — whether a draft is open, which is LOCAL STATE.
   *
   * The canvas keeps it in its store, so it survives a refetch and not a
   * reload, and this client holds it the same way. It is only half of
   * `formOn`: if the registry closes applications while a draft is open the
   * form goes away and the student falls through to the closed notice with the
   * draft still in hand and nothing drawn for it.
   */
  draftOpen: boolean
}): AccommodationScreen {
  const open = applicationsOpen(cycle)
  const formOn = draftOpen && open

  if (formOn) return { formOn: true, stepsOn: false, card: null }

  return {
    formOn: false,
    stepsOn: application !== null,
    card: cardFor(application, open),
  }
}
