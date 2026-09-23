import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it, vi } from "vitest"

import { PENDING_LABELS, sendButtonLabel } from "@/lib/auth/recovery"
import { missingPermission } from "@/modules/platform-shared/MissingPermissionBanner"
import {
  attemptPeopleChange,
  invitationControlLabel,
  isLastOwner,
  lastOwnerNote,
  ownerChipLocked,
  ownerRoleIds,
  peoplePermission,
} from "@/modules/platform-team/components/RolesView"
import type { PlatformRole, PlatformUser } from "@/modules/platform-team/types"

/**
 * The People table as the draft draws it (MI:1276-1320, MI:6682-6706).
 *
 * Three rules had drifted and each one cost somebody access. The last owner
 * could be demoted with no warning until the API refused; every account's last
 * role was undroppable instead, which is a rule the draft does not have and
 * which contradicts the no-role row the table exists to shout about; and every
 * control was gated on `roles.manage` while the server checks `team.manage`,
 * so one account saw controls that always 403'd and another saw none it was
 * entitled to press.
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

function user(over: Partial<PlatformUser> & { id: number }): PlatformUser {
  return {
    email: `person-${over.id}@qhub.io`,
    username: `person-${over.id}`,
    firstName: null,
    lastName: null,
    isActive: true,
    lastLoginAt: null,
    roles: [],
    ...over,
  }
}

const owner = role({ id: 1, name: "owner", isSystem: true, isSuperuser: true })
const support = role({ id: 2, name: "support" })
const ownerRef = { id: owner.id, name: owner.name }
const supportRef = { id: support.id, name: support.name }

describe("the permission a people control needs", () => {
  it("is the one the API gates POST /team and PATCH /team on", () => {
    expect(peoplePermission).toBe("team.manage")
  })

  it("is the id the banner prints, word for word", () => {
    const banner = readFileSync(
      path.resolve(
        process.cwd(),
        "src/modules/platform-shared/MissingPermissionBanner.tsx"
      ),
      "utf8"
    )

    // "Missing permission: " + the id it was raised with — so a refused press
    // on this table reads "Missing permission: team.manage".
    expect(banner).toMatch(/Missing permission:\{" "\}/)
    expect(banner).toMatch(/\{permission\}/)
  })
})

describe("pressing a people control without team.manage", () => {
  it("raises the refusal naming team.manage", () => {
    const refuse = vi.fn()
    const change = vi.fn()

    attemptPeopleChange(false, refuse, change)

    expect(refuse).toHaveBeenCalledWith("team.manage")
  })

  it("sends no request — the refusal is not learned from a 403", () => {
    const change = vi.fn()

    attemptPeopleChange(false, vi.fn(), change)

    expect(change).not.toHaveBeenCalled()
  })

  it("does the change, and raises nothing, when the permission is held", () => {
    const refuse = vi.fn()
    const change = vi.fn()

    attemptPeopleChange(true, refuse, change)

    expect(change).toHaveBeenCalledOnce()
    expect(refuse).not.toHaveBeenCalled()
  })
})

describe("who counts as an owner", () => {
  it("is whoever holds a superuser role, whatever it is called", () => {
    expect(ownerRoleIds([owner, support])).toEqual([1])
    expect(ownerRoleIds([support])).toEqual([])
  })
})

describe("the last owner", () => {
  it("is reached while one active account holds the owner role", () => {
    const users = [
      user({ id: 1, roles: [ownerRef] }),
      user({ id: 2, roles: [supportRef] }),
    ]

    expect(isLastOwner(users, [owner, support])).toBe(true)
  })

  it("is not reached once a second account holds it too", () => {
    const users = [
      user({ id: 1, roles: [ownerRef] }),
      user({ id: 2, roles: [ownerRef, supportRef] }),
    ]

    expect(isLastOwner(users, [owner, support])).toBe(false)
  })

  it("does not count a deactivated owner as the second one", () => {
    const users = [
      user({ id: 1, roles: [ownerRef] }),
      user({ id: 2, isActive: false, roles: [ownerRef] }),
    ]

    // The API's lockout guard counts active holders too — an owner who cannot
    // sign in is no safety net.
    expect(isLastOwner(users, [owner, support])).toBe(true)
  })
})

describe("the last owner's row", () => {
  const owners = ownerRoleIds([owner, support])

  it("locks the owner chip instead of offering the ✕", () => {
    expect(ownerChipLocked(owner.id, owners, true)).toBe(true)
  })

  it("leaves their other chips removable", () => {
    expect(ownerChipLocked(support.id, owners, true)).toBe(false)
  })

  it("says why, in the NOTES column, before anybody tries", () => {
    expect(
      lastOwnerNote(user({ id: 1, roles: [ownerRef] }), owners, true)
    ).toBe("Last owner — cannot be demoted or deactivated")
  })

  it("carries no note on an account that holds no owner role", () => {
    expect(
      lastOwnerNote(user({ id: 2, roles: [supportRef] }), owners, true)
    ).toBe("")
  })

  it("unlocks and drops the note as soon as there is a second owner", () => {
    expect(ownerChipLocked(owner.id, owners, false)).toBe(false)
    expect(
      lastOwnerNote(user({ id: 1, roles: [ownerRef] }), owners, false)
    ).toBe("")
  })
})

describe("the table's wiring", () => {
  const code = readFileSync(
    path.resolve(
      process.cwd(),
      "src/modules/platform-team/components/RolesView.tsx"
    ),
    "utf8"
  )
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

  const people = code.slice(code.indexOf("function People({"))

  it("is the drawn four-column grid, headed as drawn", () => {
    expect(code).toMatch(
      /"minmax\(0, 1\.4fr\) minmax\(0, 1\.8fr\) minmax\(0, 1\.2fr\) 150px"/
    )
    expect(people).toMatch(
      /<div>PERSON<\/div>\s*\n\s*<div>ROLES<\/div>\s*\n\s*<div>NOTES<\/div>\s*\n\s*<div>LAST ACTIVE<\/div>/
    )
  })

  it("puts initials, the name and the email in the PERSON cell", () => {
    expect(people).toMatch(/\{memberInitials\(name\)\}/)
    expect(people).toMatch(/\{name\}/)
    expect(people).toMatch(/\{u\.email\}/)
  })

  it("ends the row with when they were last here", () => {
    // Through lastActiveCell since bundle 61: the same cell now holds an
    // outstanding invitation instead, and only one of the two at a time
    // (MI:1315-1324). The last-seen half is pinned in RolesView.invites.test.
    expect(people).toMatch(/const cell = lastActiveCell\(u\)/)
    expect(people).toMatch(/cell\.kind === "lastSeen" \? \(/)
  })

  it("draws the NO ROLES chip with the draft's border", () => {
    expect(people).toMatch(
      /border: "1px solid var\(--neg\)",[\s\S]{0,200}NO ROLES — CAN DO NOTHING/
    )
  })

  it("locks a chip only when it is the last owner's owner chip", () => {
    // The whole condition, not part of one: the draft's chips come off, down
    // to none, and a no-role account is the row this table exists to shout
    // about rather than a state to prevent.
    expect(people).toMatch(
      /\{ownerChipLocked\(r\.id, owners, lastOwner\) \? \(/
    )
    expect(people).not.toMatch(/u\.roles\.length [<>]=? ?\d/)
  })

  it("draws every control for a read-only account", () => {
    expect(people).not.toMatch(/canManageTeam &&/)
    // Nothing is disabled for want of a permission. The only `disabled` on
    // this table is the invitation row's own in-flight state (D-28), which is
    // about a request being out and not about who is pressing.
    expect(people).not.toMatch(/disabled=\{!?canManageTeam/)
    expect(people.match(/disabled=/g)).toHaveLength(2)
  })

  it("routes every write through the gate, so a refused press sends nothing", () => {
    // Five: assign a role, take a chip off, switch an account on or off, and
    // the invitation row's Resend and Revoke (MI:1322-1323), which the API
    // gates on the same team.manage. The new invitation is the write this
    // table used to own and is now pressed from the page header above the
    // tabs (MI:1080-1083) — gated there through the same helper.
    expect(
      people.match(/attemptPeopleChange\(\s*canManageTeam,/g)
    ).toHaveLength(5)
    expect(people).not.toMatch(/onClick=\{\(\) =>\s*update\.mutate\(/)
  })

  it("gates the people table on team.manage, not on roles.manage", () => {
    expect(code).toMatch(/const canManageTeam = can\(peoplePermission\)/)
    expect(code).toMatch(/canManageTeam=\{canManageTeam\}/)
    // The roles and the matrix keep their own permission.
    expect(code).toMatch(/const canManage = can\("roles\.manage"\)/)
  })

  it("closes the card with the draft's footer", () => {
    // Matched word by word across the line the formatter wrapped it on.
    expect(
      people
        .slice(people.indexOf("An account with no roles"))
        .replace(/\s+/g, " ")
    ).toMatch(
      /^An account with no roles cannot do anything at all — it is almost always a half-finished invitation\. Assign a role or revoke the invite\./
    )
  })

  it("drops the improvised header sentence the footer replaces", () => {
    expect(code).not.toMatch(/Roles are granted at creation/)
  })
})

/**
 * A refusal raised from inside a modal (FIX-12).
 *
 * Every mutation on this console answers a refusal the same way: the hook
 * raises the banner naming the permission, and says nothing else — no toast,
 * because the next step (go and tick that box on a role) outlives one. That
 * works everywhere the press came from page flow, and fails on the two
 * surfaces that mutate from inside a dialog: the banner renders on the page
 * underneath, the dialog is fixed over the whole viewport at zIndex 300, and
 * the operator is left pressing a button that appears to do nothing with the
 * explanation hidden behind the sheet.
 *
 * There is no global fallback to lean on. PlatformShell's 403 handler passes
 * MISSING_PERMISSION straight through to the screen that made the request
 * (pinned in PlatformShell.test.ts) precisely so the refusal lands next to
 * the control, which is right — the dialog just has to get out of the way.
 */

