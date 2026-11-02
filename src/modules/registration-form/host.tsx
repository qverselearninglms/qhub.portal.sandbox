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
 * THE ONE PATH FAMILY THAT IS *NOT* THE REGISTRY'S UNDER A PREFIX.
 *
 * `registrationFormBase`'s docblock above claims the console's routes are the
 * registry's under a prefix. That is true of twenty-one of the twenty-two call
 * sites and FALSE of the admission list, which was measured rather than
 * assumed by reading both route tables:
 *
 *  - registry: `/registration-forms/admission-list`
 *    (`routes/api.php:170` mounts `registration_form.php` under that prefix,
 *    and `registration_form.php:57` groups `admission-list` inside it)
 *  - console:  `/platform/tenants/{id}/admission-list`
 *    (`routes/api/platform.php:1166`) — OUTSIDE the registration-form prefix,
 *    because the list is "the source a waiver is written against" and the
 *    route's own comment puts it on the Fees & contracts surface B93 ruling 9
 *    defined, gated on `contracts.read` rather than `regforms.read`.
 *
 * So composing it from `registrationFormBase` asked the console for
 * `/platform/tenants/{id}/registration-forms/admission-list`, which is not a
 * route on that host: the tab 404'd, and the badge counting the list 404'd
 * with it. The 404 drew as an empty admission list, which is exactly the
 * reading B143 §5 opens by forbidding — "neither an empty list nor a zero".
 *
 * A SECOND FUNCTION AND NOT A SPECIAL CASE INSIDE THE FIRST, because the two
 * prefixes differ in the grant they are behind as well as in their spelling.
 * A caller reaching for this is reaching for the Fees & contracts surface.
 */
export function admissionListBase(host: RegistrationFormHost): string {
  return host.kind === "registry"
    ? "/registration-forms/admission-list"
    : `/platform/tenants/${host.tenantId}/admission-list`
}

/**
 * WHETHER THIS HOST CAN WRITE THE ADMISSION LIST AT ALL.
 *
 * NOT A POLICY DECISION TAKEN HERE — a reading of the route table. Both hosts
 * now have `admission-list/check`, `/import` and `/uploads`: the registry's on
 * the tenant host, and the console's on `/platform/tenants/{id}/…` under
 * `contracts.manage`.
 *
 * THIS DOCBLOCK USED TO SAY THE CONSOLE HAD NONE OF THE THREE, and that was
 * true and is the thing that changed. B143 §7 deferred them ("Not building,
 * confirmed: Submissions and the admission-list writes") and scheduled the
 * pre-go-live write of B139 §6e for whenever the go-live verb landed, because
 * it needs `tenants.live_at`. The go-live verb has since shipped, and a tester
 * standing up a school found the consequence of the deferral outliving its
 * reason: `admission_list_imported` is a go-live clause, and a school Qverse
 * is standing up has nobody in its registry yet to meet it — its primary admin
 * is invited and has not signed in. The tab told the operator the upload
 * "comes in a later update" and the school could not go live.
 *
 * THE WINDOW IS B139 §6e's, NOT THE HOST'S: "Once a school passes go-live, the
 * console stays read-only on its admission list." Before go-live Qverse is
 * standing the school up; afterwards the list is the school's own register of
 * who it admitted, and a Qverse actor rewriting it would be editing a live
 * record from outside the institution. The API refuses it there too — 409,
 * `ADMISSION_LIST_READ_ONLY_AFTER_GO_LIVE` — so this is the drawn half of a
 * rule the server also keeps.
 *
 * THE REGISTRY IS NEVER GATED BY IT. A school's own registrar owns the list
 * before and after go-live; `schoolIsLive` only ever withholds the console's
 * copy.
 *
 * DEFAULTS TO `false`, so a caller that does not know yet gets the writable
 * arm rather than silently withholding it. The alternative default hides the
 * cards whenever the live flag has not loaded, which is the bug this replaces
 * wearing a different hat.
 */
export function admissionListIsWritable(
  host: RegistrationFormHost,
  schoolIsLive = false
): boolean {
  return host.kind === "registry" || !schoolIsLive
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
