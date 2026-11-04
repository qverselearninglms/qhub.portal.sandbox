/**
 * The two signpost panes with no feature module of their own — B132 §3.
 *
 * `platform-fee-collection/signpost.ts` and `platform-settlements/signpost.ts`
 * hold their panes' words because those panes have a console route on the
 * other side and the route helper has to be shared with the page that answers
 * it. Streaming and Fees & contract have no standalone page, so there is no
 * route to share and no module to put one in — their words live here, beside
 * the header that draws them.
 *
 * Both are lifted from the MI canvas verbatim.
 */

/** MI:3410's pane title. */
export const STREAMING_PANE_TITLE = "Streaming"

/** MI:3410's purpose line. */
export const STREAMING_PANE_PURPOSE =
  "Which platform carries this school's broadcast lectures."

/**
 * MI:3468's pane title, with the entity decoded.
 *
 * The canvas writes `Fees &amp; contract` because it is HTML; the drawn word
 * is an ampersand, and a lift that carried the entity through would put
 * "Fees &amp; contract" on screen.
 */
export const FEES_CONTRACT_PANE_TITLE = "Fees & contract"

/** MI:3468's purpose line, both sentences. */
export const FEES_CONTRACT_PANE_PURPOSE =
  "What Qverse collects for this school, whose money each fee is, and where it lands. Published versions never change; editing publishes the next one."

/** MI:3436's pane title. */
export const PROGRAMMES_PANE_TITLE = "Programmes"

/** MI:3436's purpose line. */
export const PROGRAMMES_PANE_PURPOSE =
  "Programmes, courses by level, coordinators and lecturer assignments."

/** MI:3444's pane title. */
export const CALENDAR_PANE_TITLE = "Academic calendar"

/** MI:3444's purpose line. */
export const CALENDAR_PANE_PURPOSE =
  "Choose who sets this school's session dates, and see or approve them."

/** §3's third element, on the two panes that have a route to open. */
export const PANE_OPEN_FULL_SCREEN = "Open full screen ↗"

/**
 * The console route the Programmes link opens, carrying the school.
 *
 * `/platform/programmes` exists, which is what makes the link honest here —
 * the Academic calendar pane has no standalone page, so it draws none.
 */
export function programmesRouteFor(tenantId: number): string {
  return `/platform/programmes?tenant=${tenantId}`
}
