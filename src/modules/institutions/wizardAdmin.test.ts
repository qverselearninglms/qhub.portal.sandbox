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
  announcedRunCompletions,
  claimRunCompletion,
  HOST_HINT,
  HOST_LABEL,
  HOST_PLACEHOLDER,
  OFFICIAL_DOMAIN_CAPTION,
  OFFICIAL_DOMAIN_LABEL,
  OFFICIAL_DOMAIN_PLACEHOLDER,
  PRIMARY_ADMIN_INVITE_FAILED,
  PRIMARY_ADMIN_INVITED,
  PROVISIONED_BODY,
  PROVISIONED_DONE,
  PROVISIONED_INVITE_FAILED_BODY,
  provisionedHost,
  provisionedPanelTreatment,
  provisionedPanelVariant,
  provisionedTitle,
  PROVISIONING_QUEUED_TOAST,
  provisioningReadyToast,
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

/**
 * Bundle 64, first bullet: the wizard's success says "A 7-day invitation went
 * to the primary admin — they can't sign in until they set a password from
 * it." and the "can sign in at {domain}" claim is struck.
 */
describe("the done state (bundle 64)", () => {
  // Code points extracted from MI40:3572 by script (scratchpad/b64fe/extract.py).
  it("is MI40:3572's paragraph, code point for code point", () => {
    expect(codePoints(PROVISIONED_BODY)).toEqual([
      84, 104, 101, 32, 116, 101, 110, 97, 110, 116, 32, 105, 115, 32, 108, 105,
      118, 101, 32, 97, 110, 100, 32, 101, 109, 112, 116, 121, 46, 32, 65, 32,
      55, 45, 100, 97, 121, 32, 105, 110, 118, 105, 116, 97, 116, 105, 111, 110,
      32, 119, 101, 110, 116, 32, 116, 111, 32, 116, 104, 101, 32, 112, 114,
      105, 109, 97, 114, 121, 32, 97, 100, 109, 105, 110, 32, 8212, 32, 116,
      104, 101, 121, 32, 99, 97, 110, 39, 116, 32, 115, 105, 103, 110, 32, 105,
      110, 32, 117, 110, 116, 105, 108, 32, 116, 104, 101, 121, 32, 115, 101,
      116, 32, 97, 32, 112, 97, 115, 115, 119, 111, 114, 100, 32, 102, 114, 111,
      109, 32, 105, 116, 46, 32, 78, 111, 116, 104, 105, 110, 103, 32, 101, 108,
      115, 101, 32, 104, 97, 112, 112, 101, 110, 115, 32, 117, 110, 116, 105,
      108, 32, 116, 104, 101, 121, 32, 100, 111, 44, 32, 97, 110, 100, 32, 110,
      111, 98, 111, 100, 121, 32, 97, 116, 32, 81, 72, 117, 98, 32, 99, 97, 110,
      32, 97, 99, 116, 32, 105, 110, 115, 105, 100, 101, 32, 116, 104, 101, 105,
      114, 32, 116, 101, 110, 97, 110, 116, 46,
    ])
  })

  // README40 "Bundle 64 (two sign-in corrections)", first bullet, extracted by
  // script with its line wraps collapsed to one space.
  it("carries the README's sentence verbatim", () => {
    const readme = [
      65, 32, 55, 45, 100, 97, 121, 32, 105, 110, 118, 105, 116, 97, 116, 105,
      111, 110, 32, 119, 101, 110, 116, 32, 116, 111, 32, 116, 104, 101, 32,
      112, 114, 105, 109, 97, 114, 121, 32, 97, 100, 109, 105, 110, 32, 8212,
      32, 116, 104, 101, 121, 32, 99, 97, 110, 39, 116, 32, 115, 105, 103, 110,
      32, 105, 110, 32, 117, 110, 116, 105, 108, 32, 116, 104, 101, 121, 32,
      115, 101, 116, 32, 97, 32, 112, 97, 115, 115, 119, 111, 114, 100, 32, 102,
      114, 111, 109, 32, 105, 116, 46,
    ]

    expect(PROVISIONED_BODY).toContain(String.fromCodePoint(...readme))
    expect(PROVISIONED_BODY).not.toMatch(/can sign in at/)
  })

  it("titles it as MI40:3570 does, and closes with MI40:3573's Done", () => {
    expect(provisionedTitle("University of Lagos")).toBe(
      "University of Lagos is provisioned"
    )
    expect(PROVISIONED_DONE).toBe("Done")
  })
})

