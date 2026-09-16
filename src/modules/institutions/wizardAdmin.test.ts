import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import { STAFF_EMAIL_PLACEHOLDER_FALLBACK } from "@/lib/tenant/chrome"
import { provisionInstitutionSchema } from "@/modules/institutions/schemas"
import type { ProvisionInstitutionPayload } from "@/modules/institutions/types"
import {
  ADMIN_EMAIL_CAPTION,
  ADMIN_EMAIL_LABEL,
  ADMIN_EMAIL_PLACEHOLDER,
  ADMIN_NAME_LABEL,
  ADMIN_NAME_PLACEHOLDER,
  adminEmailPlaceholder,
  adminEmailRefusal,
  HOST_HINT,
  HOST_LABEL,
  HOST_PLACEHOLDER,
  OFFICIAL_DOMAIN_CAPTION,
  OFFICIAL_DOMAIN_LABEL,
  OFFICIAL_DOMAIN_PLACEHOLDER,
  provisionPayload,
  WIZARD_STEP_FIELDS,
  WIZARD_STEPS,
} from "@/modules/institutions/wizardAdmin"

const codePoints = (s: string | null) =>
  s === null ? null : [...s].map((c) => c.codePointAt(0))

/** A wizard that has been filled in, as the form holds it. */
const filled = (
  overrides: Record<string, unknown> = {}
): Record<string, unknown> => ({
  name: "University of Lagos",
  slug: "unilag",
  domain: "unilag.qhub.localhost",
  plan: "",
  programCategories: ["DEGREE"],
  awardTypes: ["DEGREE_CERTIFICATE", "TRANSCRIPT"],
  regulator: "NUC",
  calendarUnit: "SEMESTER",
  periodsPerSession: 2,
  tagline: "",
  websiteUrl: "",
  logoUrl: "",
  supportEmail: "",
  supportPhone: "",
  branding: {
    colors: { primary: "#1D5FBF", accent: "#1D5FBF", sidebar: "#0B1220" },
    fontFamily: "",
  },
  staffEmailDomain: "unilag.edu.ng",
  adminName: "R. Osei",
  adminEmail: "registrar@unilag.edu.ng",
  ...overrides,
})

/** The messages the schema raised on one path. */
const issuesAt = (values: Record<string, unknown>, field: string) => {
  const parsed = provisionInstitutionSchema.safeParse(values)

  return parsed.success
    ? []
    : parsed.error.issues
        .filter((i) => i.path.join(".") === field)
        .map((i) => i.message)
}

/**
 * Every sentence below was extracted from the bundle 39 handoff by script
 * (scratchpad/p4wizfe/extract.py) and is compared code point for code point —
 * the em dash U+2014 and the middle dot U+00B7 included, neither of which
 * survives a retype.
 */
describe("the drawn copy", () => {
  it("lifts the official-domain field (MI39:3584-3586)", () => {
    expect(codePoints(OFFICIAL_DOMAIN_LABEL)).toEqual(
      codePoints("Official domain")
    )
    expect(codePoints(OFFICIAL_DOMAIN_PLACEHOLDER)).toEqual(
      codePoints("unilag.edu.ng")
    )
    expect(codePoints(OFFICIAL_DOMAIN_CAPTION)).toEqual(
      codePoints("Admin accounts must use this domain.")
    )
  })

  it("lifts the primary admin's two fields (MI39:3590-3596)", () => {
    expect(codePoints(ADMIN_NAME_LABEL)).toEqual(
      codePoints("Primary admin — name")
    )
    expect(codePoints(ADMIN_NAME_PLACEHOLDER)).toEqual(codePoints("R. Osei"))
    expect(codePoints(ADMIN_EMAIL_LABEL)).toEqual(
      codePoints("Primary admin — work email")
    )
    expect(codePoints(ADMIN_EMAIL_PLACEHOLDER)).toEqual(
      codePoints("registrar@unilag.edu.ng")
    )
    expect(codePoints(ADMIN_EMAIL_CAPTION)).toEqual(
      codePoints(
        "They set their own password from a 7-day invitation — you never see or send one. An address off the official domain is refused."
      )
    )
  })

  /**
   * The required host input is undrawn. "Custom domain" is the canvas's name
   * for the OPTIONAL lms.{domain} upgrade host (MI39:8132, MI39:4768), so the
   * input keeps its pre-lift treatment, compared here with commit a3a5256's
   * label, hint and placeholder (scratchpad/p4pmut/fix/a3a5256-dialog.tsx).
   */
  it("keeps the host input's pre-lift treatment, never the canvas's optional Custom domain", () => {
    expect(codePoints(HOST_LABEL)).toEqual(codePoints("Host"))
    expect(codePoints(HOST_HINT)).toEqual(
      codePoints("The address students and staff will use.")
    )
    expect(codePoints(HOST_PLACEHOLDER)).toEqual(codePoints("unilag.qhub.ng"))
    expect(HOST_LABEL).not.toBe("Custom domain")
  })
})

