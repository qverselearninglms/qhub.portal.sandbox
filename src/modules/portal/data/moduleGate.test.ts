import { describe, expect, it } from "vitest"

import {
  ACCOMMODATION,
  INSTALLMENTS,
  BUILT_APPLICATION_FORM,
  MESSAGING,
  PAYMENTS,
  visibleNav,
  type ModuleFlagKey,
  type ModuleSurfaceMap,
} from "@/lib/feature-flags/moduleGate"
import {
  portalModuleNotice,
  portalRestoreOpens,
  portalShowsNotEnabled,
  portalViewFlag,
  portalViewOpens,
} from "@/modules/portal/data/moduleGate"
import {
  NAV_ADMIN,
  NAV_LECTURER,
  type PortalView,
} from "@/modules/portal/types"

/**
 * The admin shell's two flag-gated views: which flag governs each, what the
 * rail draws for them, and the words of the card that stands in when the
 * institution does not have the module.
 *
 * Every string asserted here is read off the canvas —
 * `Institution Portal.dc.html:1501-1506` and `:1961`, and the pre-filled
 * ticket at `:4047` — so a reworded sentence fails here rather than reaching a
 * screen. The curly quotes are the canvas's own and are typed as such.
 */

const SCHOOL = "University of Lagos"

/**
 * The views a module flag governs, as data — one list both cases read, so
 * they cannot disagree about the set the way they would with a literal each.
 *
 * `msgs` is the lecturer shell's, not the admin's: an admin has no inbox here
 * whatever the school has bought.
 */
const GATED: PortalView[] = ["acc", "inst", "msgs"]

describe("which flag governs an admin view", () => {
  it("names accommodation, installments and messaging, and nothing else", () => {
    expect(portalViewFlag("acc")).toBe(ACCOMMODATION)
    expect(portalViewFlag("inst")).toBe(INSTALLMENTS)
    // Gated because the school BUYS it — drawn as "Messaging · paid add-on"
    // at Marketing Intelligence.dc.html:6080.
    expect(portalViewFlag("msgs")).toBe(MESSAGING)

    expect(GATED).toHaveLength(3)
  })

  it("leaves every other view of either shell ungated", () => {
    const everything = [...NAV_ADMIN, ...NAV_LECTURER].map((e) => e.view)

    for (const view of everything) {
      if (GATED.includes(view)) continue
      expect(portalViewFlag(view)).toBeNull()
    }
  })
})

describe("the flag-gated entries in the admin rail", () => {
  it("carries the drawn labels and icons (IP:3053, IP:3055)", () => {
    const acc = NAV_ADMIN.find((e) => e.view === "acc")
    const inst = NAV_ADMIN.find((e) => e.view === "inst")

    expect(acc?.label).toBe("Accommodation")
    expect(acc?.d).toBe(
      "M3 18V7M3 14h18v4M21 18v-3a3 3 0 00-3-3h-8v2M7 12a2 2 0 100-4 2 2 0 000 4z"
    )
    // "Instalments" in the rail, one L, as drawn — the registry's label for
    // the same flag is "Installment plans".
    expect(inst?.label).toBe("Instalments")
    expect(inst?.d).toBe("M2 7h20v10H2zM6 11h3M11 11h3M16 11h2M6 14h12")
  })

  it("sits where the canvas puts them: Accommodation, Billing, Instalments", () => {
    const views = NAV_ADMIN.map((e) => e.view)

    expect(views.indexOf("acc")).toBeLessThan(views.indexOf("billing"))
    expect(views.indexOf("billing")).toBeLessThan(views.indexOf("inst"))
  })

  it("is in no lecturer rail — neither module is drawn in that shell", () => {
    const views = NAV_LECTURER.map((e) => e.view)

    expect(views).not.toContain("acc")
    expect(views).not.toContain("inst")
  })

  it("leaves the rail when the institution does not have the module", () => {
    /*
     * BUILT ON PURPOSE. The surface map says both modules' screens exist, so
     * the only thing left that can remove the entries is the institution's
     * flag — which is what this case is about. With an unbuilt map it would
     * pass whether the flag was read or not.
     */
    const off = visibleNav(
      NAV_ADMIN,
      (entry) => portalViewFlag(entry.view),
      { accommodation: false, installments: false },
      withBuilt(ACCOMMODATION, INSTALLMENTS)
    ).map((e) => e.view)

    expect(off).not.toContain("acc")
    expect(off).not.toContain("inst")
    // And the rest of the rail is untouched.
    expect(off).toContain("billing")
    expect(off).toHaveLength(NAV_ADMIN.length - 2)
  })
})

