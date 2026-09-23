import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  CHOOSE_INSTITUTION,
  institutionRolesHeadline,
  resolveTenant,
  rolesHeadline,
  showsTenantPicker,
  tenantModuleLabel,
  tenantRolesFailure,
  tierHeadline,
  tierOptions,
  tierTab,
  tierTabs,
} from "@/modules/platform-team/components/RolesView"

/**
 * The tier axis — bundle 67 ruling 28 (README:1519-1521): "Institution tier
 * reads the tenant OPENED IN THE DRAWER; from the nav (no tenant context) it
 * shows a tenant picker first. Drawn spec: picker row above the matrix."
 *
 * The console had no institution tier at all: one screen, one set of roles,
 * and the word "institution" only in a comment. The ruling makes the same
 * component answer the same question about a school's own staff, which is why
 * the failure mode worth testing is not "does it render" but "does it render
 * SOMEBODY's roles when nobody was named" — a default tenant here is this
 * console reading a school's access-control arrangement because a screen was
 * opened, and the read is audited against that school either way.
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
 * sibling suites strip them: prose ABOUT a control is not a render of one,
 * and the docblocks here quote the very strings the assertions look for.
 */
const code = source
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

const PLATFORM_COUNTS = { roles: 5, permissions: 25, modules: 10 }
const INSTITUTION_COUNTS = { roles: 11, permissions: 55, modules: 18 }

describe("the tier segment", () => {
  it("offers the two options the draft drew, word for word", () => {
    expect(tierOptions).toEqual([
      ["platform", "Platform tier"],
      ["institution", "Institution tier"],
    ])
  })

  it("is drawn from that list and not from a second copy of the labels", () => {
    expect(code).toContain("tierOptions.map(([value, label])")
    expect(code.match(/"Platform tier"/g)).toHaveLength(1)
    expect(code.match(/"Institution tier"/g)).toHaveLength(1)
  })

  it("sits above the roles/matrix/people tabs", () => {
    const segment = code.indexOf("tierOptions.map")
    const tabs = code.indexOf("tierTabs(tier).map")

    expect(segment).toBeGreaterThan(-1)
    expect(tabs).toBeGreaterThan(-1)
    expect(segment).toBeLessThan(tabs)
  })

  it("clears the selected role on the switch — a role id names a different role on the other tier", () => {
    expect(code).toMatch(/setTier\(value\)\s+setOpenRoleId\(null\)/)
  })
})

describe("the institution-tier headline", () => {
  const headline = institutionRolesHeadline(11, 55, 18)

  it("is the drawn sentence, with its three counts", () => {
    expect(headline).toBe(
      "Institution-tier roles — what a tenant's own staff can do · 11 roles · 55 permissions across 18 modules"
    )
  })

  it("carries the drawn glyphs — em dash, middle dot, straight apostrophe", () => {
    expect(headline).toContain("—")
    expect(headline).toContain("·")
    expect(headline).toContain("tenant's")
    expect(headline).not.toContain("’")
  })
})

