import { describe, expect, it } from "vitest"

import { UserRole } from "@/config/nav.config"
import { normalizeBackendAuthUser } from "@/lib/auth/backendAuth"

/**
 * What an account's role normalises to — and what it must NOT.
 *
 * `role` used to fall back to STUDENT when nothing could be established,
 * which turned "we do not know what this account is" into "this account is a
 * student". The student app's own sign-in gate reads this list, so an account
 * whose role nobody recognised was admitted to it.
 *
 * The list drops names it does not recognise, so this is not hypothetical: a
 * role the backend grows before the frontend learns it arrives here as an
 * empty list, and used to leave as STUDENT.
 */
const payload = (roles?: unknown) => ({
  user: {
    id: 2,
    email: "amaka.obi@student.unilag.edu.ng",
    username: "UNILAG/2023/41207",
    firstName: "Amaka",
    lastName: "Obi",
    ...(roles === undefined ? {} : { roles }),
  } as never,
})

describe("normalizeBackendAuthUser", () => {
  it("reads the role off the list, because login sends no role key", () => {
    // POST /auth/login's user object is
    // {id, email, username, firstName, lastName, roles} — there is no `role`.
    const u = normalizeBackendAuthUser(payload(["student"]))

    expect(u?.role).toBe(UserRole.STUDENT)
    expect(u?.roles).toEqual([UserRole.STUDENT])
  })

  it("is case-insensitive, because the roles table stores them lowercase", () => {
    expect(normalizeBackendAuthUser(payload(["TUTOR"]))?.role).toBe(
      normalizeBackendAuthUser(payload(["tutor"]))?.role
    )
  })

  it("does not become a student when the role is one it has never heard of", () => {
    const u = normalizeBackendAuthUser(payload(["registrar"]))

    expect(u?.role).toBeNull()
    expect(u?.roles).toEqual([])
    expect(u?.availableRoles).toEqual([])
  })

  it("does not become a student when the account holds no role at all", () => {
    const u = normalizeBackendAuthUser(payload([]))

    expect(u?.role).toBeNull()
    expect(u?.roles).toEqual([])
  })

  it("does not become a student when the payload omits roles entirely", () => {
    const u = normalizeBackendAuthUser(payload())

    expect(u?.role).toBeNull()
    expect(u?.roles).toEqual([])
  })

  it("keeps the recognised roles of an account that also holds unknown ones", () => {
    // Not all-or-nothing: a lecturer who is also something the frontend has
    // not learned is still a tutor.
    const u = normalizeBackendAuthUser(payload(["registrar", "tutor"]))

    expect(u?.role).toBe(UserRole.TUTOR)
    expect(u?.roles).toEqual([UserRole.TUTOR])
  })

  it("never seeds the role lists with a value the account does not hold", () => {
    // The old shape laundered the fabricated primary role into BOTH lists, so
    // every `[user.role, ...user.roles]` union check saw it twice.
    const u = normalizeBackendAuthUser(payload(["registrar"]))

    expect([u?.role, ...(u?.roles ?? [])].filter((r) => r !== null)).toEqual([])
  })

  it("is null for a payload with no user", () => {
    expect(normalizeBackendAuthUser({} as never)).toBeNull()
  })
})