describe("the steps", () => {
  it("stays the sanctioned 5-step production split, admin last", () => {
    expect([...WIZARD_STEPS]).toEqual([
      "Institution",
      "Academic profile",
      "Infrastructure",
      "Branding",
      "Administrator",
    ])
    expect(WIZARD_STEP_FIELDS).toHaveLength(WIZARD_STEPS.length)
    expect([...WIZARD_STEP_FIELDS[4]]).toEqual(["adminName", "adminEmail"])
  })

  it("checks the official domain and the host on step 1, where they are typed", () => {
    expect(WIZARD_STEP_FIELDS[0]).toContain("staffEmailDomain")
    expect(WIZARD_STEP_FIELDS[0]).toContain("domain")
  })

  it("validates every field the schema declares on exactly one step", () => {
    const stepped = WIZARD_STEP_FIELDS.flat()

    expect([...stepped].sort()).toEqual(
      Object.keys(provisionInstitutionSchema.shape).sort()
    )
    expect(new Set(stepped).size).toBe(stepped.length)
  })
})

describe("the request schema", () => {
  it("accepts the wizard's invite shape", () => {
    expect(provisionInstitutionSchema.safeParse(filled()).success).toBe(true)
  })

  it("requires the primary admin's name, work email and the official domain", () => {
    expect(issuesAt(filled({ adminName: "" }), "adminName")).toHaveLength(1)
    expect(issuesAt(filled({ adminName: "   " }), "adminName")).toHaveLength(1)
    expect(issuesAt(filled({ adminEmail: "" }), "adminEmail")).not.toEqual([])
    expect(
      issuesAt(filled({ staffEmailDomain: "" }), "staffEmailDomain")
    ).toHaveLength(1)
    expect(
      issuesAt(filled({ staffEmailDomain: " " }), "staffEmailDomain")
    ).toHaveLength(1)
  })

  it("declares no password and no username, and never passes one through", () => {
    const keys = Object.keys(provisionInstitutionSchema.shape)

    for (const legacy of [
      "adminPassword",
      "adminUsername",
      "adminFirstName",
      "adminLastName",
    ]) {
      expect(keys).not.toContain(legacy)
    }

    // The API refuses adminPassword by PRESENCE, empty or not — so a stray one
    // must not survive the parse into what handleSubmit hands the mutation.
    const parsed = provisionInstitutionSchema.parse(
      filled({ adminPassword: "", adminUsername: "admin" })
    )
    const wire = JSON.stringify(provisionPayload(parsed))

    expect(wire).not.toContain("adminPassword")
    expect(wire).not.toContain("adminUsername")
  })

  it("refuses an address off the official domain inline, on the email field", () => {
    expect(
      issuesAt(filled({ adminEmail: "r.osei@gmail.com" }), "adminEmail").map(
        codePoints
      )
    ).toEqual([
      codePoints(
        "That address is not on unilag.edu.ng — personal addresses cannot hold a staff account."
      ),
    ])
    // Nowhere else: the sentence belongs under the email field.
    const parsed = provisionInstitutionSchema.safeParse(
      filled({ adminEmail: "r.osei@gmail.com" })
    )
    expect(parsed.success).toBe(false)
    expect(
      parsed.success ? [] : parsed.error.issues.map((i) => i.path.join("."))
    ).toEqual(["adminEmail"])
  })

  it("trims what it hands the API", () => {
    const parsed = provisionInstitutionSchema.parse(
      filled({
        adminName: "  R. Osei ",
        adminEmail: " registrar@unilag.edu.ng ",
        staffEmailDomain: " unilag.edu.ng ",
      })
    )

    expect(parsed.adminName).toBe("R. Osei")
    expect(parsed.adminEmail).toBe("registrar@unilag.edu.ng")
    expect(parsed.staffEmailDomain).toBe("unilag.edu.ng")
  })
})

