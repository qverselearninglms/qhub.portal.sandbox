import { describe, expect, it } from "vitest"

import {
  ACCOMMODATION,
  INSTALLMENTS,
  BUILT_APPLICATION_FORM,
  MESSAGING,
  MODULE_SURFACE_BUILT,
  PORTAL_SURFACE_BUILT,
  STUDENT_SURFACE_BUILT,
  moduleState,
  moduleViewOpens,
  moduleViewRestores,
  navItemShown,
  PAYMENTS,
  showsNotEnabled,
  visibleNav,
  type ModuleFlagKey,
  type ModuleSurfaceMap,
} from "@/lib/feature-flags/moduleGate"
import { isFeatureEnabled } from "@/lib/feature-flags/featureAccess"
import { FEATURE_REGISTRY } from "@/config/featureRegistry"

/**
 * The gate on the three drawn modules (START_HERE §5 step 1).
 *
 * Everything here is about the direction each answer resolves in, because
 * every one of them is a decision that could have gone the other way and the
 * other way is a leak:
 *   - an ABSENT key means the catalogue entry was withdrawn, and reading it as
 *     enabled shows a withdrawn module as on;
 *   - NO ANSWER AT ALL means the read is in flight or failed, and reading it
 *     as off puts "Accommodation isn't enabled for {school}" on screen because
 *     of a network blip;
 *   - a flag ON for a module whose screens this build does not have would draw
 *     a nav pill onto an empty frame.
 */

/**
 * Every key the gate knows, which the case below asserts both surface maps
 * cover exactly.
 *
 * ⚠ ADDING A KEY TO THE UNION REDDENS THAT CASE UNTIL IT IS ADDED HERE TOO,
 * and that is the point: the maps are what decide whether a nav pill opens an
 * empty frame, so a key that reaches the union without reaching them would
 * otherwise go unnoticed. `built_application_form` is the fifth (B209 §5
 * stage 5) and the first whose two surfaces disagree.
 */
const ALL: ModuleFlagKey[] = [
  PAYMENTS,
  INSTALLMENTS,
  ACCOMMODATION,
  MESSAGING,
  BUILT_APPLICATION_FORM,
]

/**
 * A surface map of this test's own, handed to the predicate that needs one.
 *
 * `MODULE_SURFACE_BUILT` is `as const` and nothing assigns into it — not the
 * app and not this file. A shared mutable gate is one a forgotten `afterEach`
 * leaks across cases, and one any code could flip at runtime, which is not a
 * gate. So the "screens exist" half is proved by passing a map in.
 */
function withBuilt(...keys: ModuleFlagKey[]): ModuleSurfaceMap {
  return {
    payments: keys.includes(PAYMENTS),
    installments: keys.includes(INSTALLMENTS),
    accommodation: keys.includes(ACCOMMODATION),
    messaging: keys.includes(MESSAGING),
    built_application_form: keys.includes(BUILT_APPLICATION_FORM),
  }
}

describe("the surface maps the two apps read", () => {
  it("has one map per app and one entry per module", () => {
    // The switches each module's lifting slice flips. If either map disagrees
    // with its app's view branches, a nav pill opens an empty frame.
    for (const map of [PORTAL_SURFACE_BUILT, STUDENT_SURFACE_BUILT]) {
      expect(Object.keys(map).sort()).toEqual([...ALL].sort())
    }
  })

  it("has the student app's accommodation door open and the console's shut", () => {
    /*
     * THE ONE BIT THAT HAS MOVED, and the state of play written down rather
     * than described. The student app draws all seven of its states; the
     * console draws all seven staff tabs and two of their acts are not
     * finished. Each list is on `MODULE_SURFACE_BUILT`'s own docblock.
     *
     * Asserted as the exact pair and not as "at least one is true", so that a
     * slice flipping the wrong map fails here.
     */
    expect(STUDENT_SURFACE_BUILT.accommodation).toBe(true)
    expect(PORTAL_SURFACE_BUILT.accommodation).toBe(false)
  })

  it("keeps payments and installments shut on both apps", () => {
    for (const map of [PORTAL_SURFACE_BUILT, STUDENT_SURFACE_BUILT]) {
      expect(map[PAYMENTS]).toBe(false)
      expect(map[INSTALLMENTS]).toBe(false)
    }
  })

  it("is indexed by the API catalogue's own two surface names", () => {
    /*
     * The API's `FeatureCatalogue` entries declare
     * `surfaces => ['portal' => …, 'student' => …]`. This map is that field
     * client-side, so its keys are those two and no others — a third app
     * appearing here without a catalogue key, or a catalogue key with no map,
     * is the drift this asserts against.
     */
    expect(Object.keys(MODULE_SURFACE_BUILT).sort()).toEqual([
      "portal",
      "student",
    ])
    expect(MODULE_SURFACE_BUILT.portal).toBe(PORTAL_SURFACE_BUILT)
    expect(MODULE_SURFACE_BUILT.student).toBe(STUDENT_SURFACE_BUILT)
  })

  it("cannot be assigned into — by a test or by anything else", () => {
    /*
     * TWO ASSERTIONS PER MAP, one per layer. The `@ts-expect-error` is itself
     * the typecheck one: if a map ever stops being `Readonly` the write becomes
     * legal and the directive becomes an unused-directive error. The throw is
     * the runtime one, which `Readonly` alone does not give — a type is not a
     * lock, and this file used to flip an entry on the map the app reads and
     * put it back in an `afterEach`, which is a gate any code can flip and a
     * built surface leaked into every case after a forgotten reset.
     */
    expect(() => {
      // @ts-expect-error the surface map is frozen; pass a map instead
      PORTAL_SURFACE_BUILT.accommodation = true
    }).toThrow(TypeError)
    expect(PORTAL_SURFACE_BUILT.accommodation).toBe(false)

    expect(() => {
      // @ts-expect-error the surface map is frozen; pass a map instead
      STUDENT_SURFACE_BUILT.accommodation = false
    }).toThrow(TypeError)
    expect(STUDENT_SURFACE_BUILT.accommodation).toBe(true)
  })

  it("keeps the two apps independent — flipping one leaves the other shut", () => {
    /*
     * THE WHOLE POINT OF THE SPLIT, asserted rather than described. Before it,
     * `accommodation` was one bit for both apps, so the finished console could
     * not open without the unfinished student screens opening with it. These
     * are the two maps a slice would ship; the gate must read them apart.
     */
    const portalOnly = withBuilt(ACCOMMODATION)
    const studentShut = withBuilt()

    expect(
      navItemShown(ACCOMMODATION, { accommodation: true }, portalOnly)
    ).toBe(true)
    expect(
      navItemShown(ACCOMMODATION, { accommodation: true }, studentShut)
    ).toBe(false)
  })
})

