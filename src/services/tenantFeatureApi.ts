import { z } from "zod"

import { createApiQueryOptions } from "@/lib/clients/apiClient"
import apiClient from "@/lib/clients/apiClient"
import { featureFlagMapSchema } from "@/schemas/featureFlags.schema"
import type { FeatureFlagMap } from "@/schemas/featureFlags.schema"

/**
 * Which of this institution's modules are switched on, for whoever is signed
 * in — `GET /api/v1/tenant/features`.
 *
 * WHY THIS EXISTS ALONGSIDE `featureFlagApi`, which reads the same data from
 * `GET /portal-settings/features`. That one is the administrator's flags
 * SCREEN: the API gates it on `features.manage`, which only `super_admin` and
 * `admin` hold. A student or a lecturer reading it gets a 403, `flags` arrives
 * undefined, and the legacy guard's `isFeatureEnabled` falls through to
 * "everything is on" — so the two shells the drawn modules are mostly for are
 * the two that endpoint cannot gate at all.
 *
 * `/tenant/features` is the read on its own: `auth:api` only, no role and no
 * permission. Which modules a school bought is not a secret from its own
 * members, and it is what each of them needs in order to draw their own
 * navigation (START_HERE §5 step 1).
 *
 * NO TENANT ARGUMENT, deliberately: the institution comes from the host the
 * request arrives on and the token was issued on. There is no `instanceId`
 * parameter to pass, so nothing here can ask for another school's flags.
 *
 * THE ENVELOPE is `{ flags: { "<registry key>": boolean } }` — byte-identical
 * to `/portal-settings/features`, which is why `FeatureFlagMap` is reused
 * rather than copied. The API returns EVERY non-withdrawn catalogue key, never
 * a subset, so a key that is off is never confusable with a key that was not
 * returned; a key that IS absent has been withdrawn from the catalogue, and
 * `moduleGate` reads that as off rather than on.
 *
 * AND IT IS PARSED, not cast. `apiClient.get<T>` is a type assertion over
 * whatever came back, and what comes back is not always the API: a proxy, a
 * gateway error page or a later change to this endpoint can hand the shell
 * `{"flags": null}`, and a cast lets it through to a property read inside a
 * render. Parsed instead, so a body that is not this envelope fails the query
 * and the gate sees no answer — which it already has a state for ("unknown",
 * drawing neither the nav item nor the card) rather than a crash.
 *
 * THE ONE NORMALISATION: PHP serialises an empty associative array as `[]`, so
 * a tenant whose catalogue has no rows answers `{"flags": []}` where a tenant
 * with rows answers an object. Both are the same empty map and must read the
 * same way — every key absent, which this gate reads as off. A NON-empty array
 * is not a map and still fails.
 */

const AUTH = { access_token: true }

export const tenantFeatureResponseSchema = z.object({
  flags: z.preprocess(
    (raw) => (Array.isArray(raw) && raw.length === 0 ? {} : raw),
    featureFlagMapSchema
  ),
})

export type TenantFeatureResponse = {
  flags: FeatureFlagMap
}

export const tenantFeatureApi = {
  get: async (): Promise<TenantFeatureResponse> =>
    tenantFeatureResponseSchema.parse(
      await apiClient.get<unknown>("/tenant/features", AUTH)
    ),
}

export const tenantFeatureKeys = {
  all: ["tenant-features"] as const,
}

export const tenantFeatureQueryOptions = {
  /**
   * One key for the whole app: the answer depends on the host and the session,
   * neither of which this query takes as an argument, so there is nothing to
   * key it by. A sign-out empties the cache the way every other read on these
   * pages is emptied.
   */
  current: () =>
    createApiQueryOptions({
      queryKey: tenantFeatureKeys.all,
      queryFn: async () => await tenantFeatureApi.get(),
    }),
}
