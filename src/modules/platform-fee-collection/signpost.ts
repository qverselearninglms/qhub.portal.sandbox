/**
 * THE DRAWER'S FEE-COLLECTION PANE, as B132 §3 rules every pane of its kind —
 * a SIGNPOST.
 *
 * ===================================================================
 * §3's PATTERN, AND WHERE THIS PANE'S COPY COMES FROM
 * ===================================================================
 * "Pattern: both now follow the Settlements / Academic calendar signpost:
 * title, one-line purpose, 'Open full screen ↗', then the embedded screen."
 * And: "'Open full screen ↗' shows only inside the drawer (B94 §12)."
 *
 * The title and the purpose line are not this file's words. They are the ones
 * the drawer itself draws for this pane — `Marketing Intelligence.dc.html:3349`,
 * the `dTabCollect` block — lifted verbatim, middle clause and all.
 *
 * ===================================================================
 * WHAT THE CANVAS'S IFRAME BECOMES, AS ON WEBSITE
 * ===================================================================
 * §3's fourth element is an `<iframe src="{{ dCollectSrc }}">`, because on a
 * canvas the only way to show another drawn screen is to frame its file. The
 * full screen is a console ROUTE in production, so the embed becomes the link
 * — which is what "Open full screen ↗" was for — and the pane draws the facts
 * its own purpose line opens with instead of being drawn empty, which §3
 * forbids in as many words.
 *
 * ===================================================================
 * THE CONSTANTS LIVE HERE AND NOT IN THE TAB
 * ===================================================================
 * The route helper is read by the tab that links to it AND by the page that
 * answers the link, so a change to the parameter's name cannot land in one
 * without the other.
 */

/**
 * ONE READING OF `?tenant=`, NOT A SECOND ONE.
 *
 * `tenantIdFromParam` is not website-specific: it is "the school a `?tenant=`
 * carries, or null", and its refusals — absent, empty, a word, a float, a
 * negative, `0x10`, `1e3`, a non-safe integer — are a fifteen-case table
 * pinned by that module's own suite. This surface takes the same parameter
 * under the same name, so it takes the same reading. A private copy here would
 * be a second table that agrees by habit until one of them is corrected.
 */
export { tenantIdFromParam } from "@/modules/platform-websites/signpost"

/** MI:3349's pane title. */
export const COLLECTION_PANE_TITLE = "Fee collection"

/**
 * THE PURPOSE LINE — B139 §6a item 5's, which REPLACED MI:3349's.
 *
 * The drawn one promised three things: "who collects each of this school's
 * fees, the gateway and split behind them, and today's collection status".
 * The middle clause is the Fees & contract tab's subject and the last is a
 * payments figure `…/fee-collection` does not answer, so two thirds of it
 * pointed at controls this surface does not have. §6a replaces it with what
 * the surface is, and says who decides it.
 */
export const COLLECTION_PANE_PURPOSE =
  "Who collects this school's fees, and how a fee is marked paid when the school collects it. Set by Qverse."

/**
 * §3's third element, which B94 §12 puts on drawer tabs and nowhere else — the
 * console's own full-screen view does not carry it, because it is already full
 * screen and the link would point at itself.
 */
export const COLLECTION_PANE_OPEN_FULL_SCREEN = "Open full screen ↗"

/**
 * The parameter the link carries.
 *
 * Spelled the same as the Websites signpost's, deliberately: an operator who
 * follows one of these links and then the other is naming the same school to
 * the same console, and two names for that would be two things to keep in step.
 */
export const COLLECTION_TENANT_PARAM = "tenant"

/**
 * The console route the link opens, carrying the school.
 *
 * WHY A PARAMETER AT ALL: an operator who reached this pane did so by opening
 * one institution, and a link that landed them on an empty typeahead would ask
 * them to name the school they are already looking at.
 */
export function feeCollectionRouteFor(tenantId: number): string {
  return `/platform/fee-collection?${COLLECTION_TENANT_PARAM}=${tenantId}`
}
