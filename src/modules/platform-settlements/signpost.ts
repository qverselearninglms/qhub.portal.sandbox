/**
 * THE DRAWER'S SETTLEMENTS PANE, as B132 §3 rules every pane of its kind.
 *
 * §3 names this pane as the PATTERN the others were made to follow — "both now
 * follow the Settlements / Academic calendar signpost" — and the pane itself
 * shipped without the header it is the exemplar of. The title and purpose are
 * not this file's words: they are the ones the drawer draws for this pane,
 * `Marketing Intelligence.dc.html:3452`, the `dTabSettle` block, lifted
 * verbatim including the three-way list at the end.
 *
 * Mirrors `platform-fee-collection/signpost.ts` deliberately, including the
 * shared `?tenant=` reading — an operator who follows one of these links and
 * then the other is naming the same school to the same console.
 */

export { tenantIdFromParam } from "@/modules/platform-websites/signpost"

/** MI:3452's pane title. */
export const SETTLEMENTS_PANE_TITLE = "Settlements"

/** MI:3452's purpose line, verbatim. */
export const SETTLEMENTS_PANE_PURPOSE =
  "Monthly remittance statements, Qverse revenue, and this school's waivers, discount codes and late fees."

/** §3's third element, which B94 §12 puts on drawer tabs and nowhere else. */
export const SETTLEMENTS_PANE_OPEN_FULL_SCREEN = "Open full screen ↗"

/** The parameter the link carries, spelled as every other signpost spells it. */
export const SETTLEMENTS_TENANT_PARAM = "tenant"

/**
 * The console route the link opens, carrying the school.
 *
 * `/platform/settlements` exists, which is what makes the link honest here and
 * what makes it absent on the streaming and fees-contract panes.
 */
export function settlementsRouteFor(tenantId: number): string {
  return `/platform/settlements?${SETTLEMENTS_TENANT_PARAM}=${tenantId}`
}
