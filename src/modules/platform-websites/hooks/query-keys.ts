/**
 * The website builder's query keys.
 *
 * Rooted on `["institutions", tenantId, …]` so a school's site sits in the
 * same subtree as every other per-school read the console holds — the drawer's
 * own tabs key the same way (`["institutions", tenantId, "settlement"]`), so
 * invalidating one school invalidates its site with it.
 */
export const websiteKeys = {
  all: ["institutions"] as const,
  site: (tenantId: number) => [...websiteKeys.all, tenantId, "site"] as const,
}