/** What the API sends when the account does not hold the permission. */
function refusal(permission: string) {
  return {
    status: 403,
    message: `This action requires the ${permission} permission.`,
    data: {
      error: {
        code: "MISSING_PERMISSION",
        permission,
        permissions: [permission],
      },
    },
  }
}

/** A failure that is not a refusal, and that the operator can act on here. */
const serverError = { status: 500, message: "Server error (500)" }

function sourceOf(file: string): string {
  return readFileSync(
    path.resolve(process.cwd(), `src/modules/platform-team/components/${file}`),
    "utf8"
  )
}

/**
 * The `onError` a dialog actually passes to its mutation, lifted out of the
 * file and run.
 *
 * This suite has no renderer (vitest.config.ts — node, no DOM, no React
 * plugin), so the press itself cannot be simulated. Taking the handler from
 * the source and calling it is the closest thing, and it is why these cases
 * do not simply restate the handler: a copy written in this file would go on
 * passing after the component lost its `onError`, which is the one regression
 * they exist to catch. The handler closes over exactly two names, so those
 * are the two it is given.
 */
function onErrorOf(file: string, mutateCall: string) {
  // Read on each call rather than once at module load, so a call site that
  // has lost its onError fails its own two cases instead of the whole file.
  return (error: unknown, onClose: () => void): void => {
    const source = sourceOf(file)
    const at = source.indexOf(mutateCall)

    if (at === -1) throw new Error(`${file} no longer calls ${mutateCall}`)

    const handler = source
      .slice(at)
      .match(/onError: (\(error\) => \{[^}]*\})/)?.[1]

    if (handler === undefined) {
      throw new Error(
        `the mutation at ${mutateCall} in ${file} passes no onError`
      )
    }

    const build = new Function(
      "missingPermission",
      "onClose",
      `return ${handler}`
    )

    build(missingPermission, onClose)(error)
  }
}

