import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  ADMIN_VIEW,
  NO_SHELLS,
  otherShell,
  roleSwitchLabel,
  roleSwitchNotice,
  ROLE_SWITCH_TITLE,
  SHELL_HOME,
  shellHome,
  signInLanding,
  TEACHING_VIEW,
  toPortalShells,
} from "@/modules/portal/data/shells"

const codePoints = (s: string) => [...s].map((c) => c.codePointAt(0))

/** What GET /auth/me sends on `portal` for a dual-role account. */
const dualPayload = {
  shells: ["lect", "admin"],
  defaultShell: "admin",
  dual: true,
  lecturerId: 41,
  home: { lect: "courses", admin: "overview" },
}

/**
 * Every sentence below was extracted from the bundle 39 handoff by script
 * (scratchpad/p4switch/extract.py) and is compared code point for code point:
 * both notify lines and the pill's title carry an em dash (U+2014), which does
 * not survive a retype, and "you're" is a straight U+0027.
 */
describe("the drawn copy", () => {
  it("lifts the pill's title (IP39:203)", () => {
    expect(codePoints(ROLE_SWITCH_TITLE)).toEqual(
      codePoints(
        "You hold both admin and teaching roles — one login, two views"
      )
    )
  })

  it("lifts both pill labels (IP39:2252)", () => {
    expect(codePoints(TEACHING_VIEW)).toEqual(codePoints("Teaching view"))
    expect(codePoints(ADMIN_VIEW)).toEqual(codePoints("Admin view"))
  })

  it("lifts the bell line for each direction (IP39:2254)", () => {
    expect(codePoints(roleSwitchNotice("admin"))).toEqual(
      codePoints(
        "Teaching view — you're seeing what you see as a lecturer; your admin rights are unchanged"
      )
    )
    expect(codePoints(roleSwitchNotice("lect"))).toEqual(
      codePoints("Admin view — back to the institution shell")
    )
  })
})

describe("the pill, from the shell you are in", () => {
  it("names the shell it switches TO, not the one you are in (IP39:2252)", () => {
    expect(roleSwitchLabel("admin")).toBe(TEACHING_VIEW)
    expect(roleSwitchLabel("lect")).toBe(ADMIN_VIEW)
  })

  it("switches to the other shell — there are only two", () => {
    expect(otherShell("admin")).toBe("lect")
    expect(otherShell("lect")).toBe("admin")
  })

  /**
   * The canvas evaluates isAdmin BEFORE the switch, so each sentence is about
   * where you have just arrived — read off the shell being left.
   */
  it("bells the arrival, not the departure", () => {
    expect(roleSwitchNotice("admin")).toContain("as a lecturer")
    expect(roleSwitchNotice("lect")).toContain("institution shell")
  })
})

describe("where a switch lands (bundle 60 D14c, README39:1207)", () => {
  it("opens the lecturer shell on My courses, not on overview", () => {
    expect(SHELL_HOME.lect).toBe("courses")
    expect(shellHome(toPortalShells(dualPayload), "lect")).toBe("courses")
  })

  it("leaves the admin shell on the view sign-in has always landed on", () => {
    expect(SHELL_HOME.admin).toBe("overview")
    expect(shellHome(toPortalShells(dualPayload), "admin")).toBe("overview")
  })

  it("takes the API's home when it names a view that shell can reach", () => {
    const moved = toPortalShells({
      ...dualPayload,
      home: { lect: "lessons", admin: "students" },
    })

    // The bursary's home is in the map although this payload says nothing
    // about it, and that is the point of the fallback: B123 admitted a third
    // shell, and an API that has not been taught to send its home yet must
    // still land a bursary officer on Billing rather than nowhere. Asserted
    // as the WHOLE map, so a shell quietly dropped from it fails here.
    expect(moved.home).toEqual({
      lect: "lessons",
      admin: "students",
      bursary: "billing",
    })
  })

  /**
   * A shell has no screen for a view its own nav does not carry: "billing" is
   * the admin's, and sending the lecturer shell there would land it on a blank
   * frame. The ruled home stands in.
   */
  it("refuses a home the shell's nav cannot reach", () => {
    const wrong = toPortalShells({
      ...dualPayload,
      home: { lect: "billing", admin: "nonsense" },
    })

    expect(wrong.home).toEqual(SHELL_HOME)
  })
})

