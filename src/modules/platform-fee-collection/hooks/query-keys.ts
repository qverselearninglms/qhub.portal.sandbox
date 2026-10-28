/**
 * Fee collection's query keys.
 *
 * Rooted on `["institutions", tenantId, …]` so a school's collection setting
 * sits in the same subtree as every other per-school read the console holds —
 * the drawer's own tabs key the same way (`["institutions", tenantId,
 * "settlement"]`, `[…, "site"]`), so invalidating one school invalidates this
 * with it.
 */
export const feeCollectionKeys = {
  all: ["institutions"] as const,
  feeCollection: (tenantId: number) =>
    [...feeCollectionKeys.all, tenantId, "fee-collection"] as const,
}
