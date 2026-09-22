/**
 * The address an institution is reachable at from the moment it is registered
 * (D5, README:846-849): `{slug}.qhub.qverselearning.org`.
 *
 * One rule, in one place, on both sides of the wire. The backend holds the
 * same mapping in `Tenant::hostLabel()` / `Tenant::instantHost()`, and its
 * fixtures are this module's test cases verbatim: three copies of a mapping
 * rule is three mappings, and a console that names one address while the
 * browser's address bar shows another is worse than naming none.
 */

/** The zone every instant address sits in — `config('tenancy.instant_suffix')`. */
export const INSTANT_HOST_SUFFIX = "qhub.qverselearning.org"

/**
 * The whole of what the address keeps (`Tenant::INSTANT_HOST_LABEL_MAX`).
 *
 * A NEW slug is alphanumeric and no longer than this, so for one of those the
 * mapping is the identity and the address IS the slug — which is the point of
 * both the limit and the character rule.
 */
export const INSTANT_HOST_LABEL_MAX = 20

/**
 * The hostname label a slug maps to (Q14, README:1042-1043).
 *
 * Lowercase; every run of characters a hostname label may not contain
 * collapsed to a single "-"; the ends trimmed of hyphens; cut to twenty
 * characters. It earns its keep on the institutions onboarded while "_" was
 * still accepted: `fed_poly` keeps its slug — the slug is its database name —
 * and displays `fed-poly` everywhere.
 *
 * The cut is applied after the trim, exactly as the backend applies it, so a
 * slug long enough to be cut mid-hyphen maps to the same stable label on both
 * sides rather than to two nearly-identical ones.
 */
export function hostLabel(slug: string): string {
  const label = slug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")

  return label.slice(0, INSTANT_HOST_LABEL_MAX)
}

/**
 * `{label}.qhub.qverselearning.org` — the address, for any slug that has one.
 *
 * A slug that maps to no label gets no address: a bare suffix names a host
 * that does not exist, and by this module's own rule naming none is the
 * smaller lie. Callers render the empty string as the absence it is, which is
 * what they showed before there was a mapping at all.
 */
export function instantHost(slug: string): string {
  const label = hostLabel(slug)

  return label === "" ? "" : `${label}.${INSTANT_HOST_SUFFIX}`
}

/**
 * A slug suggested from an institution's name, for the wizard.
 *
 * Deliberately NOT `hostLabel()`: the mapping above renders the address of a
 * slug that already exists, while this proposes a slug that does not. A new
 * slug may hold no hyphen at all — it is the database name as well as the
 * address (`ProvisionTenantRequest`, Q14) — so the separators are dropped
 * rather than mapped, and the result is short enough that its address is the
 * slug itself. Suggesting `university-of-lagos` would produce a value the API
 * refuses and a wizard that bounces on its own default.
 */
export function suggestSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .replace(/^[^a-z]+/, "")
    .slice(0, INSTANT_HOST_LABEL_MAX)
}