describe("the card the Messaging route answers with", () => {
  const notice = portalModuleNotice("msgs", SCHOOL)

  it("heads with the institution's own name, not the canvas's seed", () => {
    expect(notice?.heading).toBe(
      "Messaging isn't part of University of Lagos's plan"
    )
    expect(portalModuleNotice("msgs", "Ahmadu Bello University")?.heading).toBe(
      "Messaging isn't part of Ahmadu Bello University's plan"
    )
  })

  it("says the drawn sentence, word for word (Messaging Staff.dc.html:22)", () => {
    expect(notice?.body).toBe(
      "Official notices, channels and private questions are a paid " +
        "add-on. Ask Qverse to add Messaging to your subscription. Nothing " +
        "is sent or stored until it's on."
    )
  })

  it("offers NO button, because the drawn card has none", () => {
    /*
     * Accommodation has a pre-filled ticket; this does not, and the
     * difference is the canvas's. Qverse switches Accommodation on when a
     * school asks, so a ticket is the action — a paid add-on is a purchase,
     * and the drawn card names the action in prose instead ("Ask Qverse to
     * add Messaging to your subscription"). Asserted rather than left
     * unmentioned, because a helpful-looking ticket button is exactly the
     * thing somebody would add.
     */
    expect(notice?.cta).toBeNull()
  })

  it("draws nothing at all before the school is known", () => {
    expect(portalModuleNotice("msgs", "")).toBeNull()
  })
})

describe("the card the Accommodation route answers with", () => {
  const notice = portalModuleNotice("acc", SCHOOL)

  it("heads with the institution's own name, not the canvas's seed", () => {
    expect(notice?.heading).toBe(
      "Accommodation isn't enabled for University of Lagos"
    )
    expect(portalModuleNotice("acc", "Ahmadu Bello University")?.heading).toBe(
      "Accommodation isn't enabled for Ahmadu Bello University"
    )
  })

  it("says the drawn sentence, word for word (IP:1504)", () => {
    expect(notice?.body).toBe(
      "Qverse switches modules on when your school asks for them. " +
        "Raise a support ticket naming “Accommodation & hostels” — halls, " +
        "applications and allocation appear here as soon as it's on."
    )
  })

  it("offers the drawn button, and the ticket it pre-fills (IP:4047)", () => {
    expect(notice?.cta?.label).toBe("Raise a support ticket")
    expect(notice?.cta?.ticket).toEqual({
      subject: "Enable Accommodation & hostels",
      body: "Please switch on the Accommodation & hostels module for University of Lagos (it needs Fee payments on).",
    })
  })
})

describe("the card the Instalments route answers with", () => {
  const notice = portalModuleNotice("inst", SCHOOL)

  it("says the drawn sentences, word for word (IP:1961)", () => {
    expect(notice?.heading).toBe(
      "Instalment plans aren't enabled for University of Lagos"
    )
    expect(notice?.body).toBe(
      "Qverse switches them on with Fee payments when your school " +
        "asks. Raise a support ticket naming “Installment plans”."
    )
  })

  it("has no button — the canvas draws none on this card", () => {
    expect(notice?.cta).toBeNull()
  })
})

describe("what the card does with no institution behind it", () => {
  it("is not drawn at all rather than naming no school", () => {
    // chromeFor's rule: no identity rather than one that is not this one.
    expect(portalModuleNotice("acc", "")).toBeNull()
    expect(portalModuleNotice("inst", "")).toBeNull()
  })

  it("has nothing to say about an ungated view", () => {
    expect(portalModuleNotice("billing", SCHOOL)).toBeNull()
    expect(portalModuleNotice("overview", SCHOOL)).toBeNull()
  })
})

