import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  SELF_SCOPED,
  SELF_SCOPE_EVERYTHING_ROLE,
  SELF_SCOPE_FLOOR,
  SELF_SCOPE_LOCK_REASON,
  STAFF_REACH,
  STUDENT_SCOPED_PERMISSIONS,
  isEverythingRole,
  onSelfScopeFloor,
  selfScopeFlag,
  selfScopeLockReason,
  selfScopeLocked,
  selfScopeWord,
  selfScoped,
  showsSelfScope,
  studentScopedPermissions,
} from "@/modules/platform-team/components/RolesView"

/**
 * Bundle 67 ruling 42 (README:1564-1566): the "self-scoped / staff reach"
 * toggle is drawn into the role editor, and "student-scoped roles can never
 * gain staff reach - the toggle locks with the reason when student permissions
 * are picked".
 *
 * A security surface, so the assertions are about what CANNOT happen: the two
 * floor names can never read as staff reach, a self-scoped role that holds a
 * student permission can never be widened, and a locked control can never be
 * pressed. The lock is the ruling's substance, not decoration, which is why
 * every one of those is a test of its own rather than a corollary.
 */

const source = readFileSync(
  path.resolve(
    process.cwd(),
    "src/modules/platform-team/components/RolesView.tsx"
  ),
  "utf8"
)

/*
 * Comments are stripped before the source is searched, the same way the
 * sibling suites strip them: the docblocks here quote the very strings and
 * expressions the assertions look for, and prose ABOUT a control is not a
 * render of one.
 */
const code = source
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

/** A role as the tier read answers it, with the two fields the toggle asks. */
function role(
  name: string,
  permissions: string[],
  selfScopedFlag?: boolean
): { name: string; permissions: string[]; selfScoped?: boolean } {
  return selfScopedFlag === undefined
    ? { name, permissions }
    : { name, permissions, selfScoped: selfScopedFlag }
}

describe("the two ruled words", () => {
  it("are lifted character for character", () => {
    expect(SELF_SCOPED).toBe("self-scoped")
    expect(STAFF_REACH).toBe("staff reach")
  })

  it("keep the ruling's lower case", () => {
    expect(SELF_SCOPED).toBe(SELF_SCOPED.toLowerCase())
    expect(STAFF_REACH).toBe(STAFF_REACH.toLowerCase())
  })

  it("are both drawn by the toggle, whichever one the role is", () => {
    expect(code).toContain("[true, SELF_SCOPED]")
    expect(code).toContain("[false, STAFF_REACH]")
  })

  it("say everything the control says", () => {
    // The toggle renders exactly three pieces of text - the two ruled words
    // and the reused reason - and all three arrive as values. A sentence
    // written inline here would be copy nobody ruled and nobody drew, so the
    // component carries no string literal with a full stop in it.
    const component = code.slice(
      code.indexOf("function SelfScopeToggle"),
      code.indexOf("function TenantRoleCards")
    )

    expect(component).not.toBe("")
    expect(component).toContain("{word}")
    expect(component).toContain("{reason}")
    expect(component).not.toMatch(/"[^"\n]*\.[^"\n]*"/)
  })
})

describe("the lock's reason", () => {
  it("is the shipped lock precedent, said with the ruling's nouns", () => {
    expect(SELF_SCOPE_LOCK_REASON).toBe(
      "Staff reach cannot be granted to a student-scoped role."
    )
  })

  it("reuses a shape this surface already ships twice", () => {
    // The precedent the reason is composed from - the New role dialog's line
    // and the matrix's. If either is ever restated, this reason is restated
    // with it rather than drifting into a voice of its own.
    expect(code).toContain("Superuser cannot be granted to a new role.")
    expect(code).toContain("Superuser cannot be granted to any other role.")

    const shape = /^\S.* cannot be granted to .*\.$/

    expect(SELF_SCOPE_LOCK_REASON).toMatch(shape)
  })

  it("is shown when the lock is on and withheld when it is off", () => {
    expect(selfScopeLockReason(role("student", []))).toBe(
      SELF_SCOPE_LOCK_REASON
    )
    expect(selfScopeLockReason(role("bursary", [], false))).toBeNull()
  })

  it("is drawn beside the pair, not under it", () => {
    expect(code).toContain("{reason !== null && (")
    expect(code).toContain("{reason}")
  })
})

