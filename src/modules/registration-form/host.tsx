"use client"

import { createContext, useContext, useMemo } from "react"
import type { ReactNode } from "react"

/**
 * WHICH HOST THE BUILDER IS MOUNTED ON — B141 §1.2.
 *
 * ===================================================================
 * "ONE SCREEN ON TWO HOSTS", AND WHAT THAT COSTS IF IT IS AMBIENT
 * ===================================================================
 * §1.2 rules: "Parameterise the data layer by host and mount the same
 * components." The components are the school's own builder — twenty-five
 * hooks called from nine of them, several nested three deep — so the host
 * cannot sensibly be a prop: it would thread through every component that
 * renders another, and a single missed hand-off would be invisible.
 *
 * It is genuinely AMBIENT: fixed for the lifetime of a mount, decided by
 * whoever mounted it, and read far from where it was set. That is what a
 * context is for, and it is the one thing in this module that is.
 *
 * ===================================================================
 * THE REGISTRY IS THE DEFAULT, AND THE DANGEROUS FAILURE IS IMPOSSIBLE
 * ===================================================================
 * `useRegistrationFormHost()` answers the registry when no provider is above
 * it, rather than throwing. The reason is not convenience — it is that the
 * failure mode of a missing provider must not be a wrong-school read.
 *
 * With this default, a console mount that forgot its provider would use the
 * registry's BASE and ask the PLATFORM host for `/registration-forms/draft`,
 * which is not a route there: it 404s. Nothing loads, loudly. The alternative
 * failure — a console mount silently reading whichever school the cache
 * happened to hold — is the worst outcome available on this surface, and the
 * scope below is what makes it unreachable.
 *
 * Throwing was the other candidate. It would make the same bug a crash rather
 * than a 404, at the cost of a provider in every one of the module's existing
 * mounts and its suites. A 404 on a route that does not exist is a clear
 * enough signal to not be worth that.
 */
export type RegistrationFormHost =
  | { readonly kind: "registry" }
  | { readonly kind: "console"; readonly tenantId: number }

/** The school's own portal, where the host IS the tenant. */
export const REGISTRY_HOST: RegistrationFormHost = { kind: "registry" }

/** The Qverse console, which must name the school in every path. */
export function consoleHost(tenantId: number): RegistrationFormHost {
  return { kind: "console", tenantId }
}

/**
 * The path every request is built from.
 *
 * ONE STRING, WHICH IS WHY §6c's MIRROR MATTERS. The console's routes are the
 * registry's under a prefix — `/platform/tenants/{id}/registration-forms/...`
 * against `/registration-forms/...` — so the whole of "parameterise the data
 * layer by host" is this function. Were the paths spelt differently on the
 * two hosts, all twenty-two call sites would need to know which host they
 * were on.
 */
export function registrationFormBase(host: RegistrationFormHost): string {
  return host.kind === "registry"
    ? "/registration-forms"
    : `/platform/tenants/${host.tenantId}/registration-forms`
}

/**
 * The cache scope — the segment every query key carries.
 *
 * ===================================================================
 * WITHOUT THIS, SCHOOL B's BUILDER SHOWS SCHOOL A's FORM
 * ===================================================================
 * The keys used to root at a flat `["registration-form"]`, and the hook's own
 * docblock argued for it: "A tenant id in the key would be a second source of
 * truth for something the request cannot vary." That was TRUE on one host —
 * the registry's host IS the tenant, so the request genuinely cannot vary.
 *
 * It is false the moment the console mounts the same screen. There, one
 * `QueryClient` with a two-minute `staleTime` serves the whole app, and
 * moving from school A's builder to school B's is a client-side navigation
 * inside it. For up to two minutes B's operator would be shown A's draft —
 * and `useBuilderWrite`'s `setQueryData` would then splice B's write onto A's
 * cached entry.
 *
 * Nothing caught it because no test mounts two schools; the two-school test
 * landed with this function.
 */
export function registrationFormScope(host: RegistrationFormHost): string {
  return host.kind === "registry" ? "registry" : `tenant:${host.tenantId}`
}

const HostContext = createContext<RegistrationFormHost | null>(null)

/**
 * Names the host for everything mounted inside it.
 *
 * The value is memoised on the tenant id so a re-render does not hand the
 * hooks a new object identity, which would change nothing about the keys but
 * would churn every `useMemo` downstream that depends on the host.
 */
export function RegistrationFormHostProvider({
  host,
  children,
}: {
  host: RegistrationFormHost
  children: ReactNode
}) {
  /*
   * MEMOISED ON THE ID ALONE, which is the only thing that can vary, and
   * narrowed to a primitive first so the dependency is statically checkable —
   * `react-hooks/exhaustive-deps` refuses a complex expression in the array,
   * and it is right to: a dependency it cannot read is one it cannot verify.
   */
  const tenantId = host.kind === "console" ? host.tenantId : null

  const value = useMemo<RegistrationFormHost>(
    () => (tenantId === null ? REGISTRY_HOST : consoleHost(tenantId)),
    [tenantId]
  )

  return <HostContext.Provider value={value}>{children}</HostContext.Provider>
}

/** The host this component is mounted on — the registry when unprovided. */
export function useRegistrationFormHost(): RegistrationFormHost {
  return useContext(HostContext) ?? REGISTRY_HOST
}
