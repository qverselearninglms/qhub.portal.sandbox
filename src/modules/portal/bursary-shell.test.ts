import { describe, expect, it } from "vitest"

import {
  otherShell,
  SHELL_HOME,
  toPortalShells,
} from "@/modules/portal/data/shells"
import {
  NAV_ADMIN,
  NAV_LECTURER,
  portalNavFor,
  portalRoleFor,
  portalScreenLabel,
} from "@/modules/portal/types"

/**
 * THE BURSARY'S SHELL — B123.
 *
 * "An oversight, not a decision: bursary is admitted. The finance role belongs
 * in the institution portal." Before this a bursary officer was told the
 * account had no portal access — the one role whose whole job is the fees
 * screens, and whose home in the legacy shell was /admin/finance/fees.
 */

const ALL_ON = { accOn: true, instOn: true }

describe("who gets which shell", () => {
  it("admits the bursary", () => {
    expect(portalRoleFor(["BURSARY"])).toBe("bursary")
  })

  it("still refuses a student, for the reason that was always given", () => {
    // B123 leaves the student exclusion untouched, and its reason stands:
    // students have their own app, and being able to authenticate is not the
    // same as belonging here.
    expect(portalRoleFor(["STUDENT"])).toBeNull()
    expect(portalRoleFor([])).toBeNull()
  })

  it("sends somebody holding admin and bursary to the admin shell", () => {
    // B123: "a person holding both admin and bursary gets the admin shell,
    // with Billing first in the rail. There's no view switch, because finance
    // views are already in the admin shell."
    //
    // BOTH ORDERS, because the answer must not depend on how the session
    // happened to list the roles.
    expect(portalRoleFor(["ADMIN", "BURSARY"])).toBe("admin")
    expect(portalRoleFor(["BURSARY", "ADMIN"])).toBe("admin")
  })

  it("keeps the lecturer winning over everything, as it did before", () => {
    expect(portalRoleFor(["TUTOR", "BURSARY"])).toBe("lect")
    expect(portalRoleFor(["TUTOR", "ADMIN"])).toBe("lect")
  })

  it("lands the bursary on Billing and not on Overview", () => {
    // A finance officer opening the portal on Overview would be looking at
    // somebody else's work.
    expect(SHELL_HOME.bursary).toBe("billing")
    expect(SHELL_HOME.admin).toBe("overview")
  })
})

