import { readFileSync } from "node:fs"

import { describe, expect, it } from "vitest"

import {
  otherShell,
  SHELL_HOME,
  signInLanding,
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

/**
 * THE MODULE GATE IS NOT TESTED HERE, and that is deliberate.
 *
 * B123 marks Instalments and Accommodation "(if the module is on)", and the
 * shell already runs every rail through `visibleNav(nav, portalViewFlag,
 * flags, PORTAL_SURFACE_BUILT)` — which answers that from the institution's
 * flags AND from whether this build has the screen, and has its own suite in
 * moduleGate.test.ts. An earlier draft of portalNavFor filtered the two
 * entries itself; that was a second answer to one question, and the weaker of
 * the two, since it knew nothing about a surface flagged on but unbuilt.
 */
describe("the bursary's rail", () => {
  it("is B123's order and nothing else", () => {
    // Fee collection (`collect`, B115) is in B123's list and absent here
    // because this build has no such view. A rail entry in front of a missing
    // view is the defect fd507d4 fixed; it arrives with B115's own slice.
    expect(portalNavFor("bursary").map((e) => e.view)).toEqual([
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
    for (const entry of portalNavFor("bursary")) {
      expect(entry, "a bursary rail key matched no admin entry").toBeDefined()
      expect(entry.label, "a bursary rail entry has no label").toBeTruthy()
      expect(NAV_ADMIN.some((a) => a.view === entry.view)).toBe(true)
    }
  })

  it("hides what is not finance work, rather than refusing it", () => {
    // B123 — "these aren't finance work" — and B105's "hide, don't refuse".
    const shown = portalNavFor("bursary").map((e) => e.view)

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
    const billing = portalNavFor("bursary").find((e) => e.view === "billing")
    const adminBilling = NAV_ADMIN.find((e) => e.view === "billing")

    expect(billing).toEqual(adminBilling)
  })

  it("leaves the lecturer's rail alone", () => {
    expect(portalNavFor("lect").map((e) => e.view)).toEqual(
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

/**
 * The narrowed Students view — B123.
 *
 * Asserted against the page's SOURCE, which is how this repo already pins
 * drawn copy that lives inline in a 3,000-line component (see
 * shells.test.ts). The strings are what matter: a bursary officer fell
 * through to the lecturer's wording and was told these were "My students",
 * enrolled in courses they do not teach.
 */
describe("what the bursary sees of the roll", () => {
  const page = readFileSync("src/app/(portal)/portal/page.tsx", "utf8")

  it("heads it as a fees lookup, in B123's words", () => {
    // MATCHED AS A CONSTRUCT, NOT A WORD. Both strings also appear in the
    // page's own docblock, where B123's copy is quoted — so `toContain` on
    // the bare text passed with the heading deleted from the code, and a
    // mutation pass caught it. A docblock is part of the haystack.
    //
    // The `?` is what separates them: only the ternary's branch has the
    // string immediately after one.
    expect(page).toMatch(/\?\s*"Students · fees lookup"/)
    expect(page).toMatch(
      /\?\s*"Look a student up to see their invoices — read-only; the registry keeps the roll"/
    )
  })

  it("keeps the other two headings, so the lookup is a third and not a replacement", () => {
    expect(page).toMatch(/\?\s*"Student roll"/)
    expect(page).toMatch(/"My students"/)
  })

  it("decides the heading from the bursary flag, not from the admin one", () => {
    // `admin` is false for a bursary, so without its own flag the view falls
    // to the lecturer's branch. This is the flag that stops it.
    expect(page).toContain('const bursary = role === "bursary"')
  })

  it("offers the bursary no import", () => {
    // B123's "no add, import or edit of student records". StudentRoll has no
    // add or edit controls at all, so withholding onImport is the whole rule —
    // and it is withheld because the condition requires `admin`.
    expect(page).toContain(
      "admin && mayImportRoll ? () => setImporting(true) : undefined"
    )
  })
})

/**
 * WHERE A BURSARY ACTUALLY LANDS — the half B123 ruled and the code missed.
 *
 * SHELL_HOME.bursary was set to "billing" and asserted above, but nothing read
 * it on the sign-in path: `signInLanding` sent every non-dual account to
 * "overview", and the bursary is the one shell whose rail has no such entry.
 * So the ruling was recorded, pinned, and then not obeyed — the account landed
 * on a view it could not draw.
 *
 * The lecturer and admin cases were already covered (shells.test.ts, "keeps a
 * single-shell account in its one shell, on overview"), and both of those rails
 * DO carry overview, which is why the gap was invisible: the missing case was
 * the only one where the shared answer was wrong.
 *
 * NOTE THE ASYMMETRY the payload below encodes. The API has no bursary shell:
 * PortalShells::for() folds `bursary` into ADMIN_ROLES (B123, so the account
 * reaches the portal at all), so /auth/me reports shells ["admin"]. The
 * portal's own portalRoleFor is what names the bursary shell. Both are right;
 * this is the combination a real bursary officer arrives with.
 */
describe("where sign-in lands a bursary", () => {
  /** What /auth/me really sends for a bursary-only account. */
  const bursaryPayload = { shells: ["admin"], defaultShell: "admin" }

  it("opens on Billing, not on the Overview it cannot draw", () => {
    expect(signInLanding(toPortalShells(bursaryPayload), "bursary")).toEqual({
      role: "bursary",
      view: "billing",
    })
  })

  it("would have landed on a view absent from its own rail", () => {
    // Why the case above matters rather than being a preference: this is the
    // blank frame, not a cosmetic difference of opinion about a home.
    expect(portalNavFor("bursary").map((e) => e.view)).not.toContain("overview")
  })

  it("leaves the lecturer and the admin on overview, as IP39:2001 has it", () => {
    // The fix is the bursary branch alone. Both of these rails carry overview,
    // and a mutant that routed every shell through its home would move the
    // lecturer to "courses" and fail here.
    expect(signInLanding(toPortalShells({ shells: ["lect"] }), "lect")).toEqual(
      {
        role: "lect",
        view: "overview",
      }
    )
    expect(
      signInLanding(toPortalShells({ shells: ["admin"] }), "admin")
    ).toEqual({ role: "admin", view: "overview" })
  })

  it("still refuses an account the roles give no portal", () => {
    expect(signInLanding(toPortalShells(bursaryPayload), null)).toBeNull()
  })
})

/**
 * A SERVED HOME IS CHECKED AGAINST THE SHELL'S OWN RAIL.
 *
 * `isHome` used to read `shell === "admin" ? NAV_ADMIN : NAV_LECTURER`, so a
 * bursary home off the wire was measured against the LECTURER's rail — the
 * same fall-through that once gave a bursary officer "My students". The
 * mismatch cut both ways, and the second way is the dangerous one.
 */
describe("the bursary's home off the wire", () => {
  it("refuses a lecturer view the bursary has no entry for", () => {
    // "msgs" IS in NAV_LECTURER and is NOT in the bursary's rail, so the old
    // ternary ACCEPTED it and would have sent a bursary to a screen it cannot
    // reach. This is the assertion that fails on the old form.
    const served = toPortalShells({
      shells: ["admin"],
      home: { bursary: "msgs" },
    })

    expect(served.home.bursary).toBe("billing")
  })

  it("honours a home that IS one of its own entries", () => {
    // The other half, so a mutant that simply ignored the wire also fails.
    const served = toPortalShells({
      shells: ["admin"],
      home: { bursary: "inst" },
    })

    expect(served.home.bursary).toBe("inst")
    expect(portalNavFor("bursary").map((e) => e.view)).toContain("inst")
  })

  it("keeps checking the other two rails against themselves", () => {
    const served = toPortalShells({
      shells: ["lect", "admin"],
      home: { lect: "courses", admin: "billing" },
    })

    expect(served.home.lect).toBe("courses")
    expect(served.home.admin).toBe("billing")
  })
})
