import { describe, expect, it } from "vitest"

import {
  REGISTRY_HOST,
  admissionListBase,
  admissionListIsWritable,
  consoleHost,
  registrationFormBase,
  registrationFormScope,
} from "@/modules/registration-form/host"
import { registrationFormKeys } from "@/modules/registration-form/services/registration-form.service"

/**
 * B141 §1.2 — "one screen on two hosts", and the two things that makes true.
 *
 * ===================================================================
 * WHY A TEST THAT MOUNTS NOTHING
 * ===================================================================
 * The wrong-school read this prevents is not reachable from any mounted test
 * in this repo: it needs one `QueryClient`, a two-minute `staleTime` and a
 * client-side navigation between two schools' builders. Nothing mounts two
 * schools, which is exactly why the flat key survived to be shipped.
 *
 * So the invariant is asserted on the keys themselves, where it is cheap and
 * total: no key for one school may equal any key for another.
 */
describe("the builder's base path", () => {
  it("is the registry's own path on the school's host", () => {
    expect(registrationFormBase(REGISTRY_HOST)).toBe("/registration-forms")
  })

  /**
   * THE CONSOLE'S PATH IS THE REGISTRY'S UNDER A PREFIX, which is the whole
   * of §1.2's "parameterise the data layer". B139 §6c asked for the mirror and
   * the backend was corrected to provide it; this is the client half of that
   * agreement, and it is asserted by CONSTRUCTION rather than by a literal, so
   * the two cannot drift.
   */
  it("is that same path under the console's prefix", () => {
    expect(registrationFormBase(consoleHost(42))).toBe(
      `/platform/tenants/42${registrationFormBase(REGISTRY_HOST)}`
    )
  })
})

describe("the admission list's base, which is the exception", () => {
  /**
   * THE PREMISE ABOVE IS FALSE FOR EXACTLY ONE PATH FAMILY, and it shipped
   * broken because of it.
   *
   * `registrationFormBase`'s own docblock asserts "the console's routes are
   * the registry's under a prefix". Twenty-one of the twenty-two call sites
   * are. The admission list is not: the console's is
   * `/platform/tenants/{id}/admission-list` (`routes/api/platform.php:1166`),
   * OUTSIDE the registration-form prefix, because the route's comment puts the
   * list on the Fees & contracts surface and gates it on `contracts.read`.
   *
   * Composed from `registrationFormBase` the console asked for
   * `…/registration-forms/admission-list`, which is not a route there. The
   * 404 drew as an empty admission list — the exact reading B143 §5 opens by
   * forbidding, "neither an empty list nor a zero".
   */
  it("is the registry's, inside the registration-form prefix", () => {
    expect(admissionListBase(REGISTRY_HOST)).toBe(
      `${registrationFormBase(REGISTRY_HOST)}/admission-list`
    )
  })

  /**
   * AND THE CONSOLE'S IS *NOT* THAT PATH UNDER A PREFIX. Both halves: the
   * literal the route table gives, AND that it differs from what the generic
   * base would have produced — which is the assertion that reddens if somebody
   * "simplifies" this back into `registrationFormBase`.
   */
  it("is outside that prefix on the console", () => {
    expect(admissionListBase(consoleHost(42))).toBe(
      "/platform/tenants/42/admission-list"
    )

    expect(admissionListBase(consoleHost(42))).not.toBe(
      `${registrationFormBase(consoleHost(42))}/admission-list`
    )
  })

  /**
   * THE WINDOW IS B139 §6e's, AND IT IS THE SCHOOL'S STATE, NOT THE HOST'S.
   *
   * This used to assert the console could never write the list, on a true
   * reading of the route table: it had none of the three verbs. It has all
   * three now, because a go-live clause (`admission_list_imported`) could
   * otherwise not be met by anybody — a school Qverse is standing up has
   * nobody in its registry yet, its primary admin having been invited and not
   * signed in.
   *
   * §6e: "Once a school passes go-live, the console stays read-only on its
   * admission list." So the console writes BEFORE go-live and not after, and
   * the registry writes always — its own registrar owns that list in both
   * states.
   *
   * ASSERTED AS A PAIR ON THE CONSOLE. The before-live half alone would pass
   * against a gate that never closes, and the after-live half alone against
   * one that never opens.
   */
  it("lets the console write this list only until the school is live", () => {
    expect(admissionListIsWritable(consoleHost(42), false)).toBe(true)
    expect(admissionListIsWritable(consoleHost(42), true)).toBe(false)
  })

  /** The registrar owns the list before AND after go-live. */
  it("never withholds it from the registry", () => {
    expect(admissionListIsWritable(REGISTRY_HOST, false)).toBe(true)
    expect(admissionListIsWritable(REGISTRY_HOST, true)).toBe(true)
  })

  /**
   * DEFAULTS TO WRITABLE, so a caller that has not loaded the live flag yet
   * gets the cards rather than silently losing them — the alternative default
   * hides the upload whenever the drawer's read is in flight, which is the
   * reported bug wearing a different hat.
   */
  it("assumes not-yet-live when nobody says", () => {
    expect(admissionListIsWritable(consoleHost(42))).toBe(true)
  })
})

