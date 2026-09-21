import { existsSync, readFileSync, readdirSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  canCreateRole,
  deleteRoleConfirm,
  newRoleDescription,
  roleDeletable,
  roleDeleteReason,
  roleHolderNames,
  roleIdentifier,
  roleIdentifierPreview,
  rolePermissionCount,
  rolesHeadline,
} from "@/modules/platform-team/components/RolesView"
import type { PlatformRole } from "@/modules/platform-team/types"

/**
 * The roles surface says what the draft says (MI:1084-1087, MI:4304-4321,
 * MI:6567-6593, MI:6611-6613).
 *
 * The console had drifted from it in six places at once — a headline about
 * where the counts came from instead of whose permissions these are, an accent
 * CUSTOM badge, "every permission, by bypass", "nobody yet", delete rules only
 * shown once the control was already hidden, and a delete that fired on the
 * first click. Each is a string or a rule, so each is checked as one.
 */

function role(over: Partial<PlatformRole> & { id: number }): PlatformRole {
  return {
    name: `role-${over.id}`,
    description: null,
    isSystem: false,
    isSuperuser: false,
    permissions: [],
    permissionIds: [],
    memberCount: 0,
    ...over,
  }
}

describe("the headline", () => {
  it("says whose permissions these are, then the counts", () => {
    expect(rolesHeadline(5, 25, 10)).toBe(
      "Who on the QHub team can do what · 5 roles · 25 permissions across 10 modules"
    )
  })
})

describe("the identifier a new role gets", () => {
  it("is the name lower-cased with runs of anything else as one underscore", () => {
    expect(roleIdentifier("Onboarding team")).toBe("onboarding_team")
    expect(roleIdentifier("Finance  —  EU")).toBe("finance_eu")
  })

  it("carries no leading or trailing underscore", () => {
    expect(roleIdentifier("  billing!  ")).toBe("billing")
  })

  it("shows an em dash until there is one to show", () => {
    expect(roleIdentifierPreview("")).toBe("—")
    expect(roleIdentifierPreview("!!")).toBe("—")
    expect(roleIdentifierPreview("Onboarding team")).toBe("onboarding_team")
  })
})

describe("whether the role can be created", () => {
  const fleet = [role({ id: 1, name: "support" })]

  it("wants more than two characters", () => {
    expect(canCreateRole("ab", fleet)).toBe(false)
    expect(canCreateRole("abc", fleet)).toBe(true)
  })

  it("refuses a role that already exists", () => {
    expect(canCreateRole("Support", fleet)).toBe(false)
  })

  it("refuses an identifier the API's own rule would reject", () => {
    // `^[a-z][a-z0-9_]*$` — a leading digit comes back 422, so the button
    // does not offer it.
    expect(canCreateRole("2nd line", fleet)).toBe(false)
    expect(canCreateRole("second line", fleet)).toBe(true)
  })
})

describe("the description a role is created with", () => {
  it("is what was typed", () => {
    expect(newRoleDescription("  Runs onboarding  ")).toBe("Runs onboarding")
  })

  it("falls back to the draft's own sentence when nothing was", () => {
    expect(newRoleDescription("   ")).toBe("Custom role.")
  })
})

describe("what the card says a role grants", () => {
  it("says a superuser holds all of them, not that it holds none", () => {
    expect(rolePermissionCount(role({ id: 1, isSuperuser: true }), 25)).toBe(
      "All permissions"
    )
  })

  it("counts the rest against the live set", () => {
    expect(
      rolePermissionCount(role({ id: 2, permissions: ["a", "b", "c"] }), 25)
    ).toBe("3 of 25 permissions")
  })
})

describe("who holds it", () => {
  it("names them", () => {
    expect(roleHolderNames(["a.eze", "n.obi"])).toBe("a.eze, n.obi")
  })

  it("says nobody does, rather than trailing off", () => {
    expect(roleHolderNames([])).toBe("Nobody holds this role")
  })
})

describe("the delete rule, stated under the control", () => {
  it("lets a custom role with no members go", () => {
    const custom = role({ id: 1, name: "onboarding" })

    expect(roleDeletable(custom, 0)).toBe(true)
    expect(roleDeleteReason(custom, 0)).toBe("No members — safe to delete")
  })

  it("never lets a built-in go, and says why", () => {
    const builtIn = role({ id: 2, name: "support", isSystem: true })

    expect(roleDeletable(builtIn, 0)).toBe(false)
    expect(roleDeleteReason(builtIn, 0)).toBe(
      "Built-in · code refers to it by name — cannot be renamed or deleted"
    )
  })

  it("holds a custom role with members, counted in agreement", () => {
    const custom = role({ id: 3, name: "onboarding" })

    expect(roleDeletable(custom, 1)).toBe(false)
    expect(roleDeleteReason(custom, 1)).toBe(
      "1 member holds this role — remove them first"
    )
    expect(roleDeleteReason(custom, 4)).toBe(
      "4 members hold this role — remove them first"
    )
  })
})

