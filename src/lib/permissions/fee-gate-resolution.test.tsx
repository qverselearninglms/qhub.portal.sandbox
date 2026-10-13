// @vitest-environment happy-dom
import { act, useEffect, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { UserRole } from "@/config/nav.config"
import {
  resolvePermissionCheck,
  usePermissions,
  type PermissionCheck,
} from "@/lib/permissions/usePermissions"
import { resolvePermissionsByKeys, useAppStore } from "@/store"

/**
 * Who actually gets past a fee gate.
 *
 * The console served every fee surface behind
 * {resource: "fee-management", action: "view" | "manage"} while the API grants
 * flat `fees.read` / `fees.manage` names that the store splits into
 * {resource: "fees", action: "read" | "manage"}. Neither term matched, can()
 * compares both with ===, and so every fee gate was shut for every role except
 * the super-admin bypass — the one role the fee surfaces were not built for,
 * and the reason nobody saw it. A bursary whose nav home IS /admin/finance/fees
 * and who holds both grants was handed the no-permission fallback.
 *
 * So this file does not test the alias table in isolation: it feeds can() the
 * REAL output of the store's key resolver, from the REAL grant lists in the
 * API's PermissionSeeder, and asks the gate tuples the surfaces REALLY ask.
 * A grant-side or gate-side rename that breaks the pairing again fails here.
 */

/* ------------------------------------------------- the real grant lists -- */

/**
 * Lifted from the API's database/seeders/PermissionSeeder.php. Only the fee
 * module's names and enough neighbours to prove the match is not "anything
 * passes": a role holding a dozen grants and no fee grant must still be
 * refused.
 */
const SEEDED_KEYS = {
  // The bypass role. Its real list does include the fee names, so the keys are
  // here too — the bypass is proved separately, on an empty list.
  super_admin: ["audit.read", "features.manage", "fees.manage", "fees.read"],
  // The tenant admin.
  admin: ["audit.read", "features.manage", "fees.manage", "fees.read"],
  // The role every fee surface was built for.
  bursary: [
    "accommodation.money.manage",
    "clearance.approve",
    "fees.manage",
    "fees.read",
    "payments.manage",
    "payments.read",
  ],
  // No fee grant of any kind.
  tutor: [
    "attendance.manage",
    "courses.read",
    "grades.manage",
    "grades.read",
    "students.read",
  ],
} as const

/* ---------------------------------------- the gate tuples, as they ship -- */

/**
 * Every distinct tuple the fee surfaces pass to PermissionGate, spelled the way
 * they spell it. 23 gate sites across 15 files reduce to these three.
 */
const GATE_VIEW: PermissionCheck = {
  resource: "fee-management",
  action: "view",
}
const GATE_MANAGE: PermissionCheck = {
  resource: "fee-management",
  action: "manage",
}
const GATE_WAIVE: PermissionCheck = {
  resource: "fee-management",
  action: "waive",
}

/* --------------------------------------------------------------- harness -- */

const actEnv = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }

/**
 * What the mounted hook returned, in a holder rather than bare module
 * variables: a component may not reassign anything declared outside it.
 */
const seen: {
  can: ((check: PermissionCheck) => boolean) | null
  canAll: ((...checks: PermissionCheck[]) => boolean) | null
  canAny: ((...checks: PermissionCheck[]) => boolean) | null
  canAccessModule: ((module: string) => boolean) | null
} = { can: null, canAll: null, canAny: null, canAccessModule: null }

const Probe = () => {
  const { can, canAll, canAny, canAccessModule } = usePermissions()

  // In an effect, not in the render body: writing to a holder declared outside
  // the component IS a side effect of rendering, and react-hooks/immutability
  // is right to say so. `act` flushes it before a case reads `seen`.
  useEffect(() => {
    seen.can = can
    seen.canAll = canAll
    seen.canAny = canAny
    seen.canAccessModule = canAccessModule
  }, [can, canAll, canAny, canAccessModule])

  return null
}

let host: HTMLElement
let root: ReturnType<typeof createRoot>

const mount = async (element: ReactElement) => {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => {
    root.render(element)
  })
}

/**
 * Signs the role in through the store's own setUser — the same path /auth/me
 * takes — and mounts the hook against it. Returns can(), so a case reads as
 * "sign in as a bursary, then ask the gate".
 */
const signedInAs = async (
  role: UserRole,
  permissionKeys: readonly string[]
) => {
  useAppStore.getState().setUser({
    id: "1",
    name: "Test Holder",
    email: "holder@example.test",
    role,
    availableRoles: [role],
    permissions: resolvePermissionsByKeys([...permissionKeys]),
  })

  await mount(<Probe />)

  const can = seen.can
  if (!can) throw new Error("the probe did not mount")

  return can
}

beforeEach(() => {
  actEnv.IS_REACT_ACT_ENVIRONMENT = true
  useAppStore.getState().reset()
  seen.can = null
  seen.canAll = null
  seen.canAny = null
  seen.canAccessModule = null
})

afterEach(async () => {
  if (root) await act(async () => root.unmount())
  host?.remove()
  useAppStore.getState().reset()
  actEnv.IS_REACT_ACT_ENVIRONMENT = false
})