/** A surface map of this file's own; the app's is a frozen constant. */
function withBuilt(...keys: ModuleFlagKey[]): ModuleSurfaceMap {
  return {
    payments: keys.includes(PAYMENTS),
    installments: keys.includes(INSTALLMENTS),
    accommodation: keys.includes(ACCOMMODATION),
    messaging: keys.includes(MESSAGING),
    built_application_form: keys.includes(BUILT_APPLICATION_FORM),
  }
}

describe("whether the admin shell reopens a restored screen", () => {
  const built = withBuilt(ACCOMMODATION, INSTALLMENTS)

  it("reopens it when the flags have not been read — which is ALWAYS, here", () => {
    /*
     * `onRestore` runs synchronously in the render that first enables the
     * flags read, so at that seam `flags` is `undefined` every single time.
     * A gate wanting a definite "on" is therefore not "only a screen this
     * institution has" but "never a gated screen" — Accommodation and
     * Instalments would silently become Overview after a banner that said
     * "you'll land back on Accommodation", at a school that owns the module.
     *
     * So: restore it, and let the view's own gate draw the isn't-enabled card
     * when the answer lands.
     */
    expect(portalRestoreOpens("acc", undefined, built)).toBe(true)
    expect(portalRestoreOpens("inst", undefined, built)).toBe(true)
  })

  it("refuses a module the school is KNOWN not to have", () => {
    expect(portalRestoreOpens("acc", { accommodation: false }, built)).toBe(
      false
    )
    // Absent from the catalogue is a definite off as well.
    expect(portalRestoreOpens("inst", {}, built)).toBe(false)
  })

  it("reopens a module the school has and this build drew", () => {
    expect(portalRestoreOpens("acc", { accommodation: true }, built)).toBe(true)
  })

  it("refuses a module the school HAS but this build has no screens for", () => {
    expect(
      portalRestoreOpens("acc", { accommodation: true }, withBuilt())
    ).toBe(false)
  })

  it("never refuses an ungated screen, answered or not", () => {
    expect(portalRestoreOpens("billing", undefined, built)).toBe(true)
    expect(portalRestoreOpens("overview", {}, built)).toBe(true)
    expect(portalRestoreOpens("support", { accommodation: false }, built)).toBe(
      true
    )
  })
})

describe("whether the admin view may draw the module", () => {
  /*
   * NOT `!portalShowsNotEnabled`. That is false on an unknown flag, so the
   * page drew the module while the flags read was still in flight — the exact
   * case `showsNotEnabled` refuses to draw the CARD for, for the same reason.
   */
  const built = withBuilt(ACCOMMODATION, INSTALLMENTS)

  it("draws nothing while the read has no answer", () => {
    expect(portalViewOpens("acc", undefined, built)).toBe(false)
    expect(portalShowsNotEnabled("acc", undefined)).toBe(false)
  })

  it("draws the module on a definite on, with the screens built", () => {
    expect(portalViewOpens("acc", { accommodation: true }, built)).toBe(true)
  })

  it("refuses a definite off", () => {
    expect(portalViewOpens("acc", { accommodation: false }, built)).toBe(false)
  })

  it("refuses a module this build has no screens for, flag or no flag", () => {
    expect(portalViewOpens("acc", { accommodation: true }, withBuilt())).toBe(
      false
    )
  })

  it("lets an ungated view through whatever the flags say", () => {
    expect(portalViewOpens("billing", undefined, built)).toBe(true)
    expect(portalViewOpens("billing", { accommodation: false }, built)).toBe(
      true
    )
  })
})

describe("whether the admin view answers with the card", () => {
  it("answers with it on a definite off — not a 404 and not a blank frame", () => {
    expect(portalShowsNotEnabled("acc", { accommodation: false })).toBe(true)
    expect(portalShowsNotEnabled("inst", {})).toBe(true)
  })

  it("draws nothing while the read has no answer", () => {
    // The heading names the school. A blip is not grounds for saying it.
    expect(portalShowsNotEnabled("acc", undefined)).toBe(false)
    expect(portalShowsNotEnabled("inst", undefined)).toBe(false)
  })

  it("draws nothing over a module the school has, or an ungated view", () => {
    expect(portalShowsNotEnabled("acc", { accommodation: true })).toBe(false)
    expect(portalShowsNotEnabled("billing", { accommodation: false })).toBe(
      false
    )
  })
})
