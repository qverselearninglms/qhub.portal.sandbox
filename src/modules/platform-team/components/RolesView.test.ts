import { existsSync, readFileSync, readdirSync } from "node:fs"
import path from "node:path"

import { describe, expect, it, vi } from "vitest"

import {
  attemptPeopleChange,
  canCreateRole,
  deleteRoleConfirm,
  newRoleDescription,
  permissionChanges,
  peoplePermission,
  roleDeletable,
  roleDeleteReason,
  roleHolderNames,
  roleIdentifier,
  roleIdentifierPreview,
  rolePermissionCount,
  rolesHeadline,
  viewAsOptions,
  viewingAsReadOnly,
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

  it("draws the headline the draft wrote, for the tier being read", () => {
    // Ruling 28 (README:1519-1521) puts a second tier on this screen, so the
    // one headline became a choice between two. The platform sentence is
    // unchanged and still told with the counts computed from the live
    // permission set; RolesView.tier.test.ts pins both sentences word for
    // word and pins that the institution one waits for its own counts.
    expect(code).toMatch(/const headline = tierHeadline\(tier, counts\)/)
    expect(code).toMatch(/\{headline\}/)
    expect(code).toMatch(
      /roles: roles\?\.length \?\? 0,\s*\n\s*permissions: permissionCount,\s*\n\s*modules: moduleCount,/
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

/**
 * "View as read_only" — ruling 29 (README:1522-1523) ships it as a product
 * feature, reversing D-11, which had read the segment as canvas chrome and
 * left it unbuilt.
 *
 * It is a simulation and never a grant, which is the only thing about it that
 * can go wrong in a way that matters: the flag may only ever take a write
 * away. The spec (README:267-269) is everything visible, nothing editable,
 * and any attempt answered by the persistent banner naming the exact
 * permission — never a toast.
 */
describe("the read-only simulation", () => {
  const code = readFileSync(
    path.resolve(
      process.cwd(),
      "src/modules/platform-team/components/RolesView.tsx"
    ),
    "utf8"
  )
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

  it("offers the two options the draft drew, word for word", () => {
    expect(viewAsOptions).toEqual([
      ["you", "You · owner"],
      ["ro", "View as read_only"],
    ])
  })

  it("is on only for the read_only option", () => {
    expect(viewingAsReadOnly("ro")).toBe(true)
    expect(viewingAsReadOnly("you")).toBe(false)
  })

  it("draws the segment from those options, at the drawn size", () => {
    expect(code).toMatch(/\{viewAsOptions\.map\(\(\[value, label\]\) => \{/)
    expect(code).toMatch(/const active = viewAs === value/)
    expect(code).toMatch(/setViewAs\(value\)/)
    // MI:1188-1192 — its own smaller segment, not the tab segment's 13/8x16.
    expect(code).toMatch(/fontSize: 12,\s*\n\s*fontWeight: active \? 600 : 400/)
    expect(code).toMatch(/padding: "6px 12px",\s*\n\s*borderRadius: 8,/)
  })

  it("takes both write permissions away, and can hand neither back", () => {
    expect(code).toMatch(/const readOnly = viewingAsReadOnly\(viewAs\)/)
    expect(code).toMatch(
      /const canManage = can\("roles\.manage"\) && !readOnly/
    )
    expect(code).toMatch(
      /const canManageTeam = can\(peoplePermission\) && !readOnly/
    )
    // A grant would have to read `|| readOnly` — or bypass `can` entirely.
    expect(code).not.toMatch(/can\([^)]*\)\s*\|\|\s*readOnly/)
    expect(code).not.toMatch(/readOnly\s*\|\|\s*can\(/)
  })

  it("sends nothing when it is switched, and carries nothing to the API", () => {
    // The lens is local state, not a request: no fetch, no mutation, no hook
    // argument anywhere near it.
    expect(code).not.toMatch(
      /(?:mutate|Service|fetch|api)\([^)]*\b(?:readOnly|viewAs)\b/
    )
    expect(code).not.toMatch(/payload: \{[^}]*(?:readOnly|viewAs)/)
    expect(code).toMatch(
      /const \[viewAs, setViewAs\] = useState<ViewAs>\("you"\)/
    )
  })

  it("closes both write dialogs on the way into the simulation", () => {
    expect(code).toMatch(
      /if \(viewingAsReadOnly\(value\)\) \{\s*\n\s*setCreating\(false\)\s*\n\s*setInviting\(false\)\s*\n\s*\}/
    )
  })

  it("routes every roles write through the flag, refused by name", () => {
    // Header New role, the role card's Delete, a matrix box, and the matrix
    // Save — four controls at least, one guard each, and every one of those
    // guards refusing by name rather than going quiet. Stated as an invariant
    // rather than a fixed four so that a later control added to this view is
    // held to it too.
    // Counted as PAIRS rather than as two independent totals: a later slice
    // that raises roles.manage from somewhere other than a guard must not
    // redden this, and a new guard that refuses by some other name must not
    // slip through on the totals still matching.
    const guards = code.match(/if \(!canManage\) \{/g) ?? []
    const paired =
      code.match(
        /if \(!canManage\) \{\s*\n\s*raiseRefusal\("roles\.manage"\)/g
      ) ?? []

    expect(guards.length).toBeGreaterThanOrEqual(4)
    expect(paired).toHaveLength(guards.length)
    expect(code).toMatch(
      /if \(!canManage\) \{\s*\n\s*raiseRefusal\("roles\.manage"\)\s*\n\s*\n\s*return\s*\n\s*\}\s*\n\s*\n\s*save\.mutate\(/
    )
  })

  it("leaves no draft standing across the switch", () => {
    expect(code).toMatch(/const draft = canManage \? pending : null/)
    expect(code).toMatch(/const changes = permissionChanges\(saved, draft\)/)
    // Which is what makes the save bar unreachable: nothing is pending, so
    // `dirty` is false and the bar that holds Save is never drawn.
    expect(permissionChanges([1, 2, 3], null)).toEqual([])
  })

  it("throws the unsaved ticks away in both directions, as the draft does", () => {
    // MI:6792 sets `rpDraft: {}` on EVERY press of either option, so the
    // operator does not come back out of the simulation to the ticks they
    // left behind — nor to the save bar that stands on them.
    expect(code).toMatch(
      /if \(lastCanManage !== canManage\) \{\s*\n\s*setLastCanManage\(canManage\)\s*\n\s*setDraft\(null\)\s*\n\s*\}/
    )
    expect(code).toMatch(
      /const \[lastCanManage, setLastCanManage\] = useState\(canManage\)/
    )
  })

  // The two below exercise attemptPeopleChange with the gate the view hands
  // it, either side of the switch. They do NOT observe the view composing
  // that gate — nothing in this repo renders a component, so the deletion of
  // `&& !readOnly` from the two declarations is killed by the source
  // assertions in "takes both write permissions away, and can hand neither
  // back" above, and by those alone. See openIssues.
  it("refuses a gated-out people write by name, firing no mutation", () => {
    const change = vi.fn()
    const refuse = vi.fn()

    // The gate as the view composes it: the permission is held, the
    // simulation is on, so what reaches the helper is already false.
    attemptPeopleChange(true && !viewingAsReadOnly("ro"), refuse, change)

    expect(change).not.toHaveBeenCalled()
    expect(refuse).toHaveBeenCalledWith(peoplePermission)
  })

  it("lets the same people write through once the gate stops subtracting", () => {
    const change = vi.fn()
    const refuse = vi.fn()

    attemptPeopleChange(true && !viewingAsReadOnly("you"), refuse, change)

    expect(change).toHaveBeenCalledTimes(1)
    expect(refuse).not.toHaveBeenCalled()
  })

  it("answers with the persistent banner, never a toast", () => {
    expect(code).toMatch(/const refused = useRefusal\(\)/)
    expect(code).toMatch(
      /<MissingPermissionBanner\s*\n\s*permission=\{refused\}/
    )
    expect(code).toMatch(/onDismiss=\{clearRefusal\}/)
    // The refusal lives in the module store behind useRefusal, so an
    // unrelated re-render cannot take it off the screen; only the dismiss
    // does, and the switch itself (MI:6792).
    expect(code).not.toMatch(/toast/i)
    expect(code).toMatch(/setViewAs\(value\)\s*\n\s*clearRefusal\(\)/)
  })

  it("says the read-only sentence the draft drew, while it is on", () => {
    expect(code).toMatch(/\{!canManage && \(/)
    expect(code).toContain("Read-only — this account holds")
    expect(code).toContain("only. Everything is visible; nothing is editable.")
  })
})