/**
 * D14 (c), README39:883-887, wrapped lines collapsed by script: "A person with
 * both admin and tutor roles gets the ADMIN shell with a visible "Teaching
 * view" switch; never two logins." The API's `defaultShell` says "admin" for
 * the same account; the portal works the landing out itself either way.
 */
describe("where sign-in lands (D14 (c))", () => {
  it("opens the ADMIN shell for a dual-role account, on the admin home", () => {
    expect(signInLanding(toPortalShells(dualPayload), "lect")).toEqual({
      role: "admin",
      view: "overview",
    })
  })

  it("lands a dual account in admin whatever defaultShell says", () => {
    const shells = toPortalShells({ ...dualPayload, defaultShell: "lect" })

    expect(signInLanding(shells, "lect")?.role).toBe("admin")
  })

  it("keeps a single-shell account in its one shell, on overview (IP39:2001)", () => {
    const lectOnly = toPortalShells({ ...dualPayload, shells: ["lect"] })
    const adminOnly = toPortalShells({ ...dualPayload, shells: ["admin"] })

    expect(signInLanding(lectOnly, "lect")).toEqual({
      role: "lect",
      view: "overview",
    })
    expect(signInLanding(adminOnly, "admin")).toEqual({
      role: "admin",
      view: "overview",
    })
    // An /auth/me that could not be read is one shell, not a guess at two.
    expect(signInLanding(NO_SHELLS, "lect")).toEqual({
      role: "lect",
      view: "overview",
    })
  })

  it("lets nobody in whom the roles give no portal, whatever the shells say", () => {
    expect(signInLanding(toPortalShells(dualPayload), null)).toBeNull()
    expect(signInLanding(NO_SHELLS, null)).toBeNull()
  })
})

describe("reading /auth/me's portal key", () => {
  it("is dual only when BOTH shells are held", () => {
    expect(toPortalShells(dualPayload).dual).toBe(true)
    expect(toPortalShells({ ...dualPayload, shells: ["lect"] }).dual).toBe(
      false
    )
    expect(toPortalShells({ ...dualPayload, shells: ["admin"] }).dual).toBe(
      false
    )
    expect(toPortalShells({ ...dualPayload, shells: [] }).dual).toBe(false)
  })

  /**
   * The shells are the fact; `dual` is the API's own summary of them. A
   * response whose summary and list disagree must not draw a door: a pill on
   * an account with one shell switches into a shell it does not hold.
   */
  it("reads the shells, never the dual flag alone", () => {
    expect(
      toPortalShells({ ...dualPayload, shells: ["lect"], dual: true }).dual
    ).toBe(false)
  })

  it("holds one shell when the lookup could not answer", () => {
    expect(toPortalShells(null)).toEqual(NO_SHELLS)
    expect(toPortalShells(undefined)).toEqual(NO_SHELLS)
    expect(toPortalShells("dual")).toEqual(NO_SHELLS)
    expect(toPortalShells({})).toEqual(NO_SHELLS)
    expect(toPortalShells({ shells: "lect,admin" })).toEqual(NO_SHELLS)
  })
})

/**
 * The other half of the slice is JSX (vitest.config.ts is pure logic — no
 * React plugin installs against this dependency tree), so what the pill and
 * the chrome LOOK like is covered by the browser check in the report, not
 * here. What this can pin is that the shell and the page still reach for the
 * functions above, and that neither has gone back to a hard-coded school.
 * Scanned as source, comments stripped.
 */
const SRC = path.resolve(process.cwd(), "src")

