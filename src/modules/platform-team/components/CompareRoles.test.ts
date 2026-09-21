import { describe, expect, it } from "vitest"

import {
  comparableRoles,
  compareSummary,
  defaultPair,
} from "@/modules/platform-team/components/CompareRoles"
import type { PlatformRole } from "@/modules/platform-team/types"

/**
 * Compare two roles opens on the comparison the panel's own heading promises
 * (MI:4680, MI:6597-6610).
 *
 * The panel used to default to roles[0] and roles[1], which on the platform
 * fleet is owner — a superuser, which holds no permission rows because it
 * bypasses the check. So the first thing the panel said was that there was
 * nothing to compare, under a heading reading "Answers 'how does support
 * differ from read_only' without opening either". The draft offers only the
 * roles that can be diffed and opens on support against read_only.
 */

function role(over: Partial<PlatformRole> & { id: number }): PlatformRole {
  return {
    name: `role-${over.id}`,
    description: null,
    isSystem: true,
    isSuperuser: false,
    permissions: [],
    permissionIds: [],
    memberCount: 0,
    ...over,
  }
}

/** The fleet's roles in the order the API returns them: owner first. */
const owner = role({ id: 1, name: "owner", isSuperuser: true })
const admin = role({ id: 2, name: "admin", permissions: ["roles.manage"] })
const support = role({ id: 3, name: "support", permissions: ["tickets.reply"] })
const readOnly = role({ id: 4, name: "read_only" })
const fleet = [owner, admin, support, readOnly]

describe("the roles a comparison is offered over", () => {
  it("leaves out a superuser, which has no rows to diff", () => {
    expect(comparableRoles(fleet).map((r) => r.name)).toEqual([
      "admin",
      "support",
      "read_only",
    ])
  })

  it("keeps every other role, in the order given", () => {
    expect(comparableRoles([admin, readOnly])).toEqual([admin, readOnly])
  })
})

describe("the pair the panel opens on", () => {
  it("is support against read_only, not the first two roles", () => {
    expect(defaultPair(fleet)).toEqual({ a: support.id, b: readOnly.id })
  })

  it("finds them wherever the API puts them", () => {
    expect(defaultPair([readOnly, owner, support, admin])).toEqual({
      a: support.id,
      b: readOnly.id,
    })
  })

  it("falls back to the first two comparable roles when neither is there", () => {
    const custom = [owner, role({ id: 7, name: "billing" }), admin]

    expect(defaultPair(custom)).toEqual({ a: 7, b: admin.id })
  })

  it("never puts one role on both sides", () => {
    expect(defaultPair([owner, readOnly])).toEqual({ a: readOnly.id, b: null })
  })

  it("has nothing to open on when every role is a superuser", () => {
    expect(defaultPair([owner])).toEqual({ a: null, b: null })
  })
})

describe("what the comparison amounts to", () => {
  it("counts the differences against the whole permission set", () => {
    expect(compareSummary(support, readOnly, 3, 55)).toBe(
      "support and read_only differ on 3 of 55 permissions"
    )
  })

  it("says so when there are none, rather than calling them equivalent", () => {
    expect(compareSummary(support, readOnly, 0, 55)).toBe(
      "support and read_only differ on 0 of 55 permissions"
    )
  })

  it("asks for a pick when a side is empty", () => {
    expect(compareSummary(null, readOnly, 0, 55)).toBe(
      "Pick a role on each side."
    )
  })

  it("does not diff a superuser put there by something else", () => {
    expect(compareSummary(owner, support, 0, 55)).toBe(
      "owner bypasses permission checks entirely, so there is nothing to compare against."
    )
  })
})
