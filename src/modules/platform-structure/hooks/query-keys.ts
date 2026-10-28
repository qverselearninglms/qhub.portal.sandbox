/**
 * The structure read's query key.
 *
 * Rooted on `["institutions", tenantId, …]` like every other per-school
 * console read — the drawer's own tabs key the same way (`["institutions",
 * tenantId, "fee-collection"]`, `[…, "site"]`) — so invalidating one school
 * invalidates this with it.
 *
 * ONE KEY FOR THE WHOLE TAB, because there is one read. Both cards, the
 * table's programme counts and the select's options are all derived from it,
 * so there is nothing a second key could refetch independently.
 */
export const structureKeys = {
  all: ["institutions"] as const,
  structure: (tenantId: number) =>
    [...structureKeys.all, tenantId, "structure"] as const,
}
