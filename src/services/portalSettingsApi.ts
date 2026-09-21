import apiClient from "@/lib/clients/apiClient"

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
}

export const portalSettingsQueryOptions = {
  integrations: () => ({
    queryKey: ["portal-settings", "integrations"] as const,
    queryFn: () => portalSettingsApi.integrations(),
  }),
}