function code(rel: string): string {
  return readFileSync(path.join(SRC, rel), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")
}

describe("the pill, as the shell draws it", () => {
  const shell = code("modules/portal/components/PortalShell.tsx")

  it("draws it only for an account that was handed a switch", () => {
    expect(shell).toMatch(/onSwitchRole !== undefined &&/)
  })

  it("labels and titles it from the lifted copy", () => {
    expect(shell).toMatch(/title=\{ROLE_SWITCH_TITLE\}/)
    expect(shell).toMatch(/\{roleSwitchLabel\(role\)\}/)
  })

  it("keeps the drawn pill chrome — IP39:203", () => {
    expect(shell).toMatch(/marginLeft: "auto",/)
    expect(shell).toMatch(/fontSize: 10,/)
    expect(shell).toMatch(/letterSpacing: "\.05em",/)
    expect(shell).toMatch(/background: "var\(--accent-soft\)",/)
    expect(shell).toMatch(/border: "1px solid var\(--accent-brd\)",/)
    expect(shell).toMatch(/borderRadius: 999,/)
    expect(shell).toMatch(/padding: "3px 10px",/)
    expect(shell).toMatch(/whiteSpace: "nowrap",/)
  })

  it("sits beside the role tag, in one row (IP39:200)", () => {
    expect(shell).toMatch(/padding: "18px 14px 8px",/)
    // The tag was a two-way ternary until B123 added the bursary shell, so
    // this matches the three tags rather than the shape of the expression —
    // which is what it was really asserting: that all of them are drawn here,
    // in this row, beside the pill.
    expect(shell).toMatch(/"INSTITUTION ADMIN"/)
    expect(shell).toMatch(/"BURSARY"/)
    expect(shell).toMatch(/"LECTURER"/)
  })
})

describe("the shell's own identity block", () => {
  const shell = code("modules/portal/components/PortalShell.tsx")

  it("reads the institution from the tenant record, never a literal", () => {
    expect(shell).toMatch(/identity\.chrome\.school/)
    expect(shell).toMatch(/identity\.chrome\.host/)
    expect(shell).toMatch(/identity\.chrome\.lettermark/)
    expect(shell).not.toMatch(/University of Lagos/)
    expect(shell).not.toMatch(/unilag/)
    expect(shell).not.toMatch(/schoolInitials/)
  })

  it("applies the same collapse rules the sign-in cards do", () => {
    expect(shell).toMatch(/drawsLettermark\(identity\.chrome\)/)
    expect(shell).toMatch(/drawsHost\(identity\.chrome\)/)
  })
})

describe("the payload, as the login reads it", () => {
  const auth = code("lib/auth/backendAuth.ts")

  it("carries /auth/me's portal key through the login, alongside student", () => {
    expect(auth).toMatch(/portal\?: BackendPortalShells \| null/)
    expect(auth).toMatch(
      /const \{ permissions, student, portal \} = await fetchMe/
    )
    expect(auth).toMatch(/portal: me\.portal \?\? null/)
  })

  it("keeps a failed lookup distinguishable from a single-shell account", () => {
    expect(auth).toMatch(
      /return \{ permissions: \[\], student: null, portal: null \}/
    )
  })
})

describe("the switch, as the page wires it", () => {
  const page = code("app/(portal)/portal/page.tsx")

  it("takes the shells from /auth/me, not from a second read of the roles", () => {
    expect(page).toMatch(/const shellsHeld = toPortalShells\(user\.portal\)/)
    expect(page).toMatch(/setShells\(shellsHeld\)/)
    expect(page).toMatch(/shells\.dual$|shells\.dual\s/m)
  })

  it("signs in to the shell and view signInLanding names (D14 (c))", () => {
    expect(page).toMatch(/const landing = signInLanding\(\s*shellsHeld,/)
    expect(page).toMatch(/if \(landing === null\) \{/)
    expect(page).toMatch(/setView\(landing\.view\)/)
    expect(page).toMatch(/setRole\(landing\.role\)/)
    expect(page).not.toMatch(/setRole\(portalRole\)/)
  })

  it("hands the shell a switch only for a dual-role account", () => {
    expect(page).toMatch(/shells\.dual\s*\?/)
    expect(page).toMatch(/: undefined/)
  })

  it("lands on the view's home and bells the drawn line", () => {
    expect(page).toMatch(/setView\(shellHome\(shells, next\)\)/)
    expect(page).toMatch(/roleSwitchNotice\(role\)/)
    expect(page).toMatch(/setRole\(next\)/)
  })

  it("passes the tenant chrome instead of the canvas's seed strings", () => {
    expect(page).toMatch(/identity=\{\{\s*chrome,/)
    expect(page).not.toMatch(/University of Lagos/)
    expect(page).not.toMatch(/unilag\.qhub\.io/)
  })

  it("forgets the shells on sign-out", () => {
    expect(page).toMatch(/setShells\(NO_SHELLS\)/)
  })
})