describe("the floor", () => {
  it("is the two names the backend floors, read the same way", () => {
    expect(SELF_SCOPE_FLOOR).toEqual(["student", "applicant"])
    expect(onSelfScopeFloor("student")).toBe(true)
    expect(onSelfScopeFloor("applicant")).toBe(true)
    expect(onSelfScopeFloor("part_time_student")).toBe(false)
  })

  it("matches in any case, as Str::lower does", () => {
    expect(onSelfScopeFloor("Student")).toBe(true)
    expect(onSelfScopeFloor("APPLICANT")).toBe(true)
  })

  it("renders locked always, whatever the column says", () => {
    for (const name of ["student", "applicant"]) {
      // Both columns, and no student permission in sight: neither can widen
      // these two, because the backend will not.
      expect(selfScopeLocked(role(name, [], true))).toBe(true)
      expect(selfScopeLocked(role(name, [], false))).toBe(true)
      expect(selfScopeLocked(role(name, []))).toBe(true)

      expect(selfScopeWord(role(name, [], false))).toBe(SELF_SCOPED)
    }
  })

  it("is stated from the name alone, with no column on the wire", () => {
    expect(showsSelfScope(role("student", []))).toBe(true)

    // And a custom role states it from what it holds - ruling 42's own
    // subject is "Custom roles", so the pair must reach them before the
    // column does. Only a role with neither is withheld.
    expect(
      showsSelfScope(role("part_time_student", ["assessments.submit"]))
    ).toBe(true)
    expect(showsSelfScope(role("bursary", []))).toBe(false)
    expect(showsSelfScope(role("bursary", [], false))).toBe(true)
  })
})

describe("picking a student permission", () => {
  it("locks the toggle and shows the reason", () => {
    const custom = role("part_time_student", ["assessments.submit"], true)

    expect(selfScopeLocked(custom)).toBe(true)
    expect(selfScopeLockReason(custom)).toBe(SELF_SCOPE_LOCK_REASON)
  })

  it("leaves a role that holds none of them unlocked", () => {
    const custom = role("course_registrar", ["students.read"], true)

    expect(selfScopeLocked(custom)).toBe(false)
    expect(selfScopeLockReason(custom)).toBeNull()
  })

  it("counts only the grants no staff function can want", () => {
    expect(STUDENT_SCOPED_PERMISSIONS).toEqual([
      "applications.submit",
      "assessments.submit",
    ])

    // profile.read / profile.update are "one's own" too, and admin, staff and
    // tutor all hold them: reading those as student-scoped would lock the
    // toggle on every role in the building.
    expect(
      studentScopedPermissions(["profile.read", "profile.update"])
    ).toEqual([])

    expect(
      studentScopedPermissions([
        "assessments.submit",
        "profile.read",
        "applications.submit",
      ])
    ).toEqual(["applications.submit", "assessments.submit"])
  })

  it("steps over the everything-role, which is named and not counted", () => {
    // super_admin holds every grant in the catalogue, these two included. A
    // lock here would draw a disabled control reading "staff reach" beside a
    // reason saying staff reach cannot be granted. It is exempt by NAME, the
    // way User::hasAnyRole() identifies it.
    expect(SELF_SCOPE_EVERYTHING_ROLE).toBe("super_admin")
    expect(isEverythingRole("SUPER_ADMIN")).toBe(true)
    expect(isEverythingRole("bursary")).toBe(false)

    const everything = role(
      "super_admin",
      ["applications.submit", "assessments.submit", "users.manage"],
      false
    )

    expect(selfScopeLocked(everything)).toBe(false)
    expect(selfScopeWord(everything)).toBe(STAFF_REACH)
  })

  it("locks a role already marked staff reach, which is the ruling's case", () => {
    // The widening the ruling forbids, exactly: a custom role whose column
    // reads staff reach is then given a student permission. Exempting it -
    // which reading the column into the lock does - would leave the one role
    // ruling 42 is about unlocked, and would have selfScopeFlag() hand the
    // widening straight to the API.
    const widened = role("part_time_student", ["applications.submit"], false)

    expect(selfScopeLocked(widened)).toBe(true)
    expect(selfScopeLockReason(widened)).toBe(SELF_SCOPE_LOCK_REASON)
    expect(selfScopeWord(widened)).toBe(SELF_SCOPED)
    expect(selfScopeFlag(widened, false)).toBe(true)
  })

  it("locks on the permission whatever the column says", () => {
    for (const flag of [true, false, undefined]) {
      expect(
        selfScopeLocked(role("alumnus", ["assessments.submit"], flag))
      ).toBe(true)
      expect(selfScoped(role("alumnus", ["assessments.submit"], flag))).toBe(
        true
      )
    }
  })

  it("never leaves a locked role reading staff reach", () => {
    const locked = [
      role("student", [], false),
      role("applicant", ["applications.submit"], false),
      role("part_time_student", ["assessments.submit"], true),
      role("alumnus", ["applications.submit"]),
    ]

    for (const candidate of locked) {
      expect(selfScopeLocked(candidate)).toBe(true)
      expect(selfScopeWord(candidate)).toBe(SELF_SCOPED)
    }
  })
})