describe("a refusal from inside the invitation dialog", () => {
  const onError = onErrorOf("InviteUserDialog.tsx", "invite.mutate(")

  it("closes it, so the banner it raised is on screen to be read", () => {
    const onClose = vi.fn()

    onError(refusal("team.manage"), onClose)

    expect(onClose).toHaveBeenCalledOnce()
  })

  it("leaves it open for anything else — the details are still correctable", () => {
    const onClose = vi.fn()

    onError(serverError, onClose)

    expect(onClose).not.toHaveBeenCalled()
  })

  it("keeps the close on a sent invitation", () => {
    expect(sourceOf("InviteUserDialog.tsx")).toMatch(
      /onSuccess: \(\) => onClose\(\),/
    )
  })

  it("reads the refusal with the shared helper, not a private copy", () => {
    expect(sourceOf("InviteUserDialog.tsx")).toMatch(
      /import \{[\s\S]{0,40}missingPermission[\s\S]{0,40}\} from "@\/modules\/platform-shared\/MissingPermissionBanner"/
    )
  })
})

describe("a refusal from inside the New role dialog", () => {
  const onError = onErrorOf("RolesView.tsx", "create.mutate(")

  it("closes it, so the banner it raised is on screen to be read", () => {
    const onClose = vi.fn()

    onError(refusal("roles.manage"), onClose)

    expect(onClose).toHaveBeenCalledOnce()
  })

  it("leaves it open for anything else — the name is still there to fix", () => {
    const onClose = vi.fn()

    onError(serverError, onClose)

    expect(onClose).not.toHaveBeenCalled()
  })

  it("keeps the close, and the jump to the matrix, on a created role", () => {
    expect(sourceOf("RolesView.tsx")).toMatch(
      /onSuccess: \(created\) => \{\s*onCreated\(created\.data\.id\)\s*onClose\(\)\s*\},/
    )
  })
})

