"use client"

import { useQuery } from "@tanstack/react-query"

import { tenantFeatureQueryOptions } from "@/services/tenantFeatureApi"
import type { FeatureFlagMap } from "@/schemas/featureFlags.schema"

/**
 * This institution's module flags, for the shell that has to draw its own
 * navigation from them.
 *
 * `enabled` is the session: the read carries the bearer, so an observer still
 * mounted when sign-out empties the cache would otherwise ask the server again
 * with a token the tab no longer has. Every other read on the portal and the
 * student app is written the same way.
 *
 * `undefined` while it is in flight or after it failed, which is NOT the same
 * as "no modules": `moduleGate` draws neither the nav item nor the
 * isn't-enabled card until it has an answer. A blip in the network must not
 * tell a school it does not own a module it paid for.
 */
export function useTenantFeatures(authed: boolean): {
  flags: FeatureFlagMap | undefined
} {
  const query = useQuery({
    ...tenantFeatureQueryOptions.current(),
    enabled: authed,
    // Which modules a school owns changes when QHub staff flip a switch in the
    // console, which is rare and never mid-session. Three minutes is the stale
    // time the administrator's own flags screen already uses.
    staleTime: 1000 * 60 * 3,
  })

  return { flags: query.data?.flags }
}
