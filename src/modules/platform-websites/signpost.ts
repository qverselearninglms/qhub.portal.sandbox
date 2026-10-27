/**
 * THE DRAWER'S WEBSITE PANE, as B132 §3 rules it — a SIGNPOST.
 *
 * ===================================================================
 * §3 IN FULL, BECAUSE IT IS SHORT AND IT IS THE WHOLE SPEC
 * ===================================================================
 * "Pattern: both now follow the Settlements / Academic calendar signpost:
 * title, one-line purpose, 'Open full screen ↗', then the embedded screen."
 * "Website (`dTabSite` → `Website Builder.dc.html`): Purpose line: 'This
 * school's public site on Qverse — pages, branding, domain and publish state.'
 * Same withholding rule." And: "'Open full screen ↗' shows only inside the
 * drawer (B94 §12)."
 *
 * The withholding rule is B94 §1's, restated in §3: "If production has no
 * route yet, the tab is withheld from menuDefs, not drawn empty." That is why
 * `site` was absent from `DrawerMenu` rather than stubbed, and the route now
 * exists — `/platform/websites`, which mounts the B114 builder.
 *
 * ===================================================================
 * THE CONSTANTS LIVE HERE AND NOT IN THE TAB
 * ===================================================================
 * The route helper is read by the tab that links to it AND by the page that
 * answers the link, so a change to the parameter's name cannot land in one
 * without the other. The two sentences sit beside it because they are §3's and
 * are pinned by code point in the suite.
 */

/** §3's purpose line, verbatim. */
export const WEBSITE_PANE_PURPOSE =
  "This school's public site on Qverse — pages, branding, domain and publish state."

/**
 * §3's fourth element, which B94 §12 puts on drawer tabs and nowhere else —
 * the console's own Websites view does not carry it, because it is already
 * full screen and the link would point at itself.
 */
export const WEBSITE_PANE_OPEN_FULL_SCREEN = "Open full screen ↗"

/**
 * The console route the link opens, carrying the school.
 *
 * WHY A PARAMETER AT ALL: an operator who reached this pane did so by opening
 * one institution, and a link that landed them on an empty typeahead would ask
 * them to name the school they are already looking at. The page seeds its
 * picker from this and is otherwise unchanged, so the view remains the one
 * thing it was — a builder for whichever school is picked.
 */
export const WEBSITE_TENANT_PARAM = "tenant"

export function websitesRouteFor(tenantId: number): string {
  return `/platform/websites?${WEBSITE_TENANT_PARAM}=${tenantId}`
}

/**
 * The school a `?tenant=` carries, or null.
 *
 * Null for anything that is not a positive whole number, which covers the
 * parameter being absent, empty, a word, a float or a negative — every one of
 * those is "no school named", and a page that fell back to NaN would ask
 * `useInstitutions` for a tenant that cannot exist.
 */
export function tenantIdFromParam(
  raw: string | null | undefined
): number | null {
  if (raw === null || raw === undefined || !/^[0-9]+$/.test(raw)) {
    return null
  }

  const id = Number(raw)

  return Number.isSafeInteger(id) && id > 0 ? id : null
}