describe("provisionedPanelVariant", () => {
  const steps = (inviteKey: string, done = true) => [
    { key: "database_created", label: "Creating the database", done: true },
    { key: inviteKey, label: "Inviting primary admin", done },
    { key: "calendar_seeded", label: "Opening the academic calendar", done },
  ]

  it("is the drawn done state once the run succeeded and the invitation was sent", () => {
    expect(PRIMARY_ADMIN_INVITED).toBe("primary_admin_invited")
    expect(
      provisionedPanelVariant({
        status: "SUCCEEDED",
        steps: steps("primary_admin_invited"),
      })
    ).toBe("invited")
  })

  it("is the email-failed variant when the run succeeded but the mail could not be handed over", () => {
    expect(PRIMARY_ADMIN_INVITE_FAILED).toBe("primary_admin_invite_failed")
    expect(
      provisionedPanelVariant({
        status: "SUCCEEDED",
        steps: steps("primary_admin_invite_failed"),
      })
    ).toBe("inviteFailed")
  })

  it("keeps the plain done rendering for the CLI's admin_created ending", () => {
    expect(
      provisionedPanelVariant({
        status: "SUCCEEDED",
        steps: steps("admin_created"),
      })
    ).toBeNull()
  })

  it("is no done state before the run succeeds, or when it failed", () => {
    for (const status of ["QUEUED", "RUNNING", "PAUSED", "FAILED"]) {
      for (const key of [
        "primary_admin_invited",
        "primary_admin_invite_failed",
      ]) {
        expect(
          provisionedPanelVariant({ status, steps: steps(key) })
        ).toBeNull()
      }
    }
    expect(
      provisionedPanelVariant({
        status: "SUCCEEDED",
        steps: steps("primary_admin_invited", false),
      })
    ).toBeNull()
    expect(
      provisionedPanelVariant({
        status: "SUCCEEDED",
        steps: steps("primary_admin_invite_failed", false),
      })
    ).toBeNull()
    expect(provisionedPanelVariant(undefined)).toBeNull()
  })
})

describe("provisionedPanelTreatment", () => {
  it("paints the invited state as MI40:3567-3572 draws it", () => {
    expect(provisionedPanelTreatment("invited")).toEqual({
      disc: "var(--good-bg)",
      glyph: "var(--accent)",
      body: PROVISIONED_BODY,
    })
  })

  it("paints the email-failed state amber, with ruling 9(b)'s sentence and nothing of the invited claim", () => {
    const failed = provisionedPanelTreatment("inviteFailed")

    expect(failed).toEqual({
      disc: "var(--warn-bg)",
      glyph: "var(--warn)",
      body: PROVISIONED_INVITE_FAILED_BODY,
    })
    expect(failed.body).not.toMatch(/invitation went/)
  })
})

/**
 * README42 "Bundle 65 rulings" 9(a) and 9(b), extracted by script with the
 * line wraps collapsed to one space (scratchpad/b65fe-wiz/extract.py) and
 * compared code point for code point — the em dash U+2014 included.
 */
describe("bundle 65 wizard copy", () => {
  it("queues with ruling 9(a)'s toast, code point for code point", () => {
    expect(codePoints(PROVISIONING_QUEUED_TOAST)).toEqual([
      81, 117, 101, 117, 101, 100, 32, 8212, 32, 112, 114, 111, 118, 105, 115,
      105, 111, 110, 105, 110, 103, 32, 115, 116, 97, 114, 116, 115, 32, 115,
      104, 111, 114, 116, 108, 121,
    ])
  })

  it("keeps the ready toast's title for the completion event", () => {
    expect(codePoints(provisioningReadyToast("University of Lagos"))).toEqual(
      codePoints("University of Lagos is ready")
    )
  })

  it("is ruling 9(b)'s email-failed sentence, code point for code point", () => {
    expect(codePoints(PROVISIONED_INVITE_FAILED_BODY)).toEqual([
      84, 104, 101, 32, 116, 101, 110, 97, 110, 116, 32, 105, 115, 32, 108, 105,
      118, 101, 32, 98, 117, 116, 32, 116, 104, 101, 32, 105, 110, 118, 105,
      116, 97, 116, 105, 111, 110, 32, 101, 109, 97, 105, 108, 32, 102, 97, 105,
      108, 101, 100, 32, 8212, 32, 114, 101, 115, 101, 110, 100, 32, 105, 116,
      32, 102, 114, 111, 109, 32, 116, 104, 101, 32, 100, 114, 97, 119, 101,
      114, 39, 115, 32, 80, 101, 111, 112, 108, 101, 32, 116, 97, 98, 59, 32,
      110, 111, 116, 104, 105, 110, 103, 32, 101, 108, 115, 101, 32, 105, 115,
      32, 108, 111, 115, 116, 46,
    ])
  })
})

describe("claimRunCompletion", () => {
  const running = { status: "RUNNING" }
  const succeeded = { status: "SUCCEEDED" }

  it("claims a run's completion exactly once, however often it is observed", () => {
    const announced = new Set<number>()

    expect(claimRunCompletion(announced, 7, succeeded)).toBe(true)
    // A re-render, StrictMode's second effect, a remount, a second observer.
    expect(claimRunCompletion(announced, 7, succeeded)).toBe(false)
    expect(claimRunCompletion(announced, 7, { ...succeeded })).toBe(false)
    expect(announced).toEqual(new Set([7]))
  })

  it("claims nothing before the run succeeds, and never for a failed run", () => {
    const announced = new Set<number>()

    for (const status of [
      "QUEUED",
      "RUNNING",
      "PAUSED",
      "FAILED",
      "TIMED_OUT",
    ]) {
      expect(claimRunCompletion(announced, 7, { status })).toBe(false)
    }
    expect(claimRunCompletion(announced, 7, undefined)).toBe(false)
    expect(announced.size).toBe(0)

    // Polls that saw it running do not use the claim up.
    expect(claimRunCompletion(announced, 7, running)).toBe(false)
    expect(claimRunCompletion(announced, 7, succeeded)).toBe(true)
  })

  it("keys the claim on the run's tenant id, so another run still gets its own", () => {
    const announced = new Set<number>()

    expect(claimRunCompletion(announced, 7, succeeded)).toBe(true)
    expect(claimRunCompletion(announced, 8, succeeded)).toBe(true)
    expect(claimRunCompletion(announced, 8, succeeded)).toBe(false)
  })

  it("has one page-wide record for every observer to share", () => {
    expect(announcedRunCompletions).toBeInstanceOf(Set)
  })
})