describe("the bursary's rail", () => {
  it("is B123's order and nothing else", () => {
    // Fee collection (`collect`, B115) is in B123's list and absent here
    // because this build has no such view. A rail entry in front of a missing
    // view is the defect fd507d4 fixed; it arrives with B115's own slice.
    expect(portalNavFor("bursary", ALL_ON).map((e) => e.view)).toEqual([
      "billing",
      "inst",
      "acc",
      "students",
      "support",
      "settings",
    ])
  })

  it("every entry it names is a real view of the admin rail", () => {
    // The guard that makes the derivation safe: the rail is built by looking
    // each key up in NAV_ADMIN, so a key with no match would yield undefined
    // and render a blank pill. This fails instead — including if somebody adds
    // "collect" before the view exists.
    for (const entry of portalNavFor("bursary", ALL_ON)) {
      expect(entry, "a bursary rail key matched no admin entry").toBeDefined()
      expect(entry.label, "a bursary rail entry has no label").toBeTruthy()
      expect(NAV_ADMIN.some((a) => a.view === entry.view)).toBe(true)
    }
  })

  it("hides what is not finance work, rather than refusing it", () => {
    // B123 — "these aren't finance work" — and B105's "hide, don't refuse".
    const shown = portalNavFor("bursary", ALL_ON).map((e) => e.view)

    for (const hidden of [
      "overview",
      "lect",
      "courses",
      "results",
      "media",
      "announce",
    ]) {
      expect(shown, `${hidden} is finance work?`).not.toContain(hidden)
    }
  })

  it("takes its labels and icons from the admin entries, not a copy", () => {
    // Derived rather than duplicated, as the canvas derives it, so a label
    // changed on an admin entry cannot drift from the same entry here.
    const billing = portalNavFor("bursary", ALL_ON).find(
      (e) => e.view === "billing"
    )
    const adminBilling = NAV_ADMIN.find((e) => e.view === "billing")

    expect(billing).toEqual(adminBilling)
  })

  it("drops the module-gated entries when their module is off", () => {
    // B123's "(if the module is on)", and the canvas's own two conditions.
    const none = portalNavFor("bursary", { accOn: false, instOn: false }).map(
      (e) => e.view
    )

    expect(none).toEqual(["billing", "students", "support", "settings"])
  })

  it("gates each module independently of the other", () => {
    // The discriminating pair: one condition standing in for both would pass
    // the all-on and all-off cases above and fail only here.
    const accOnly = portalNavFor("bursary", {
      accOn: true,
      instOn: false,
    }).map((e) => e.view)
    const instOnly = portalNavFor("bursary", {
      accOn: false,
      instOn: true,
    }).map((e) => e.view)

    expect(accOnly).toContain("acc")
    expect(accOnly).not.toContain("inst")
    expect(instOnly).toContain("inst")
    expect(instOnly).not.toContain("acc")
  })

  it("gates the same two entries for an administrator too", () => {
    // A school without the accommodation module should not offer it to
    // anybody, which is why the filter is applied to every shell and not
    // only the bursary's.
    const admin = portalNavFor("admin", { accOn: false, instOn: false }).map(
      (e) => e.view
    )

    expect(admin).not.toContain("acc")
    expect(admin).not.toContain("inst")
    expect(admin).toContain("overview")
  })

  it("leaves the lecturer's rail alone", () => {
    expect(portalNavFor("lect", ALL_ON).map((e) => e.view)).toEqual(
      NAV_LECTURER.map((e) => e.view)
    )
  })
})

describe("the rest of the shell", () => {
  it("names a bursary screen using the admin vocabulary", () => {
    // The bursary's views are a subset of the admin's, so there is one answer
    // to what a view is called. Before this, a bursary role fell to the
    // lecturer's nav and Billing had no name at all.
    expect(portalScreenLabel("bursary", "billing")).toBe(
      portalScreenLabel("admin", "billing")
    )
    expect(portalScreenLabel("bursary", "billing")).toBeTruthy()
  })

  it("switches between the two shells the pill is for", () => {
    // Nothing is asserted about otherShell("bursary"): a dual account is
    // lecturer + admin by SHELL_KEYS, so the bursary never reaches here, and
    // a pinned answer for an unreachable input would be a tautology dressed
    // as a guard. What keeps it unreachable is the next case.
    expect(otherShell("lect")).toBe("admin")
    expect(otherShell("admin")).toBe("lect")
  })

  it("keeps the switch pill working for a lecturer-administrator", () => {
    // THE TRAP THIS SLICE NEARLY WALKED INTO, and the mutation pass found it
    // untested. `dual` is SHELL_KEYS.every(...), so adding "bursary" to those
    // keys demands an account hold all three before the pill appears — and
    // the pill then vanishes for every lecturer-administrator in the estate.
    // Nothing throws. The switch simply stops existing.
    //
    // B123 is also explicit that it would be the wrong idea: somebody holding
    // admin and bursary "gets the admin shell... There's no view switch,
    // because finance views are already in the admin shell."
    expect(toPortalShells({ shells: ["lect", "admin"] }).dual).toBe(true)
  })

  it("is not dual on one shell, whichever one it is", () => {
    // The negative half, so a mutant answering true for everything fails too.
    expect(toPortalShells({ shells: ["admin"] }).dual).toBe(false)
    expect(toPortalShells({ shells: ["lect"] }).dual).toBe(false)
    expect(toPortalShells({ shells: [] }).dual).toBe(false)
  })
})