describe("the institution tier entered from the nav", () => {
  it("has no tenant, because nobody named one", () => {
    expect(resolveTenant(null, null)).toBeNull()
  })

  it("draws the picker", () => {
    expect(showsTenantPicker(null)).toBe(true)
  })

  it("says nothing about counts it has not been given", () => {
    expect(tierHeadline("institution", null)).toBeNull()
  })

  it("renders the picker and nothing under it", () => {
    expect(code).toMatch(/showsTenantPicker\(drawerTenantId\) && \(/)
    expect(code).toMatch(/tenantRoles\.data && tab === "roles" && \(/)
    expect(code).toMatch(/tenantRoles\.data && tab === "matrix" && \(/)
  })

  it("asks the API for nobody's roles until a tenant is named", () => {
    expect(code).toMatch(/enabled: tenantId !== null/)
    expect(code).toMatch(
      /const tierTenantId = tier === "institution" \? tenantId : null/
    )
  })

  it("never hand-picks a default institution", () => {
    expect(code).toMatch(
      /useState<number \| null>\(null\)\s*\n\s*const tenantId = resolveTenant\(drawerTenantId, pickedTenantId\)/
    )
    expect(code).not.toMatch(/institutions\[0\]/)
  })

  it("names the option that means no institution yet, with the ellipsis as one character", () => {
    expect(CHOOSE_INSTITUTION).toBe("Choose an institution…")
    expect(CHOOSE_INSTITUTION).toContain("…")
    expect(CHOOSE_INSTITUTION).not.toContain("...")
  })
})

describe("choosing a tenant in the picker", () => {
  it("is the tenant the tier then reads", () => {
    expect(resolveTenant(null, 12)).toBe(12)
  })

  it("tells the headline with that institution's own three counts", () => {
    expect(tierHeadline("institution", INSTITUTION_COUNTS)).toBe(
      "Institution-tier roles — what a tenant's own staff can do · 11 roles · 55 permissions across 18 modules"
    )
  })

  it("takes the counts the server computed rather than measuring the arrays", () => {
    expect(code).toMatch(/tenantRoles\.data\?\.counts \?\? null/)
    expect(code).toMatch(
      /permissionCount=\{tenantRoles\.data\.counts\.permissions\}/
    )
  })

  it("renders that tenant's roles, and its own permission modules", () => {
    expect(code).toMatch(/roles=\{tenantRoles\.data\.roles\}/)
    expect(code).toMatch(/modules=\{tenantRoles\.data\.modules\}/)
  })

  it("reads them from the tier endpoint, keyed per tenant so two schools cannot answer for each other", () => {
    expect(code).toContain("`/platform/tenants/${tenantId}/roles`")
    expect(code).toMatch(
      /queryKey: \[\.\.\.platformTeamKeys\.all, "tenant-roles", tenantId\]/
    )
  })

  it("clears the selected role when the institution changes", () => {
    expect(code).toMatch(/setPickedTenantId\(id\)\s*\n\s*setOpenRoleId\(null\)/)
  })
})

describe("the institution tier opened from the drawer", () => {
  it("is pre-resolved to the institution the drawer has open", () => {
    expect(resolveTenant(7, null)).toBe(7)
  })

  it("keeps reading that one even if the picker had named another", () => {
    expect(resolveTenant(7, 3)).toBe(7)
  })

  it("draws no picker — the drawer already framed the subject", () => {
    expect(showsTenantPicker(7)).toBe(false)
  })

  it("takes the drawer's tenant as a prop, defaulting to none", () => {
    expect(code).toMatch(/tenantId: drawerTenantId = null/)
  })
})

describe("switching back to the platform tier", () => {
  it("restores the platform headline, unchanged", () => {
    expect(tierHeadline("platform", PLATFORM_COUNTS)).toBe(
      rolesHeadline(
        PLATFORM_COUNTS.roles,
        PLATFORM_COUNTS.permissions,
        PLATFORM_COUNTS.modules
      )
    )
    expect(tierHeadline("platform", PLATFORM_COUNTS)).toBe(
      "Who on the QHub team can do what · 5 roles · 25 permissions across 10 modules"
    )
  })

  it("leaves the platform tier's three views to the platform tier", () => {
    expect(code).toMatch(
      /tier === "platform" && tab === "roles" && roles && \(/
    )
    expect(code).toMatch(
      /tier === "platform" && tab === "matrix" && roles && catalog && \(/
    )
    expect(code).toMatch(/tier === "platform" && tab === "people" && \(/)
    expect(code).toMatch(/tier === "platform" && isPending &&/)
  })
})

describe("the tabs each tier can answer", () => {
  it("is all three drawn tabs on the platform tier", () => {
    expect(tierTabs("platform")).toEqual([
      ["roles", "Roles"],
      ["matrix", "Permission matrix"],
      ["people", "People"],
    ])
  })

  it("withholds People on the institution tier, which ships counts and no names", () => {
    expect(tierTabs("institution")).toEqual([
      ["roles", "Roles"],
      ["matrix", "Permission matrix"],
    ])
  })

  it("lands a People tab on the tier's first tab rather than on a blank screen", () => {
    expect(tierTab("institution", "people")).toBe("roles")
    expect(tierTab("institution", "matrix")).toBe("matrix")
    expect(tierTab("platform", "people")).toBe("people")
  })
})

describe("the tier is a read", () => {
  it("draws neither write control while a school's roles are on screen", () => {
    const guard = code.indexOf('{tier === "platform" && (')
    const invite = code.indexOf("Invite user")
    const newRole = code.indexOf("New role")

    expect(guard).toBeGreaterThan(-1)
    expect(guard).toBeLessThan(invite)
    expect(guard).toBeLessThan(newRole)
  })

  it("asks the tenant endpoint for nothing but a read", () => {
    expect(code).not.toMatch(
      /apiClient\.(post|patch|put|delete)[\s\S]{0,80}\/roles`/
    )
  })
})

describe("a module group's heading", () => {
  it("shows this system's own module identifier, raw", () => {
    expect(tenantModuleLabel("academics")).toBe("academics")
  })

  it("carries the console's unmeasured dash where a permission has no module", () => {
    expect(tenantModuleLabel(null)).toBe("—")
  })

  it("leaves an empty-string module as the name it is, never folded in with the nameless", () => {
    expect(tenantModuleLabel("")).toBe("")
  })
})

describe("a tier read that failed", () => {
  it("leaves a refusal to the banner that names the permission", () => {
    expect(
      tenantRolesFailure({
        status: 403,
        data: {
          error: {
            code: "MISSING_PERMISSION",
            permission: "tenant_data.read",
            message: "This account is missing a permission.",
          },
        },
      })
    ).toBeNull()
  })

  it("surfaces the API's own words for everything else", () => {
    expect(
      tenantRolesFailure({
        status: 409,
        data: { message: "This institution is still being provisioned." },
      })
    ).toBe("This institution is still being provisioned.")
  })

  it("says nothing when nothing went wrong", () => {
    expect(tenantRolesFailure(null)).toBeNull()
    expect(tenantRolesFailure(undefined)).toBeNull()
  })
})

describe("a picker that cannot list the schools", () => {
  /*
   * The picker's own read is gated on institutions.read, which the tier read
   * behind it (team.read + tenant_data.read) does not imply. An operator who
   * holds one and not the other must not be handed a select with nothing in
   * it and no word about why — that is a dead end on a tier they are allowed
   * to read.
   */
  const picker = code.slice(
    code.indexOf("function TenantPicker"),
    code.indexOf("function TenantRoleCards")
  )

  it("reads the list's error rather than only its data", () => {
    expect(picker).toMatch(
      /const \{ data: institutionPage, error \} = useInstitutions/
    )
  })

  it("raises the banner that names the permission the list wanted", () => {
    expect(picker).toMatch(/if \(error\) reportRefusal\(error\)/)
  })

  it("names institutions.read, which the tier read's own gate does not imply", () => {
    expect(
      tenantRolesFailure({
        status: 403,
        data: {
          error: {
            code: "MISSING_PERMISSION",
            permission: "institutions.read",
            message: "This account is missing a permission.",
          },
        },
      })
    ).toBeNull()
  })

  it("says the API's own words for a failure that named no permission", () => {
    expect(picker).toMatch(/const listFailure = tenantRolesFailure\(error\)/)
    expect(picker).toMatch(/\{listFailure !== null && \(/)
    expect(
      tenantRolesFailure({
        status: 503,
        data: { message: "The institutions service is unavailable." },
      })
    ).toBe("The institutions service is unavailable.")
  })
})
