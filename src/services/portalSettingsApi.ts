import apiClient from "@/lib/clients/apiClient"
import { featureRegistryListResponseSchema } from "@/schemas/featureRegistry.schema"

/**
 * What the institution's own Settings screen reads about its integrations.
 *
 * Served on the institution's host, so the tenant comes from the request and
 * is never named by the client. The rows are the same health checks the
 * console drawer's Integrations card reads (Q26) — read from the collector's
 * table, never recomputed here, so the two cards cannot disagree about one
 * institution's health.
 *
 * Admin-only on the server: it refuses without `settings.manage`, naming the
 * permission in a `{ error: { code } }` envelope.
 */

/** The collector's verdict. Null where a check has never run. */
export type IntegrationStatus = "OK" | "WARN" | "FAIL"

export type WireIntegrationCheck = {
  key: string
  /** The row's label, as the drawer's card words it. */
  label: string
  /** Null when the check has never run — the card draws "Not measured". */
  status: IntegrationStatus | null
  summary: string | null
  /** Allow-listed per check; null when the check carries nothing shown here. */
  detail: Record<string, unknown> | null
  checkedAt: string | null
}

/** Authenticated — apiClient attaches the bearer only when asked. */
const AUTH = { access_token: true } as const

export const portalSettingsApi = {
  integrations: () =>
    apiClient
      .get<{
        data: WireIntegrationCheck[]
      }>("/portal-settings/integrations", AUTH)
      .then((r) => r.data ?? []),

  /**
   * The institution's own feature catalogue: label, category and the five
   * marks that decide whether a row is a switch at all.
   *
   * PARSED, NOT CAST, and the reason is the marks. They decide whether a
   * control is drawn, so a response that stopped carrying one would otherwise
   * draw a paid module with a live switch. `featureRegistryApi.list()` casts
   * the same endpoint, which is how its schema came to describe a shape the
   * server cannot send without anybody noticing.
   *
   * Admin-only on the server: it refuses without `features.manage`, naming
   * the permission in the same `{ error: { code } }` envelope the
   * integrations read uses. The Settings screen opens for more roles than
   * hold that permission, so the card draws the server's refusal rather than
   * assuming the reader has it.
   */
  registry: () =>
    apiClient
      .get<unknown>("/portal-settings/registry", AUTH)
      .then((r) => featureRegistryListResponseSchema.parse(r).registry),

  /**
   * Move the institution's own switches.
   *
   * THE WHOLE MAP, every time, because that is what this endpoint expects:
   * `FeatureFlagController::update` decides every refusal on the switches a
   * request MOVES rather than the ones it names, precisely so a school whose
   * state the platform left inconsistent can still save. Sending one key
   * would work, but the screen holds the whole map and the server is built
   * for it.
   *
   * A refusal arrives as 400 with `fieldErrors` keyed by registry key — the
   * sentences the caller shows verbatim.
   */
  setFeatures: (flags: Record<string, boolean>) =>
    apiClient.post<{ success?: boolean; flags?: Record<string, boolean> }>(
      "/portal-settings/features",
      { flags },
      AUTH
    ),
}

export const portalSettingsQueryOptions = {
  integrations: () => ({
    queryKey: ["portal-settings", "integrations"] as const,
    queryFn: () => portalSettingsApi.integrations(),
  }),
  registry: () => ({
    queryKey: ["portal-settings", "registry"] as const,
    queryFn: () => portalSettingsApi.registry(),
  }),
}