describe("what the gate makes of one flag", () => {
  it("reads a true as on and a false as off", () => {
    expect(moduleState(ACCOMMODATION, { accommodation: true })).toBe("on")
    expect(moduleState(ACCOMMODATION, { accommodation: false })).toBe("off")
  })

  it("reads an ABSENT key as off — a withdrawn module is not a licence", () => {
    // The API returns every non-withdrawn catalogue key, so absence is a
    // withdrawal, not a gap.
    expect(moduleState(ACCOMMODATION, {})).toBe("off")
    expect(moduleState(INSTALLMENTS, { payments: true })).toBe("off")
  })

  it("reads no answer as unknown, not as off", () => {
    expect(moduleState(PAYMENTS, undefined)).toBe("unknown")
  })

  it("reads a body that is not a map as unknown too, and does not throw", () => {
    /*
     * A property read on `null` inside a render takes the whole shell down,
     * and `{"flags": null}` is what a proxy or a gateway error page hands
     * back. The reader parses the envelope so this should be unreachable; the
     * guard is here because "should be unreachable" and "cannot happen in a
     * render" are not the same claim. Cast, because the declared type is the
     * contract and this is the violation of it.
     */
    const lies = [null, "down for maintenance", 0] as unknown[]

    for (const lie of lies) {
      expect(() =>
        moduleState(PAYMENTS, lie as Parameters<typeof moduleState>[1])
      ).not.toThrow()
      expect(
        moduleState(PAYMENTS, lie as Parameters<typeof moduleState>[1])
      ).toBe("unknown")
    }
  })

  it("is the deliberate INVERSE of the legacy dashboard's reading", () => {
    // featureAccess.isFeatureEnabled resolves what it cannot find to enabled.
    // Same key, same empty map, opposite answers — which is why the drawn
    // modules could not be gated through it.
    expect(isFeatureEnabled("accommodation", {})).toBe(true)
    expect(moduleState(ACCOMMODATION, {})).toBe("off")

    expect(isFeatureEnabled("accommodation", undefined)).toBe(true)
    expect(moduleState(ACCOMMODATION, undefined)).toBe("unknown")
  })

  it("cannot be expressed in the legacy registry at all", () => {
    // The legacy catalogue is a different set of keys from the API's. If this
    // ever stops being true the two gates can be reconciled; until then they
    // are separate on purpose.
    const legacy = FEATURE_REGISTRY.map((f) => f.key)

    expect(legacy).not.toContain(INSTALLMENTS)
    expect(legacy).not.toContain(ACCOMMODATION)
    // The API's key is "payments"; the legacy one is "payment".
    expect(legacy).not.toContain(PAYMENTS)
    expect(legacy).toContain("payment")
  })
})