describe("adminEmailRefusal", () => {
  const refusal = (domain: string) =>
    `That address is not on ${domain} — personal addresses cannot hold a staff account.`

  it("accepts an address on the domain, whatever its case", () => {
    expect(
      adminEmailRefusal("registrar@unilag.edu.ng", "unilag.edu.ng")
    ).toBeNull()
    expect(
      adminEmailRefusal("R.Osei@UNILAG.EDU.NG", " Unilag.Edu.Ng ")
    ).toBeNull()
  })

  it("refuses another domain, naming the rule as the API stores it", () => {
    expect(adminEmailRefusal("r.osei@gmail.com", " Unilag.Edu.Ng ")).toBe(
      refusal("unilag.edu.ng")
    )
  })

  it("is exact on the domain part, as the API is: a subdomain is refused", () => {
    expect(adminEmailRefusal("a@mail.unilag.edu.ng", "unilag.edu.ng")).toBe(
      refusal("unilag.edu.ng")
    )
    expect(adminEmailRefusal("a@xunilag.edu.ng", "unilag.edu.ng")).toBe(
      refusal("unilag.edu.ng")
    )
  })

  it("compares the part after the LAST @, as StaffEmailRule::domainOf does", () => {
    expect(
      adminEmailRefusal("a@unilag.edu.ng@gmail.com", "unilag.edu.ng")
    ).toBe(refusal("unilag.edu.ng"))
    // The other way round is the case a first-@ reading gets wrong: the API
    // reads "unilag.edu.ng" here and does not refuse it (the ordinary email
    // check is what turns such an address away).
    expect(
      adminEmailRefusal("a@gmail.com@unilag.edu.ng", "unilag.edu.ng")
    ).toBeNull()
  })

  it("says nothing until there is an address and a rule to compare", () => {
    expect(adminEmailRefusal("", "unilag.edu.ng")).toBeNull()
    expect(adminEmailRefusal("r.osei", "unilag.edu.ng")).toBeNull()
    expect(adminEmailRefusal("r.osei@", "unilag.edu.ng")).toBeNull()
    expect(adminEmailRefusal("@unilag.edu.ng", "unilag.edu.ng")).toBeNull()
    expect(adminEmailRefusal("r.osei@gmail.com", "")).toBeNull()
    expect(adminEmailRefusal("r.osei@gmail.com", null)).toBeNull()
  })
})

describe("adminEmailPlaceholder (D12 FALLBACK)", () => {
  it("puts the drawn local part on the official domain the operator typed", () => {
    expect(adminEmailPlaceholder("unizik.edu.ng")).toBe(
      "registrar@unizik.edu.ng"
    )
    expect(adminEmailPlaceholder(" UNIZIK.EDU.NG ")).toBe(
      "registrar@unizik.edu.ng"
    )
  })

  it("never shows the seed school, and falls back to the ruled placeholder", () => {
    expect(adminEmailPlaceholder("")).toBe(STAFF_EMAIL_PLACEHOLDER_FALLBACK)
    expect(adminEmailPlaceholder("   ")).toBe(STAFF_EMAIL_PLACEHOLDER_FALLBACK)
    expect(adminEmailPlaceholder(undefined)).toBe(
      STAFF_EMAIL_PLACEHOLDER_FALLBACK
    )
    expect(adminEmailPlaceholder("unizik.edu.ng")).not.toContain("unilag")
  })
})