describe("the cache scope", () => {
  it("tells the registry and a school apart", () => {
    expect(registrationFormScope(REGISTRY_HOST)).toBe("registry")
    expect(registrationFormScope(consoleHost(7))).toBe("tenant:7")
  })

  /**
   * NO SCHOOL'S SCOPE CAN COLLIDE WITH THE REGISTRY'S. A school literally
   * named "registry" is not possible — the scope is built from an id — but the
   * assertion is cheap and the failure it guards is a console operator being
   * shown the portal's cached draft.
   */
  it("cannot collide with the registry's", () => {
    for (const id of [1, 7, 42, 999]) {
      expect(registrationFormScope(consoleHost(id))).not.toBe(
        registrationFormScope(REGISTRY_HOST)
      )
    }
  })
})

describe("every cache key is scoped by host", () => {
  /** Each factory, with arguments where it takes them. */
  const keysFor = (host: Parameters<typeof registrationFormScope>[0]) => [
    registrationFormKeys.all(host),
    registrationFormKeys.draft(host),
    registrationFormKeys.versions(host),
    registrationFormKeys.admissionListCount(host),
    registrationFormKeys.admissionListAll(host),
    registrationFormKeys.admissionList(host, "all", ""),
    registrationFormKeys.admissionUploads(host),
    registrationFormKeys.submissionsAll(host),
    registrationFormKeys.submissions(host, "all", ""),
    registrationFormKeys.submission(host, 3),
  ]

  /**
   * THE TEST THE SHIPPED CODE WOULD HAVE FAILED.
   *
   * Every key rooted at a flat `["registration-form"]`, so school A's draft
   * and school B's draft were the SAME cache entry. One `QueryClient` with a
   * two-minute `staleTime` serves the whole app, and moving between two
   * schools' builders in the console is a client-side navigation inside it —
   * so for up to two minutes B's operator saw A's form, and
   * `useBuilderWrite`'s `setQueryData` spliced B's write onto A's entry.
   */
  it("gives two schools no key in common", () => {
    const a = keysFor(consoleHost(1)).map((k) => JSON.stringify(k))
    const b = keysFor(consoleHost(2)).map((k) => JSON.stringify(k))

    expect(a).toHaveLength(10)
    expect(a.filter((key) => b.includes(key))).toEqual([])
  })

  /** And the registry shares none of them either. */
  it("gives the registry no key in common with a school", () => {
    const registry = keysFor(REGISTRY_HOST).map((k) => JSON.stringify(k))
    const school = keysFor(consoleHost(1)).map((k) => JSON.stringify(k))

    expect(registry.filter((key) => school.includes(key))).toEqual([])
  })

  /**
   * AND THE SCOPE IS THE SECOND SEGMENT, which is what makes
   * `admissionListAll(host)` a prefix of `admissionList(host, …)` and so able
   * to invalidate it. A scope appended at the END would break every
   * prefix-invalidation in the module silently — the writes would succeed and
   * the lists would go stale.
   */
  it("keeps the scope where prefix invalidation still works", () => {
    const host = consoleHost(5)
    const all = registrationFormKeys.admissionListAll(host)
    const one = registrationFormKeys.admissionList(host, "registered", "ada")

    expect(all[0]).toBe("registration-form")
    expect(all[1]).toBe("tenant:5")
    expect(one.slice(0, all.length)).toEqual([...all])
  })
})