describe("whether a nav item is drawn", () => {
  it("needs the flag AND the screens — neither alone is enough", () => {
    const built = withBuilt(ACCOMMODATION)

    // The flag on, the screens missing.
    expect(
      navItemShown(ACCOMMODATION, { accommodation: true }, withBuilt())
    ).toBe(false)
    // Both.
    expect(navItemShown(ACCOMMODATION, { accommodation: true }, built)).toBe(
      true
    )
    // The screens built, the flag off or unanswered.
    expect(navItemShown(ACCOMMODATION, { accommodation: false }, built)).toBe(
      false
    )
    expect(navItemShown(ACCOMMODATION, undefined, built)).toBe(false)
  })

  it("is removed, not greyed: the entry leaves the rail (README B75)", () => {
    const NAV = [
      { view: "overview" as const },
      { view: "acc" as const },
      { view: "billing" as const },
      { view: "inst" as const },
    ]
    const flagOf = (entry: { view: string }): ModuleFlagKey | null =>
      entry.view === "acc"
        ? ACCOMMODATION
        : entry.view === "inst"
          ? INSTALLMENTS
          : null

    expect(
      visibleNav(
        NAV,
        flagOf,
        { accommodation: false, installments: false },
        withBuilt(ACCOMMODATION)
      ).map((n) => n.view)
    ).toEqual(["overview", "billing"])

    expect(
      visibleNav(
        NAV,
        flagOf,
        { accommodation: true, installments: false },
        withBuilt(ACCOMMODATION)
      ).map((n) => n.view)
    ).toEqual(["overview", "acc", "billing"])
  })

  it("leaves every ungated entry alone, flags or no flags", () => {
    const NAV = [{ view: "overview" }, { view: "settings" }]

    expect(visibleNav(NAV, () => null, undefined, withBuilt())).toHaveLength(2)
    expect(visibleNav(NAV, () => null, {}, withBuilt())).toHaveLength(2)
  })
})

describe("whether a nav click opens a module's view", () => {
  it("is the same condition as its nav item — no back door", () => {
    expect(
      moduleViewOpens(ACCOMMODATION, { accommodation: true }, withBuilt())
    ).toBe(false)

    const built = withBuilt(ACCOMMODATION)
    expect(moduleViewOpens(ACCOMMODATION, { accommodation: true }, built)).toBe(
      true
    )
    expect(
      moduleViewOpens(ACCOMMODATION, { accommodation: false }, built)
    ).toBe(false)
  })

  it("never refuses a view no flag governs", () => {
    expect(moduleViewOpens(null, undefined, withBuilt())).toBe(true)
    expect(moduleViewOpens(null, {}, withBuilt())).toBe(true)
  })
})

describe("whether a RESTORED session reopens a module's view", () => {
  const built = withBuilt(ACCOMMODATION)

  it("restores the screen when the flags have not been read yet", () => {
    /*
     * THE CASE THE WHOLE PREDICATE EXISTS FOR. `onRestore` runs synchronously
     * in the render that first enables the flags read, so `flags` is
     * `undefined` at that seam EVERY time — not sometimes. A gate asking for a
     * definite "on" there is not "only a screen this institution has", it is
     * "never a gated screen", including at a school that owns the module and
     * was just promised "you'll land back on {screen}".
     */
    expect(moduleViewRestores(ACCOMMODATION, undefined, built)).toBe(true)
    // And `moduleViewOpens`, the nav condition, is exactly the wrong answer
    // here — which is why the restore seam does not use it.
    expect(moduleViewOpens(ACCOMMODATION, undefined, built)).toBe(false)
  })

  it("refuses only a module this school is KNOWN not to have", () => {
    expect(
      moduleViewRestores(ACCOMMODATION, { accommodation: false }, built)
    ).toBe(false)
    // A withdrawn catalogue entry is a definite off as well.
    expect(moduleViewRestores(ACCOMMODATION, {}, built)).toBe(false)
  })

  it("restores a module the school has and this build drew", () => {
    expect(
      moduleViewRestores(ACCOMMODATION, { accommodation: true }, built)
    ).toBe(true)
  })

  it("refuses a module the school HAS but this build has no screens for", () => {
    // Known synchronously, never "unknown", so it can refuse safely — and it
    // must: there is no drawn copy for an empty module frame.
    expect(
      moduleViewRestores(ACCOMMODATION, { accommodation: true }, withBuilt())
    ).toBe(false)
  })

  it("never refuses a screen no flag governs, answered or not", () => {
    expect(moduleViewRestores(null, undefined, withBuilt())).toBe(true)
    expect(moduleViewRestores(null, {}, withBuilt())).toBe(true)
  })
})

describe("whether the isn't-enabled card is drawn", () => {
  it("is drawn on a definite off", () => {
    expect(showsNotEnabled(ACCOMMODATION, { accommodation: false })).toBe(true)
    // A withdrawn catalogue entry is an off too.
    expect(showsNotEnabled(ACCOMMODATION, {})).toBe(true)
  })

  it("is NOT drawn while the read has no answer", () => {
    // The card's heading names the school. A blip is not grounds for telling a
    // school what it does not own.
    expect(showsNotEnabled(ACCOMMODATION, undefined)).toBe(false)
  })

  it("is not drawn over a module the school has, or over an ungated view", () => {
    expect(showsNotEnabled(ACCOMMODATION, { accommodation: true })).toBe(false)
    expect(showsNotEnabled(null, { accommodation: false })).toBe(false)
  })
})
