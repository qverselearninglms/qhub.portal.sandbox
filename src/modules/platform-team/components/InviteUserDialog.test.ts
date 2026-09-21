import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  INVITE_SUBTITLE,
  SUPERUSER_NOTE,
  canSendInvitation,
  distinctPermissions,
  grantableRoles,
  inviteNote,
  inviteNoteColor,
  invitePayload,
  rolePermissionsLabel,
} from "@/modules/platform-team/components/InviteUserDialog"
import type { PlatformRole } from "@/modules/platform-team/types"

/**
 * The invitation dialog says what the draft says (MI:4322-4354, MI:6521-6541).
 *
 * The console had drifted from it in five places at once — a subtitle about
 * password links, NAME split into First and Last, an undrawn USERNAME field
 * beside them (because the API used to require one), a single column of roles
 * with prose descriptions instead of the two-column chip grid, and a note that
 * counted permissions without naming the roles. Each is a string or a rule, so
 * each is checked as one.
 */

function role(over: Partial<PlatformRole> & { id: number }): PlatformRole {
  return {
    name: `role_${over.id}`,
    description: null,
    isSystem: false,
    isSuperuser: false,
    permissions: [],
    permissionIds: [],
    memberCount: 0,
    ...over,
  }
}

describe("what the dialog says it is for", () => {
  it("is the draft's sentence, not the password-link one", () => {
    expect(INVITE_SUBTITLE).toBe(
      "Roles are provisioned with the invitation — they sign in able to work, not as a half-finished account."
    )
  })

  it("says where owner comes from, under the note", () => {
    expect(SUPERUSER_NOTE).toBe(
      "Superuser cannot be granted here — owner is transferred, never assigned."
    )
  })
})

describe("the roles this dialog may grant", () => {
  it("leaves owner out — it is transferred, never assigned", () => {
    const roles = [
      role({ id: 1, name: "owner", isSuperuser: true }),
      role({ id: 2, name: "support" }),
    ]

    expect(grantableRoles(roles).map((r) => r.name)).toEqual(["support"])
  })

  it("labels a chip with its own permission count", () => {
    expect(
      rolePermissionsLabel(role({ id: 3, permissionIds: [1, 2, 7] }))
    ).toBe("3 permissions")
    expect(rolePermissionsLabel(role({ id: 4 }))).toBe("0 permissions")
  })
})

describe("the count the note reports", () => {
  const roles = [
    role({ id: 1, name: "support", permissionIds: [1, 2, 3] }),
    role({ id: 2, name: "billing", permissionIds: [3, 4] }),
    role({ id: 3, name: "audit", permissionIds: [9] }),
  ]

  it("counts a permission two roles share only once", () => {
    // 1,2,3 + 3,4 is four distinct permissions, not five.
    expect(distinctPermissions(roles, [1, 2])).toBe(4)
  })

  it("is nothing when nothing is picked", () => {
    expect(distinctPermissions(roles, [])).toBe(0)
  })
})

describe("the note under the role grid", () => {
  it("warns, in the warn tone, while nothing is picked", () => {
    expect(inviteNote([], 0)).toBe(
      "Pick at least one role — an account with no roles can do nothing at all."
    )
    expect(inviteNoteColor([])).toBe("var(--warn)")
  })

  it("names the roles and the distinct total once something is", () => {
    expect(inviteNote(["support", "billing"], 4)).toBe(
      "Grants support, billing · 4 distinct permissions from day one."
    )
    expect(inviteNoteColor(["support"])).toBe("var(--txt4)")
  })
})

describe("whether Send invitation is live", () => {
  it("wants a name, something that looks like an address, and a role", () => {
    expect(canSendInvitation("B. Chukwu", "b.chukwu@qhub.io", [1])).toBe(true)
  })

  it("refuses a name too short to be one", () => {
    expect(canSendInvitation("Bo", "b.chukwu@qhub.io", [1])).toBe(false)
    expect(canSendInvitation("   ", "b.chukwu@qhub.io", [1])).toBe(false)
  })

  it("refuses an address with no @ in it", () => {
    expect(canSendInvitation("B. Chukwu", "b.chukwu", [1])).toBe(false)
  })

  it("refuses an account with no roles — the loudest row on People", () => {
    expect(canSendInvitation("B. Chukwu", "b.chukwu@qhub.io", [])).toBe(false)
  })
})

describe("what the dialog posts", () => {
  it("sends one name and no username — the API derives the handle", () => {
    const payload = invitePayload("  B. Chukwu ", " b.chukwu@qhub.io ", [2, 5])

    expect(payload).toEqual({
      name: "B. Chukwu",
      email: "b.chukwu@qhub.io",
      roleIds: [2, 5],
    })
    expect(Object.keys(payload)).not.toContain("username")
    expect(Object.keys(payload)).not.toContain("firstName")
    expect(Object.keys(payload)).not.toContain("lastName")
  })
})

describe("the dialog as drawn", () => {
  const code = readFileSync(
    path.resolve(
      process.cwd(),
      "src/modules/platform-team/components/InviteUserDialog.tsx"
    ),
    "utf8"
  )
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

  it("asks for one NAME and a WORK EMAIL, side by side", () => {
    expect(code).toMatch(/<Label>NAME<\/Label>/)
    expect(code).toMatch(/<Label>WORK EMAIL<\/Label>/)
    expect(code).toMatch(/placeholder="e\.g\. B\. Chukwu"/)
    expect(code).toMatch(/placeholder="b\.chukwu@qhub\.io"/)
  })

  it("has no USERNAME field, and no First/Last pair", () => {
    expect(code).not.toMatch(/USERNAME/)
    expect(code).not.toMatch(/First name/)
    expect(code).not.toMatch(/Last name/)
    expect(code).not.toMatch(/name@qverselearning\.org/)
  })

  it("draws the roles as a two-column grid", () => {
    expect(code).toMatch(/<Label>ROLES — GRANTED AT CREATION<\/Label>/)
    expect(
      code.match(/gridTemplateColumns: "1fr 1fr"/g)?.length ?? 0
    ).toBeGreaterThanOrEqual(2)
  })

  it("keeps the draft's two buttons", () => {
    expect(code).toMatch(/>\s*Cancel\s*</)
    expect(code).toMatch(/"Inviting…" : "Send invitation"/)
  })
})

describe("the Invite user control on the roles surface", () => {
  const code = readFileSync(
    path.resolve(
      process.cwd(),
      "src/modules/platform-team/components/RolesView.tsx"
    ),
    "utf8"
  )
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

  it("opens from the page header, once", () => {
    expect(code.match(/>\s*Invite user\s*<\/button>/g)?.length ?? 0).toBe(1)
    expect(code).toMatch(/\{inviting && <InviteUserDialog/)
  })

  it("refuses the press by the permission the write is gated on", () => {
    expect(code).toMatch(
      /attemptPeopleChange\(canManageTeam, raiseRefusal, \(\) =>\s*\n?\s*setInviting\(true\)/
    )
  })
})