describe("why the close is what makes the banner visible", () => {
  it("is because both dialogs are fixed over the page the banner is on", () => {
    expect(sourceOf("InviteUserDialog.tsx")).toMatch(
      /position: "fixed",\s*inset: 0,\s*zIndex: 300,/
    )
    expect(
      sourceOf("RolesView.tsx").slice(
        sourceOf("RolesView.tsx").indexOf("function NewRoleDialog(")
      )
    ).toMatch(/position: "fixed",\s*inset: 0,\s*zIndex: 300,/)
  })

  it("and the banner renders in RolesView's own page flow", () => {
    expect(sourceOf("RolesView.tsx")).toMatch(
      /refused !== null && \(\s*<MissingPermissionBanner/
    )
  })
})

describe("an invitation control with its own request out (README:1562-1563)", () => {
  /*
   * Ruling 42 makes the in-flight state a label swap and spells the one
   * string it names: a Resend that is out reads "Resending…". It corrects
   * D-28, under which both controls borrowed the recovery cards' "Sending…"
   * — which said a revoke was sending something.
   */
  it("swaps a Resend to the ruled word, and never to the struck one", () => {
    expect(invitationControlLabel("Resend", true)).toBe("Resending…")
    expect(invitationControlLabel("Resend", true)).not.toBe(PENDING_LABELS.SEND)
  })

  it("swaps a Revoke to its own word by the same rule", () => {
    // Not drawn anywhere in b45: resolved by precedence, since leaving it on
    // "Sending…" keeps the exact string the ruling strikes.
    expect(invitationControlLabel("Revoke", true)).toBe("Revoking…")
    expect(invitationControlLabel("Revoke", true)).not.toBe(PENDING_LABELS.SEND)
  })

  it("leaves the idle labels the drawn ones", () => {
    expect(invitationControlLabel("Resend", false)).toBe("Resend")
    expect(invitationControlLabel("Revoke", false)).toBe("Revoke")
  })

  it("leaves the recovery cards on their own pending word", () => {
    // The split is the point: "Sending…" is still ruled where a card really
    // is sending something (README38:1334-1335), so the two controls stop
    // borrowing that helper rather than the helper changing under the cards.
    expect(sendButtonLabel(true, "Send reset link")).toBe("Sending…")
    expect(sourceOf("RolesView.tsx")).not.toMatch(
      /return sendButtonLabel\(pending, control\)/
    )
  })

  it("puts the swapped label on both of the row's controls", () => {
    const people = sourceOf("RolesView.tsx")

    expect(people).toMatch(
      /\{invitationControlLabel\("Resend", pending === "Resend"\)\}/
    )
    expect(people).toMatch(
      /\{invitationControlLabel\("Revoke", pending === "Revoke"\)\}/
    )
  })
})