describe("a locked toggle cannot be flipped", () => {
  it("sends no widening, however it is asked for", () => {
    expect(selfScopeFlag(role("student", [], false), false)).toBe(true)
    expect(
      selfScopeFlag(
        role("part_time_student", ["assessments.submit"], true),
        false
      )
    ).toBe(true)
  })

  it("renders as words rather than as buttons while it is locked", () => {
    // No press exists to fire a mutation with: the locked branch returns a
    // span, and the button - the only element carrying onChange - is reached
    // only past that branch.
    expect(code).toContain("if (onChange === undefined || locked) {")

    const component = code.slice(
      code.indexOf("function SelfScopeToggle"),
      code.indexOf("function TenantRoleCards")
    )

    expect(component.indexOf("<span")).toBeLessThan(
      component.indexOf("<button")
    )
    expect(component.match(/onChange\(/g) ?? []).toHaveLength(1)
  })

  it("passes every press through the same guard", () => {
    expect(code).toContain(
      "onClick={() => onChange(selfScopeFlag(role, flag))}"
    )
  })

  it("is what the institution tier draws, since that tier writes nothing", () => {
    // Mounted with no onChange: the school-roles API is GET only, so this
    // console has no write to pass, and the cards withhold Delete for the
    // same reason. The assertion is on the mount this tier ships, NOT a ban
    // on the prop - the editor that lands with the write mounts the same
    // component WITH an onChange, and that is how B67-42's portal half
    // closes.
    expect(code).toContain(
      "{showsSelfScope(role) && <SelfScopeToggle role={role} />}"
    )
    expect(code).toContain("onChange?: (next: boolean) => void")
  })
})

describe("the value round-trips to the API flag", () => {
  it("reads the column the backend writes", () => {
    expect(selfScoped(role("bursary", [], false))).toBe(false)
    expect(selfScoped(role("part_time_student", [], true))).toBe(true)

    expect(selfScopeWord(role("bursary", [], false))).toBe(STAFF_REACH)
    expect(selfScopeWord(role("part_time_student", [], true))).toBe(SELF_SCOPED)
  })

  it("gives back the boolean that column takes", () => {
    const custom = role("course_registrar", ["students.read"], true)

    expect(selfScopeFlag(custom, false)).toBe(false)
    expect(selfScopeFlag(custom, true)).toBe(true)
  })

  it("fails closed when the read did not carry the column", () => {
    // The tenant migration adds self_scoped DEFAULT TRUE, so an unknown reach
    // is answered the safe way round - and showsSelfScope keeps the words off
    // the screen rather than printing a guess.
    expect(selfScoped(role("part_time_student", []))).toBe(true)
    expect(showsSelfScope(role("part_time_student", []))).toBe(false)
  })

  it("is typed as optional on the tier read's own role", () => {
    expect(code).toContain("selfScoped?: boolean")
  })
})