describe("the delete confirm", () => {
  const request = deleteRoleConfirm("onboarding")

  it("names the role in the question and the act in the label", () => {
    expect(request.title).toBe("Delete the onboarding role?")
    expect(request.label).toBe("Delete role")
    expect(request.danger).toBe(true)
  })

  it("says nobody loses access and the history survives", () => {
    expect(request.body).toBe(
      "No one holds it, so nobody loses access. The role and its permission set are removed; grants it made in the past remain in the audit history."
    )
  })
})

/**
 * The other half: that the view hands these functions its state and draws what
 * they return, and that the create and delete paths are wired to the API and
 * the shared confirm rather than to something local.
 */
describe("the view's wiring", () => {
  const code = readFileSync(
    path.resolve(
      process.cwd(),
      "src/modules/platform-team/components/RolesView.tsx"
    ),
    "utf8"
  )
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

  it("draws the headline the draft wrote", () => {
    expect(code).toMatch(
      /\{rolesHeadline\(roles\?\.length \?\? 0, permissionCount, moduleCount\)\}/
    )
    expect(code).not.toMatch(/counts computed from the live set/)
  })

  it("offers New role from the header, and refuses it by name", () => {
    expect(code).toMatch(/New role\s*\n\s*<\/button>/)
    expect(code).toMatch(/raiseRefusal\("roles\.manage"\)/)
  })

  it("creates the role through the API, then opens the matrix on it", () => {
    expect(code).toMatch(/create\.mutate\(/)
    expect(code).toMatch(/name: roleIdentifier\(name\)/)
    expect(code).toMatch(/description: newRoleDescription\(description\)/)
    expect(code).toMatch(/onCreated\(created\.data\.id\)/)
    expect(code).toMatch(/setOpenRoleId\(id\)\s*\n\s*setTab\("matrix"\)/)
  })

  it("draws Delete for every role but the superuser, greyed when it cannot go", () => {
    expect(code).toMatch(/\{!role\.isSuperuser && \(/)
    expect(code).toMatch(/tone=\{deletable \? "danger" : "muted"\}/)
    // Not hidden behind canManage: the refusal is what answers a read-only
    // account, and the reason line is drawn either way.
    expect(code).not.toMatch(/canManage && deletable/)
  })

  it("routes Delete through the shared confirm dialog", () => {
    expect(code).toMatch(/confirm\(deleteRoleConfirm\(role\.name\)\)/)
    expect(code).not.toMatch(/onClick=\{\(\) => remove\.mutate\(role\.id\)\}/)
  })

  it("gives the CUSTOM badge the draft's tone, not the accent", () => {
    expect(code).toMatch(/\{ c: "var\(--series2\)", bg: "var\(--warn-bg\)" \}/)
  })
})

/**
 * The console has one roles surface. The shadcn-era RolesPanel and the
 * PlatformTeamPanel that mounted it were replaced by RolesView and nothing has
 * imported either since; this guards against one coming back by accident.
 */
describe("the dead team panels", () => {
  function sources(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name)

      if (entry.isDirectory()) return sources(full)

      // Suites are not importers — this one names the paths it is guarding.
      return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)
        ? [full]
        : []
    })
  }

  const src = path.resolve(process.cwd(), "src")

  const deadFiles = [
    "src/modules/platform-team/components/PlatformTeamPanel.tsx",
    "src/modules/platform-team/components/RolesPanel.tsx",
  ]

  // The module path, never the bare file name: the admin console has its own
  // live RolesPanel at src/app/(dashboard)/admin/(routes)/configurations/
  // roles/components/RolesPanel.tsx, and that one is not what is being guarded.
  const deadModules = [
    "platform-team/components/PlatformTeamPanel",
    "platform-team/components/RolesPanel",
  ]

  it("are gone from the tree", () => {
    const present = deadFiles.filter((file) =>
      existsSync(path.resolve(process.cwd(), file))
    )

    expect(present).toEqual([])
  })

  it("are imported by nothing", () => {
    const importers = sources(src).filter((file) => {
      const source = readFileSync(file, "utf8")

      return deadModules.some((module) => source.includes(module))
    })

    expect(importers).toEqual([])
  })

  it("left the roles page on RolesView", () => {
    expect(
      readFileSync(
        path.resolve(
          process.cwd(),
          "src/app/(platform)/platform/team/page.tsx"
        ),
        "utf8"
      )
    ).toContain(
      'import { RolesView } from "@/modules/platform-team/components/RolesView"'
    )
  })
})