describe("provisionedHost", () => {
  const domain = (d: string, isPrimary: boolean, id = 1) => ({
    id,
    domain: d,
    isPrimary,
    verifiedAt: null,
  })

  it("is the institution's primary host, as the institutions table picks it", () => {
    expect(
      provisionedHost({
        domains: [
          domain("alias.qhub.ng", false, 1),
          domain("unilag.qhub.ng", true, 2),
        ],
      })
    ).toBe("unilag.qhub.ng")
    expect(
      provisionedHost({ domains: [domain("unilag.qhub.ng", false)] })
    ).toBe("unilag.qhub.ng")
  })

  it("is empty with no host, so the line collapses", () => {
    expect(provisionedHost({ domains: [] })).toBe("")
  })
})

describe("the wizard's success says only what is true (bundles 64 and 65)", () => {
  const hook = code("modules/institutions/hooks/use-institution-mutations.ts")
  const panel = code("modules/institutions/components/ProvisioningPanel.tsx")
  const dialog = code(
    "modules/institutions/components/ProvisionInstitutionDialog.tsx"
  )

  it("queues with ruling 9(a)'s toast on the 202, and claims nothing is ready there", () => {
    expect(hook).not.toMatch(/can sign in/)
    expect(hook).not.toMatch(/PROVISIONED_BODY|invitation went/)
    expect(hook).toMatch(
      /onSuccess: \(\) => \{\s*toast\.success\(PROVISIONING_QUEUED_TOAST\)\s*queryClient\.invalidateQueries/
    )
    expect(hook).not.toMatch(/is ready|provisioningReadyToast/)
  })

  it("fires the ready toast only from the completion claim, in an effect", () => {
    expect(panel).toMatch(
      /useEffect\(\(\) => \{\s*if \(claimRunCompletion\(announcedRunCompletions, tenantId, data\)\) \{\s*toast\.success\(provisioningReadyToast\(name\)\)\s*\}\s*\}, \[data, name, tenantId\]\)/
    )
    expect(panel.match(/provisioningReadyToast\(/g)).toHaveLength(1)
    expect(panel.match(/toast\.success\(/g)).toHaveLength(1)
    expect(dialog).not.toMatch(/is ready|provisioningReadyToast|toast/)
  })

  it("draws the done state in the variant the run earned", () => {
    expect(panel).toMatch(
      /const variant = provisionedPanelVariant\(data\)\s*if \(variant !== null\) \{\s*const drawn = provisionedPanelTreatment\(variant\)\s*return \(\s*<div style=\{\{ textAlign: "center", padding: "26px 20px 10px" \}\}>/
    )
    expect(panel).toMatch(/background: drawn\.disc,/)
    expect(panel).toMatch(/style=\{\{ stroke: drawn\.glyph \}\}/)
    expect(panel).toMatch(/\{provisionedTitle\(name\)\}/)
    expect(panel).toMatch(
      /\{domain !== "" && \(\s*<div\s*className="qhub-mono"\s*style=\{\{ fontSize: 13, color: "var\(--accent\)", marginTop: 8 \}\}\s*>\s*\{domain\}/
    )
    expect(panel).toMatch(
      /fontSize: 13\.5,\s*color: "var\(--txt2\)",\s*lineHeight: 1\.6,\s*maxWidth: "52ch",\s*margin: "12px auto 0",\s*\}\}\s*>\s*\{drawn\.body\}/
    )
    expect(panel).not.toMatch(/drawsProvisionedPanel|\{PROVISIONED_BODY\}/)
  })

  it("cites ruling 9(d) where the done panel is drawn, and ships no bell line", () => {
    const raw = readFileSync(
      path.join(SRC, "modules/institutions/components/ProvisioningPanel.tsx"),
      "utf8"
    )

    expect(raw).toMatch(
      /Bundle 65 ruling 9\(d\)[\s\S]*?if \(variant !== null\)/
    )
    expect(panel).not.toMatch(/invitation sent to the primary admin/)
  })

  it("hands the panel the host the POST answered", () => {
    expect(dialog).toMatch(
      /setProvisionedDomain\(provisionedHost\(institution\)\)\s*setProvisioningId\(institution\.id\)/
    )
    expect(dialog).toMatch(/domain=\{provisionedDomain\}/)
  })
})