/* ----------------------------------------------------------------- cases -- */

describe("what the store resolves a fee grant into", () => {
  it("splits on the first dot, so the grant is fees/read — not fee-management/view", () => {
    const [read] = resolvePermissionsByKeys(["fees.read"])

    expect(read).toMatchObject({ resource: "fees", action: "read" })
    expect(read.resource).not.toBe("fee-management")
    expect(read.action).not.toBe("view")
  })

  it("resolves the bursary's seeded keys with no fee-management resource anywhere", () => {
    const held = resolvePermissionsByKeys([...SEEDED_KEYS.bursary])

    expect(held.map((p) => p.resource)).not.toContain("fee-management")
    expect(held).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ resource: "fees", action: "manage" }),
        expect.objectContaining({ resource: "fees", action: "read" }),
      ])
    )
  })
})

describe("fee gates against real grants", () => {
  it("lets a bursary through the view and manage gates it was built for", async () => {
    const can = await signedInAs(UserRole.BURSARY, SEEDED_KEYS.bursary)

    expect(can(GATE_VIEW)).toBe(true)
    expect(can(GATE_MANAGE)).toBe(true)
  })

  it("lets a tenant admin through the same gates", async () => {
    const can = await signedInAs(UserRole.ADMIN, SEEDED_KEYS.admin)

    expect(can(GATE_VIEW)).toBe(true)
    expect(can(GATE_MANAGE)).toBe(true)
  })

  it("lets a super admin through — the bypass, which held even before the pairing worked", async () => {
    const withGrants = await signedInAs(
      UserRole.SUPER_ADMIN,
      SEEDED_KEYS.super_admin
    )

    expect(withGrants(GATE_VIEW)).toBe(true)
    expect(withGrants(GATE_MANAGE)).toBe(true)
  })

  it("passes a super admin holding no permissions at all, which is what hid this", async () => {
    const can = await signedInAs(UserRole.SUPER_ADMIN, [])

    expect(can(GATE_VIEW)).toBe(true)
    expect(can(GATE_MANAGE)).toBe(true)
  })

  it("refuses a role with no fee grant, so the match is a match and not a pass-through", async () => {
    const can = await signedInAs(UserRole.TUTOR, SEEDED_KEYS.tutor)

    expect(can(GATE_VIEW)).toBe(false)
    expect(can(GATE_MANAGE)).toBe(false)
    expect(can(GATE_WAIVE)).toBe(false)
    // The grants it does hold still resolve, so the refusal is about fees and
    // not about the alias swallowing every check.
    expect(can({ resource: "grades", action: "manage" })).toBe(true)
  })

  it("opens the waive control to fees.manage, the permission the API's waive route enforces", async () => {
    const bursary = await signedInAs(UserRole.BURSARY, SEEDED_KEYS.bursary)

    expect(bursary(GATE_WAIVE)).toBe(true)
  })

  it("refuses a read-only fee holder the manage and waive gates", async () => {
    const can = await signedInAs(UserRole.STAFF, ["fees.read"])

    expect(can(GATE_VIEW)).toBe(true)
    expect(can(GATE_MANAGE)).toBe(false)
    expect(can(GATE_WAIVE)).toBe(false)
  })

  it("carries the pairing through canAll, canAny and canAccessModule", async () => {
    await signedInAs(UserRole.BURSARY, SEEDED_KEYS.bursary)

    expect(seen.canAll?.(GATE_VIEW, GATE_MANAGE)).toBe(true)
    expect(
      seen.canAny?.(GATE_WAIVE, { resource: "nothing", action: "here" })
    ).toBe(true)
    expect(seen.canAccessModule?.("fee-management")).toBe(true)
  })
})

describe("the alias table itself", () => {
  it("rewrites only the fee module's own wording", () => {
    expect(resolvePermissionCheck(GATE_VIEW)).toEqual({
      resource: "fees",
      action: "read",
    })
    expect(resolvePermissionCheck(GATE_MANAGE)).toEqual({
      resource: "fees",
      action: "manage",
    })
    expect(resolvePermissionCheck(GATE_WAIVE)).toEqual({
      resource: "fees",
      action: "manage",
    })
  })

  it("is identity for a tuple already spelled the backend's way", () => {
    expect(
      resolvePermissionCheck({ resource: "fees", action: "read" })
    ).toEqual({
      resource: "fees",
      action: "read",
    })
    expect(
      resolvePermissionCheck({ resource: "grades", action: "approve" })
    ).toEqual({ resource: "grades", action: "approve" })
  })

  it("does not let one module's wording bleed into another's", () => {
    // `view` is the fee module's word for `read`; a resource that has no alias
    // table keeps whatever it asked for, so an unrelated gate is untouched.
    expect(
      resolvePermissionCheck({ resource: "grades", action: "view" })
    ).toEqual({ resource: "grades", action: "view" })
    expect(
      resolvePermissionCheck({ resource: "payments", action: "waive" })
    ).toEqual({ resource: "payments", action: "waive" })
  })
})