describe("provisionPayload", () => {
  const payload = () =>
    provisionPayload(
      provisionInstitutionSchema.parse(filled()) as ProvisionInstitutionPayload
    )

  it("sends the primary admin and the rule beside the host", () => {
    const body = payload()

    expect(body.adminName).toBe("R. Osei")
    expect(body.adminEmail).toBe("registrar@unilag.edu.ng")
    expect(body.staffEmailDomain).toBe("unilag.edu.ng")
    expect(body.domain).toBe("unilag.qhub.localhost")
  })

  it("sends blank optional fields as absent, not as empty strings", () => {
    const wire = JSON.parse(JSON.stringify(payload())) as Record<
      string,
      unknown
    >

    for (const key of [
      "plan",
      "tagline",
      "websiteUrl",
      "logoUrl",
      "supportEmail",
      "supportPhone",
    ]) {
      expect(wire).not.toHaveProperty(key)
    }
    expect(wire.branding).not.toHaveProperty("fontFamily")
  })
})

/**
 * The dialog and the progress panel are JSX, which this suite cannot render
 * (vitest.config.ts is pure logic). What it can pin is that they still reach
 * for the pieces above and have not gone back to what they replaced. Scanned
 * as source, comments stripped.
 */
const SRC = path.resolve(process.cwd(), "src")

function code(rel: string): string {
  return readFileSync(path.join(SRC, rel), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")
}

describe("the wizard, as the dialog draws it", () => {
  const dialog = code(
    "modules/institutions/components/ProvisionInstitutionDialog.tsx"
  )

  it("labels the required host input with its pre-lift treatment, not Custom domain", () => {
    expect(dialog).toMatch(
      /label=\{HOST_LABEL\}\s*hint=\{HOST_HINT\}\s*error=\{errors\.domain\?\.message\}/
    )
    expect(dialog).toMatch(
      /register\("domain"\)\}\s*placeholder=\{HOST_PLACEHOLDER\}/
    )
    expect(dialog).not.toMatch(/Custom domain|CUSTOM_DOMAIN/)
  })

  it("puts the admin's email placeholder on the typed official domain", () => {
    expect(dialog).toMatch(
      /placeholder=\{adminEmailPlaceholder\(officialDomain\)\}/
    )
    expect(dialog).toMatch(/name: "staffEmailDomain",/)
    expect(dialog).not.toMatch(/placeholder=\{ADMIN_EMAIL_PLACEHOLDER\}/)
  })
})

/**
 * D8 (a), README39:859-862: "provisioning is blocked from claiming otherwise:
 * the wizard says what happens today." MI39:4772's detail claims the outcome
 * "lands in your bell", and no provisioning or invite outcome is sent to the
 * bell — so no console code may draw that clause until one is.
 */
describe("the provisioning run claims nothing the API does not do", () => {
  const dir = path.join(SRC, "modules/institutions")
  const files = readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\.ts$/.test(f))
    .map((f) => path.join("modules/institutions", f))

  it("scans the console's institution module", () => {
    expect(files).toContain(
      path.join("modules/institutions/components/ProvisioningPanel.tsx")
    )
    expect(files).toContain(path.join("modules/institutions/wizardAdmin.ts"))
  })

  it.each(files)("%s draws no bell clause", (rel) => {
    expect(code(rel)).not.toMatch(/in your bell/)
  })

  it("draws no invite-step detail on the progress panel", () => {
    const panel = code("modules/institutions/components/ProvisioningPanel.tsx")

    expect(panel).not.toMatch(/StepDetail|adminEmail/)
  })
})
