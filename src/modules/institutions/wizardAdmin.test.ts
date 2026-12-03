import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"

import { beforeEach, describe, expect, it, vi } from "vitest"

/*
 * The provisioning mutations are exercised at the bottom of this file, which
 * needs three stand-ins. The suite is node-only (vitest.config.ts), so
 * react-query is replaced by an identity useMutation — what is under test is
 * the mutationFn each hook builds, which is the function react-query calls —
 * sonner by silent spies, and the api client by a spy that records the
 * request instead of making it. Nothing else in this file touches any of the
 * three.
 */
const { apiPost } = vi.hoisted(() => ({ apiPost: vi.fn() }))

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}))

vi.mock("@tanstack/react-query", () => ({
  useMutation: (options: unknown) => options,
  useQuery: (options: unknown) => options,
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

vi.mock("@/lib/clients/apiClient", () => ({ default: { post: apiPost } }))

import {
  retryProvisioningPath,
  useProvisionInstitution,
  useRetryProvisioning,
} from "@/modules/institutions/hooks/use-institution-mutations"
import { STAFF_EMAIL_PLACEHOLDER_FALLBACK } from "@/lib/tenant/chrome"
import { INSTITUTION_TYPE_OPTIONS } from "@/modules/institutions/components/onboarding-options"
import { defaultContractFees } from "@/modules/institutions/components/wizardContract"
import {
  provisionInstitutionSchema,
  regulatorSchema,
} from "@/modules/institutions/schemas"
import { REGULATOR_OPTIONS } from "@/modules/institutions/components/onboarding-options"
import {
  ALWAYS_ON_SECTIONS,
  HIDEABLE_SECTIONS,
  SECTION_ORDER,
  SECTION_TYPES,
  THEMES,
} from "@/modules/platform-websites/types"
import type { ProvisionInstitutionPayload } from "@/modules/institutions/types"
import {
  ADMIN_EMAIL_CAPTION,
  ADMIN_EMAIL_LABEL,
  ADMIN_EMAIL_PLACEHOLDER,
  deriveShortName,
  SHORT_NAME_CONFIRMED_PILL,
  SHORT_NAME_EMPTY,
  SHORT_NAME_LABEL,
  SHORT_NAME_EXAMPLE,
  SHORT_NAME_PLACEHOLDER,
  SHORT_NAME_SHAPE,
  SHORT_NAME_SUGGESTED_PILL,
  SHORT_NAME_SUGGESTION_HELP,
  SHORT_NAME_UNCONFIRMED,
  shortNameHelp,
  shortNameState,
  shortNameUseLabel,
  SITE_BLOCK_LABEL,
  SITE_BLOCK_NOTE,
  SITE_LOCKED_SECTIONS_REST,
  SITE_LOCKED_SECTIONS_STRONG,
  SITE_MIN_SECTIONS,
  SITE_TEMPLATE_CAPTION,
  SITE_THEME_LABEL,
  siteHidingWouldEmptyThePage,
  siteReviewValue,
  siteSectionsLabel,
  typedShortName,
  ADMIN_NAME_LABEL,
  ADMIN_NAME_PLACEHOLDER,
  adminEmailPlaceholder,
  announcedRunCompletions,
  claimRunCompletion,
  COURSES_NOTE,
  customHostDefault,
  DEFAULT_LEVELS,
  DEFAULT_ROLL_METHOD,
  DOMAIN_INVALID,
  HOST_HINT_SEED_SLUG,
  HOST_LABEL,
  HOST_PLACEHOLDER,
  hostHint,
  LEVEL_OPTIONS,
  LEVELS_LABEL,
  levelsNote,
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
  ROLL_METHOD_CARDS,
  ROLL_METHOD_LABEL,
  ROLL_METHOD_NOTE,
  rollMethodLabel,
  WIZARD_STEP_FIELDS,
  categoriesAfterTypeChange,
  WIZARD_STEPS,
} from "@/modules/institutions/wizardAdmin"

const codePoints = (s: string | null) =>
  s === null ? null : [...s].map((c) => c.codePointAt(0))

/** A wizard that has been filled in, as the form holds it. */
const filled = (
  overrides: Record<string, unknown> = {}
): Record<string, unknown> => ({
  name: "University of Lagos",
  // Required since B105 §A1. UNILAG and not the derived UNL: the point of the
  // field is that the school's own abbreviation is not derivable.
  shortName: "UNILAG",
  slug: "unilag",
  domain: "unilag.qhub.localhost",
  plan: "",
  // B160 §6, required since the chips landed on step 2. UNIVERSITY because
  // this fixture's categories are DEGREE's, and B161 §3's matrix has to agree
  // with them — a POLYTECHNIC here would make the fixture itself describe a
  // school that cannot run what it declares.
  institutionType: "UNIVERSITY",
  programCategories: ["DEGREE"],
  awardTypes: ["DEGREE_CERTIFICATE", "TRANSCRIPT"],
  regulator: "NUC",
  calendarUnit: "SEMESTER",
  periodsPerSession: 2,
  levels: ["100L", "200L", "300L", "400L"],
  rollMethod: "CSV",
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
  // The wizard's own website defaults (B137 §1): B114's reference look with
  // every section shown, which is the site the seeder would have made anyway.
  siteTheme: "harmattan",
  siteHiddenSections: [],
  adminName: "R. Osei",
  adminEmail: "registrar@unilag.edu.ng",
  // Step 4's answers as the step opens them (B140 §4): every fee switched
  // off and unpriced, on the canvas's own default arrangement.
  contractFees: defaultContractFees(),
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
   * Bundle 67 ruling 36 (README:1531-1534), over D-15: the host input IS the
   * custom-host field, so it carries the Review row's own label (MI:8132) and
   * defaults to lms.{officialDomain}; the placeholder is the drawn "lms." over
   * this surface's seed school.
   */
  it("carries the Review row's label for the host it records (B67-36)", () => {
    expect(codePoints(HOST_LABEL)).toEqual(codePoints("Custom domain"))
    expect(codePoints(HOST_PLACEHOLDER)).toEqual(
      codePoints("lms.unilag.edu.ng")
    )
  })

  /**
   * The ruled helper, code point for code point — the em dash U+2014 and the
   * closing full stop included — with `{slug}` resolved to the instant host
   * of the slug the operator has typed.
   */
  it("lifts the host helper ruling 36 writes (README:1531-1534)", () => {
    expect(codePoints(hostHint("unilag"))).toEqual(
      codePoints(
        "Where staff and students sign in. Your IT points this CNAME later — until then the school runs on unilag.qhub.qverselearning.org."
      )
    )
    expect(hostHint("unilag")).toContain("—")

    // The slug the operator is typing, mapped the one way both sides map it.
    expect(hostHint("fed_poly")).toContain("fed-poly.qhub.qverselearning.org.")
    expect(hostHint("  UNILAG  ")).toContain("unilag.qhub.qverselearning.org.")

    // Nothing typed yet — and nothing that maps to a hostname label — falls
    // back to the seed slug the slug field's own placeholder shows, never to
    // a bare ".qhub.qverselearning.org" naming a host that does not exist.
    for (const empty of ["", "   ", "___", null, undefined]) {
      expect(codePoints(hostHint(empty))).toEqual(
        codePoints(hostHint(HOST_HINT_SEED_SLUG))
      )
      expect(hostHint(empty)).not.toContain(" .qhub")
    }
  })

  /**
   * The stand-in sentence the field shipped with is struck by the ruling, so
   * it is gone from the module rather than left beside the ruled helper for a
   * caller to reach for.
   */
  it("strikes the hint the input shipped with", () => {
    const source = readFileSync(
      path.join(SRC, "modules/institutions/wizardAdmin.ts"),
      "utf8"
    )

    expect(source).not.toContain("The address students and staff will use.")
    expect(source).not.toMatch(/export const HOST_HINT =/)
  })

  /**
   * The fallback and the slug field's placeholder are one seed school: the
   * helper would otherwise name an address the field beside it does not offer.
   */
  it("falls back to the slug field's own placeholder", () => {
    expect(HOST_HINT_SEED_SLUG).toBe("unilag")
    expect(
      code("modules/institutions/components/ProvisionInstitutionDialog.tsx")
    ).toContain(`placeholder="${HOST_HINT_SEED_SLUG}"`)
  })

  it("offers lms.{officialDomain} as the host, and nothing without one", () => {
    expect(customHostDefault("unilag.edu.ng")).toBe("lms.unilag.edu.ng")
    // The API stores the rule trimmed and lowercased; the offer follows it.
    expect(customHostDefault("  UNILAG.EDU.NG  ")).toBe("lms.unilag.edu.ng")
    // No official domain yet means no host to offer — the canvas's
    // "school.edu.ng" is a demo fixture, and this field is recorded.
    expect(customHostDefault("")).toBe("")
    expect(customHostDefault("   ")).toBe("")
    expect(customHostDefault(null)).toBe("")
    expect(customHostDefault(undefined)).toBe("")
  })
})

describe("the steps", () => {
  /**
   * B140 §1's four collecting steps, in §1's order and §1's words. Review is
   * the fifth and is added by the dialog, which is what makes one list serve
   * the bar, the footer and the field groups at once.
   */
  it("is B140 §1's four collecting steps, with Fees & contract fourth", () => {
    expect([...WIZARD_STEPS]).toEqual([
      "Identity & admin",
      "Academics",
      "Platform & website",
      "Fees & contract",
    ])
    expect(WIZARD_STEP_FIELDS).toHaveLength(WIZARD_STEPS.length)
    expect([...WIZARD_STEP_FIELDS[3]]).toEqual(["contractFees"])
  })

  /**
   * §2 · THE ADMINISTRATOR IS VALIDATED WHERE THE DOMAIN IS TYPED.
   *
   * It had a step of its own, and §2 moved it: "the admin's email must be on
   * the institution's official domain, and that domain is entered in step 1.
   * With both on one screen, the email can be checked as it's typed. Split
   * across steps, a mismatch only surfaces at Review." The pairing is the
   * point, so it is the pairing this asserts.
   */
  it("checks the primary admin on the same step as the domain their address is held to", () => {
    expect(WIZARD_STEP_FIELDS[0]).toContain("adminEmail")
    expect(WIZARD_STEP_FIELDS[0]).toContain("adminName")
    expect(WIZARD_STEP_FIELDS[0]).toContain("staffEmailDomain")
  })

  /**
   * §3 · BRANDING IS VALIDATED WITH THE PLATFORM, for the same reason: it IS
   * the website's theme and sections, so there is one step on which how the
   * school looks is decided.
   */
  it("checks the website block on the platform step", () => {
    expect(WIZARD_STEP_FIELDS[2]).toContain("siteTheme")
    expect(WIZARD_STEP_FIELDS[2]).toContain("siteHiddenSections")
    expect(WIZARD_STEP_FIELDS[2]).toContain("branding")
    expect(WIZARD_STEP_FIELDS[2]).toContain("dbHost")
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

  /**
   * INVERTED ON 2026-12-03 — D12 IS WITHDRAWN.
   *
   * This test asserted the opposite: that `r.osei@gmail.com` drew B140 §2's
   * "Use an address on unilag.edu.ng — admin accounts must use the school's
   * domain." under the email field, and nowhere else. The product owner
   * withdrew the ruling, in their own words — a staff address "must not be
   * custom mail" — so the sentence, `adminEmailRefusal` and the superRefine
   * that added the issue are all deleted.
   *
   * ASSERTED THROUGH THE SCHEMA AND NOT AS AN ABSENT EXPORT, because the
   * schema is what the wizard actually runs: if the comparison came back by
   * any route, the form would refuse a personal address again and this would
   * fail. The parse must SUCCEED — not merely leave `adminEmail` clean — so
   * that a sentence relocated to another field cannot pass either.
   */
  it("accepts an address off the official domain now that D12 is withdrawn", () => {
    for (const adminEmail of [
      "r.osei@gmail.com",
      "r.osei@mail.unilag.edu.ng",
      "R.Osei@UNILAG.EDU.NG",
    ]) {
      const parsed = provisionInstitutionSchema.safeParse(
        filled({ adminEmail })
      )

      expect(
        parsed.success ? [] : parsed.error.issues.map((i) => i.path.join("."))
      ).toEqual([])
      expect(parsed.success).toBe(true)
    }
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

/**
 * THE GUARD D12'S REVERSAL MOVED, rather than deleted.
 *
 * `adminEmailRefusal` stood here with six cases: on-domain whatever the case,
 * B140 §2's sentence for another domain, exact-not-suffix, the LAST "@" as
 * `StaffEmailRule::domainOf` reads it, and silence until there was an address
 * and a rule. All six are gone with the ruling.
 *
 * BUT THAT COMPARISON WAS ALSO THE ONLY GUARD ON THE SHAPE OF THE STORED
 * RULE, which is the part that would have gone unnoticed. A value was
 * reachable only if it exactly equalled the domain part of an address that
 * had already passed an `email` check, so `unilag`, `unilag.` and
 * `dean@unilag.edu.ng` were unreachable by construction. With the comparison
 * deleted the operator can type any of them, and a rule that matches no
 * address silently stops `StaffEmailRule::isOnDomain()` — the alumni claim's
 * email step — recognising a school address at all. A refusal that goes quiet
 * is worse than one that fires.
 *
 * SO THE SHAPE RULE MOVES TO THE FIELD IT BELONGS TO, in the words the PATCH
 * verb has always used for the same column: `TenantController::DOMAIN_INVALID`
 * (canonical in `StaffEmailRule` since the reversal), which the Custom domain
 * card in the drawer already draws. Nothing new is composed here —
 * `ProvisionTenantRequest` gained the same regex, the same sentence and the
 * same `max:190`, so the wizard and the API refuse the same set.
 */
describe("the official-domain shape rule", () => {
  it("refuses a domain that is not one, in the console's own words", () => {
    for (const typed of [
      "unilag",
      "unilag.",
      ".unilag.edu.ng",
      "dean@unilag.edu.ng",
      "unilag edu ng",
      "-unilag.edu.ng",
      "unilag..edu.ng",
    ]) {
      expect(
        issuesAt(filled({ staffEmailDomain: typed }), "staffEmailDomain")
      ).toEqual([DOMAIN_INVALID])
    }
  })

  /*
   * THE SENTENCE IS THE API'S, NOT A SECOND COPY. Four words, drawn as four
   * words: the decision of record does not pad this state into a sentence,
   * and the controller's own docblock gives the reason it must not be
   * reworded per boundary — "A message reworded here is a message that
   * reaches the operator reworded."
   */
  it("says it in the API's four words", () => {
    expect(codePoints(DOMAIN_INVALID)).toEqual(codePoints("must contain a dot"))
  })

  it("accepts the domains the estate already stores, whatever their case", () => {
    for (const typed of [
      "unilag.edu.ng",
      " UNILAG.EDU.NG ",
      "lasu.edu.ng",
      "students.unilag.edu.ng",
      "my-school.edu.ng",
      "qhub.africa",
    ]) {
      expect(
        issuesAt(filled({ staffEmailDomain: typed }), "staffEmailDomain")
      ).toEqual([])
    }
  })

  /*
   * `max:190` IS THE API'S, AND IT IS REACHED BEFORE THE COLUMN IS. The
   * column is `string(255)`; 190 is what `ProvisionTenantRequest` and the
   * PATCH verb both hold, so a value this form accepts cannot be refused for
   * length by the API or truncated by MySQL.
   */
  it("holds the API's length limit, in the API's sentence", () => {
    const long = `${"a".repeat(190)}.edu.ng`

    expect(long.length).toBeGreaterThan(190)
    expect(
      issuesAt(filled({ staffEmailDomain: long }), "staffEmailDomain")
    ).toEqual(["A staff email domain is at most 190 characters."])
    expect(
      issuesAt(
        filled({ staffEmailDomain: `${"a".repeat(186)}.ng` }),
        "staffEmailDomain"
      )
    ).toEqual([])
  })
})

describe("adminEmailPlaceholder (the domain is a hint now, and only that)", () => {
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

  it("draws the host input as the custom-domain field ruling 36 names", () => {
    expect(dialog).toMatch(
      /label=\{HOST_LABEL\}\s*hint=\{hostHint\(slugValue\)\}\s*error=\{errors\.domain\?\.message\}/
    )
    // The helper resolves against the slug field the step already watches, so
    // it names the address the operator is actually provisioning.
    expect(dialog).toMatch(
      /const slugValue = useWatch\(\{ control: form\.control, name: "slug" \}\)/
    )
    expect(dialog).toMatch(
      /register\("domain",\s*\{\s*onChange: \(\) => setDomainTouched\(true\),\s*\}\)\}\s*placeholder=\{HOST_PLACEHOLDER\}/
    )
    // The default follows the official domain until the operator edits it.
    expect(dialog).toMatch(
      /if \(domainTouched\) return\s*const suggestion = customHostDefault\(officialDomain\)/
    )
    expect(dialog).toMatch(/form\.setValue\("domain", suggestion/)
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
 *
 * 9(b)'s sentence is no longer a verbatim lift: bundle 67 ruling 37
 * (README:1535-1538) built the control it points at and corrected the phrase
 * to point there, so the last two cases below hold the CORRECTED sentence.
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

  /**
   * 9(b)'s sentence with ruling 37's correction applied (README:1535-1538):
   * the location clause now points at the drawer's Overview, where the
   * invitation row actually is, and every other word of it stands.
   *
   * Asserted code point for code point like the two above — the em dash U+2014
   * and the straight apostrophe U+0027 are what a paste or a smart-quotes pass
   * silently replaces — and then in the three properties the correction has to
   * hold: the tab that has no such control is gone, the tab that has it is
   * named, and bundle 65's closing clause survived the edit.
   */
  it("points at the drawer's Overview, code point for code point", () => {
    expect(codePoints(PROVISIONED_INVITE_FAILED_BODY)).toEqual([
      84, 104, 101, 32, 116, 101, 110, 97, 110, 116, 32, 105, 115, 32, 108, 105,
      118, 101, 32, 98, 117, 116, 32, 116, 104, 101, 32, 105, 110, 118, 105,
      116, 97, 116, 105, 111, 110, 32, 101, 109, 97, 105, 108, 32, 102, 97, 105,
      108, 101, 100, 32, 8212, 32, 114, 101, 115, 101, 110, 100, 32, 105, 116,
      32, 102, 114, 111, 109, 32, 116, 104, 101, 32, 100, 114, 97, 119, 101,
      114, 39, 115, 32, 79, 118, 101, 114, 118, 105, 101, 119, 59, 32, 110, 111,
      116, 104, 105, 110, 103, 32, 101, 108, 115, 101, 32, 105, 115, 32, 108,
      111, 115, 116, 46,
    ])
  })

  it("stops sending the operator to a tab that never had the control", () => {
    expect(PROVISIONED_INVITE_FAILED_BODY).not.toContain("People tab")
    expect(PROVISIONED_INVITE_FAILED_BODY).toContain("Overview")
    expect(
      PROVISIONED_INVITE_FAILED_BODY.endsWith("nothing else is lost.")
    ).toBe(true)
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
    // Still the POST's own answer, now behind Q13's switch: with
    // `instant_enabled` off — the default — this is `provisionedHost()` and
    // nothing else, and a slug with no hostname label falls back to it too.
    // The switch itself is pinned in WizardReview.test.ts.
    expect(dialog).toMatch(
      /setProvisionedDomain\(\s*\(INSTANT_ENABLED \? instantHost\(institution\.slug\) : ""\) \|\|\s*provisionedHost\(institution\)\s*\)\s*setProvisioningId\(institution\.id\)/
    )
    expect(dialog).toMatch(/domain=\{provisionedDomain\}/)
  })
})

/**
 * MI-044-26 and G02 — the Levels (groups) chips on the Academic profile step
 * and the student-onboarding chooser on Infrastructure.
 *
 * Copy is compared code point for code point against the canvas, as the rest
 * of this suite is: the em dash U+2014 and the middle dot U+00B7 do not
 * survive a retype, and both appear in nearly every string below.
 */
describe("Levels (groups) — the drawn chips (MI-044-26)", () => {
  it("lifts the label (MI:3641) and the count line (MI:8116)", () => {
    expect(codePoints(LEVELS_LABEL)).toEqual(
      codePoints("Levels (groups) — how their students are grouped")
    )
    expect(codePoints(levelsNote(4))).toEqual(
      codePoints(
        "4 selected · media, announcements and cohort reports target these groups"
      )
    )
    expect(levelsNote(0)).toMatch(/^0 selected · /)
  })

  it("draws the seven chips in their drawn order (MI:8112-8115)", () => {
    expect([...LEVEL_OPTIONS]).toEqual([
      "100L",
      "200L",
      "300L",
      "400L",
      "Year 5",
      "Year 6",
      "Postgraduate",
    ])
  })

  /** MI:4703 seeds 100L–400L; README:166-167 calls it "Year 1–4 preselected". */
  it("opens with Year 1–4 picked", () => {
    expect([...DEFAULT_LEVELS]).toEqual(["100L", "200L", "300L", "400L"])
  })

  /**
   * D-07: Academics carries bundle 63 #7, "The catalogue fills from a bulk
   * import — nothing is typed in by hand." The canvas's SIS-sync clause
   * (MI:3651) is what Q26 purged, so it must not survive anywhere in the note.
   */
  it("carries bundle 63 #7 and no SIS claim (D-07)", () => {
    expect(COURSES_NOTE).toContain(
      "The catalogue fills from a bulk import — nothing is typed in by hand."
    )
    expect(COURSES_NOTE).not.toMatch(/SIS/)
    expect(COURSES_NOTE).not.toContain("arrives from")
    // The drawn framing around the replaced clause is untouched.
    expect(COURSES_NOTE.startsWith("Courses are not created here")).toBe(true)
    expect(
      COURSES_NOTE.endsWith(
        "This step only sets the structures courses hang from: programs and levels."
      )
    ).toBe(true)
  })

  it("validates the levels on the Academic profile step, where they are picked", () => {
    expect(WIZARD_STEP_FIELDS[1]).toContain("levels")
    expect(WIZARD_STEP_FIELDS[2]).not.toContain("levels")
  })

  it("accepts only the API's allow-list, and never an empty answer", () => {
    expect(provisionInstitutionSchema.safeParse(filled()).success).toBe(true)
    expect(
      provisionInstitutionSchema.safeParse(
        filled({ levels: [...LEVEL_OPTIONS] })
      ).success
    ).toBe(true)
    expect(issuesAt(filled({ levels: [] }), "levels")).toEqual([
      "Select at least one level",
    ])
    // "Year 1" is how the README names the chip; "100L" is what the API takes.
    expect(
      provisionInstitutionSchema.safeParse(filled({ levels: ["Year 1"] }))
        .success
    ).toBe(false)
    expect(
      provisionInstitutionSchema.safeParse(filled({ levels: ["500L"] })).success
    ).toBe(false)
  })
})

describe("Student onboarding — how the roll arrives after go-live (G02)", () => {
  it("lifts the label (MI:3676) and the note under the cards (MI:3685)", () => {
    expect(codePoints(ROLL_METHOD_LABEL)).toEqual(
      codePoints("Student onboarding — how the roll arrives after go-live")
    )
    expect(codePoints(ROLL_METHOD_NOTE)).toEqual(
      codePoints(
        "No student data is collected here — provisioning never waits on the registry. The institution lands in ROLL PENDING with this method pre-armed."
      )
    )
  })

  it("draws the three cards against the values the API stores (MI:8119-8121)", () => {
    expect(ROLL_METHOD_CARDS.map((c) => c.value)).toEqual([
      "CSV",
      "QHUB_API",
      "SCHOOL_SIS",
    ])
    // The same pairing Tenant::ROLL_METHOD_LABELS holds on the API side.
    expect(ROLL_METHOD_CARDS.map((c) => codePoints(c.label))).toEqual([
      codePoints("Excel / CSV upload"),
      codePoints("QHub-provided API"),
      codePoints("School's own API / SIS"),
    ])
    expect(codePoints(rollMethodLabel("QHUB_API"))).toEqual(
      codePoints("QHub-provided API")
    )
  })

  it("lifts the card subs (MI:8119-8121)", () => {
    expect(codePoints(ROLL_METHOD_CARDS[0].sub)).toEqual(
      codePoints(
        "The REGISTRY owns the import, on their portal's Students screen; this console runs the same flow on their behalf when asked — their primary admin is notified with the run ref and counts."
      )
    )
    expect(codePoints(ROLL_METHOD_CARDS[1].sub)).toEqual(
      codePoints(
        "We issue keys; their IT pushes students to our enrolment endpoint as they register."
      )
    )
  })

  /**
   * MI:8121's sub ends "— pairs with the connector above", pointing at the
   * canvas's "Student information system" chooser. Production does not draw
   * one (Q26 purged the SIS survivals and nothing builds it), so the clause is
   * withheld rather than sending an operator to look for a missing control.
   */
  it("withholds the clause that points at a control production does not draw", () => {
    expect(codePoints(ROLL_METHOD_CARDS[2].sub)).toEqual(
      codePoints("We pull from their SIS on a schedule.")
    )
    expect(ROLL_METHOD_CARDS[2].sub).not.toContain("connector above")
  })

  /**
   * MI:4703 seeds `roll: "Excel / CSV upload"`, MI:8136's Review row falls
   * back to it, and TenantProvisioningService defaults an absent method to
   * Tenant::ROLL_METHOD_CSV — so the picked card is what gets stored.
   */
  it("opens on Excel / CSV upload, which is also what the API defaults to", () => {
    expect(DEFAULT_ROLL_METHOD).toBe("CSV")
    expect(rollMethodLabel(DEFAULT_ROLL_METHOD)).toBe("Excel / CSV upload")
  })

  it("validates the method on the Infrastructure step, where it is picked", () => {
    expect(WIZARD_STEP_FIELDS[2]).toContain("rollMethod")
    expect(WIZARD_STEP_FIELDS[1]).not.toContain("rollMethod")
  })

  it("accepts only the three stored values", () => {
    for (const method of ["CSV", "QHUB_API", "SCHOOL_SIS"]) {
      expect(
        provisionInstitutionSchema.safeParse(filled({ rollMethod: method }))
          .success
      ).toBe(true)
    }
    // The card TITLE is not the stored value.
    expect(
      provisionInstitutionSchema.safeParse(
        filled({ rollMethod: "Excel / CSV upload" })
      ).success
    ).toBe(false)
    expect(
      provisionInstitutionSchema.safeParse(filled({ rollMethod: undefined }))
        .success
    ).toBe(false)
  })
})

/** The slice's named test: both answers reach the wire. */
describe("the wizard's step payload", () => {
  it("sends the levels and the method the operator picked", () => {
    const wire = JSON.parse(
      JSON.stringify(
        provisionPayload(
          provisionInstitutionSchema.parse(
            filled({
              levels: ["100L", "200L", "Postgraduate"],
              rollMethod: "SCHOOL_SIS",
            })
          ) as ProvisionInstitutionPayload
        )
      )
    ) as Record<string, unknown>

    expect(wire.levels).toEqual(["100L", "200L", "Postgraduate"])
    expect(wire.rollMethod).toBe("SCHOOL_SIS")
  })

  it("sends the defaults when the operator changes nothing", () => {
    const body = provisionPayload(
      provisionInstitutionSchema.parse(
        filled({ levels: [...DEFAULT_LEVELS], rollMethod: DEFAULT_ROLL_METHOD })
      ) as ProvisionInstitutionPayload
    )

    expect(body.levels).toEqual(["100L", "200L", "300L", "400L"])
    expect(body.rollMethod).toBe("CSV")
  })
})

describe("the two answers, as the dialog draws them", () => {
  const dialog = code(
    "modules/institutions/components/ProvisionInstitutionDialog.tsx"
  )

  it("opens the form on the drawn defaults", () => {
    expect(dialog).toMatch(/levels: \[\.\.\.DEFAULT_LEVELS\],/)
    expect(dialog).toMatch(/rollMethod: DEFAULT_ROLL_METHOD,/)
  })

  it("draws the levels chips with the drawn label, count line and note", () => {
    expect(dialog).toMatch(/name="levels"/)
    expect(dialog).toMatch(
      /label=\{LEVELS_LABEL\}\s*hint=\{levelsNote\(\(field\.value \?\? \[\]\)\.length\)\}\s*error=\{errors\.levels\?\.message\}/
    )
    expect(dialog).toMatch(/options=\{LEVEL_OPTIONS\.map\(/)
    expect(dialog).toMatch(/\{COURSES_NOTE\}/)
  })

  it("draws the three method cards with the drawn label and note", () => {
    expect(dialog).toMatch(/name="rollMethod"/)
    expect(dialog).toMatch(
      /label=\{ROLL_METHOD_LABEL\}\s*hint=\{ROLL_METHOD_NOTE\}\s*error=\{errors\.rollMethod\?\.message\}/
    )
    expect(dialog).toMatch(/cards=\{ROLL_METHOD_CARDS\}/)
  })

  /** No retyped copy: every sentence comes from the module beside this test. */
  it("retypes none of the drawn copy", () => {
    expect(dialog).not.toMatch(/Levels \(groups\)/)
    expect(dialog).not.toMatch(/Student onboarding/)
    expect(dialog).not.toMatch(/Courses are not created here/)
    expect(dialog).not.toMatch(/ROLL PENDING/)
    expect(dialog).not.toMatch(/connector above/)
  })
})

/*
 * Not a render: useMutation is mocked at the top of this file, so each call
 * below reads back the options the hook builds rather than mounting anything.
 */
/* eslint-disable react-hooks/rules-of-hooks */

type Mutation<TVars> = { mutationFn: (vars: TVars) => Promise<unknown> }

const retrying = (tenantId: number) =>
  useRetryProvisioning(tenantId) as unknown as Mutation<void>

const registering = () =>
  useProvisionInstitution() as unknown as Mutation<ProvisionInstitutionPayload>

/**
 * "Retry as-is" (MI:3555), as a request.
 *
 * The thing worth pinning is not that a button exists — it did before — but
 * WHERE it posts. It used to go back through the register endpoint with the
 * wizard's answers, which could never succeed: a FAILED build keeps the
 * tenant row (ARCHIVED) and the tenant_domains row created with it, and both
 * unique rules on that endpoint are unscoped, so the same slug and the same
 * domain 422'd every time. The retry endpoint names the tenant instead and
 * carries no answers at all — the run already has them.
 */
describe("Retry as-is, as a request", () => {
  beforeEach(() => {
    apiPost.mockReset()
    apiPost.mockResolvedValue({ data: { status: "QUEUED" } })
  })

  it("names the retry endpoint with the failed run's tenant id", () => {
    expect(retryProvisioningPath(42)).toBe(
      "/platform/tenants/42/provisioning/retry"
    )
    expect(retryProvisioningPath(7)).toBe(
      "/platform/tenants/7/provisioning/retry"
    )
  })

  it("posts the retry to that path, for the tenant the panel is watching", async () => {
    await retrying(42).mutationFn()

    expect(apiPost).toHaveBeenCalledTimes(1)
    expect(apiPost.mock.calls[0]?.[0]).toBe(
      "/platform/tenants/42/provisioning/retry"
    )
    // The register endpoint, which this must never be.
    expect(apiPost.mock.calls[0]?.[0]).not.toBe("/platform/tenants")
  })

  it("sends no slug and no domain — no body at all", async () => {
    await retrying(42).mutationFn()

    expect(apiPost.mock.calls[0]?.[1]).toBeUndefined()
    // Names as well as values: a future body shaped like the wizard's answers
    // would be the same defect wearing different field names.
    const sent = JSON.stringify(apiPost.mock.calls[0])
    expect(sent).not.toMatch(/slug/i)
    expect(sent).not.toMatch(/domain/i)
    expect(sent).not.toMatch(/unilag/i)
    expect(sent).not.toMatch(/adminEmail|staffEmailDomain|programCategories/)
  })

  it("carries the platform token, like every other call on this surface", async () => {
    await retrying(42).mutationFn()

    expect(apiPost.mock.calls[0]?.[2]).toEqual({ access_token: true })
  })

  it("unwraps the run the API answers with", async () => {
    apiPost.mockResolvedValue({ data: { status: "RUNNING", percent: 11 } })

    await expect(retrying(42).mutationFn()).resolves.toEqual({
      status: "RUNNING",
      percent: 11,
    })
  })

  /** The other half: the register path is untouched and still sends them. */
  it("leaves the register path posting the wizard's answers", async () => {
    const payload = provisionInstitutionSchema.parse(
      filled()
    ) as ProvisionInstitutionPayload

    await registering().mutationFn(payload)

    expect(apiPost).toHaveBeenCalledTimes(1)
    expect(apiPost.mock.calls[0]?.[0]).toBe("/platform/tenants")

    const body = apiPost.mock.calls[0]?.[1] as ProvisionInstitutionPayload
    expect(body.slug).toBe("unilag")
    expect(body.domain).toBe("unilag.qhub.localhost")
  })
})

/**
 * ===================================================================
 * THE SHORT NAME — B105 §A1's required onboarding field (MI39:4011-4016)
 * ===================================================================
 * The whole mechanism is that a PREFILL DOES NOT COUNT. "Kaduna State
 * University" derives to KSU; the institution is KASU; no rule reaches one
 * from the other. So the field has four states and three of them are
 * indistinguishable from the rendered markup alone — a suggestion, a
 * confirmed suggestion and a typed value all draw a value in a box — which
 * is why `shortNameState` is pure and pinned here rather than asserted
 * through the dialog.
 */
describe("the short name's four drawn states", () => {
  const state = (over: Partial<Parameters<typeof shortNameState>[0]> = {}) =>
    shortNameState({
      name: "Kaduna State University",
      typed: "",
      touched: false,
      confirmed: false,
      tried: false,
      ...over,
    })

  it("shows the derived initials as a SUGGESTION, and says they may be wrong", () => {
    const first = state()

    // KSU, which is the wrong name for this school. The field shows it anyway,
    // with the warn pill, because an operator who knows the school is the only
    // one who can say so.
    expect(first.value).toBe("KSU")
    expect(first.suggested).toBe(true)
    expect(first.confirmed).toBe(false)
    expect(first.help).toContain(SHORT_NAME_SUGGESTION_HELP)
  })

  /**
   * THE CASE THE WHOLE FIELD EXISTS FOR. A suggestion is a valid string, so
   * nothing about its shape can stop it — only the fact that nobody looked
   * at it. Continue must refuse, and the refusal must be the nudge rather
   * than a shape complaint.
   */
  it("blocks Continue while the value is only a suggestion", () => {
    const pressed = state({ tried: true })

    expect(pressed.blocksContinue).toBe(true)
    expect(pressed.error).toBe(SHORT_NAME_UNCONFIRMED)
    expect(pressed.showError).toBe(true)
  })

  /**
   * AND IT DOES NOT PAINT THE BORDER RED (MI39:8879's `wizShortBrd` reads
   * `err`, not `errS`). Asserted separately from the sentence above because
   * the two come from different variables in the canvas and collapsing them
   * is the obvious simplification: an unconfirmed suggestion is a question,
   * not a mistake, and drawing it as a mistake tells an operator their
   * school's name is wrong when it may be exactly right.
   */
  it("does not mark an unconfirmed suggestion invalid", () => {
    expect(state({ tried: true }).invalid).toBe(false)
  })

  it("counts once the operator presses Use KSU", () => {
    const used = state({ confirmed: true, tried: true })

    expect(used.value).toBe("KSU")
    expect(used.suggested).toBe(false)
    expect(used.confirmed).toBe(true)
    expect(used.blocksContinue).toBe(false)
    expect(used.error).toBe("")
    // The help drops the KASU/KSU line once the question is settled.
    expect(used.help).not.toContain(SHORT_NAME_SUGGESTION_HELP)
  })

  it("counts once the operator types their own, and shows it", () => {
    const typed = state({ typed: "KASU", touched: true })

    expect(typed.value).toBe("KASU")
    expect(typed.suggested).toBe(false)
    expect(typed.confirmed).toBe(true)
    expect(typed.blocksContinue).toBe(false)
  })

  /**
   * A TYPED VALUE WINS OVER THE SUGGESTION, which is the half that makes the
   * dialog's name-watching effect safe: the suggestion follows the
   * institution name on every keystroke, and must stop the moment the
   * operator takes the field over.
   */
  it("keeps the typed value when the institution name changes under it", () => {
    expect(
      state({ name: "Bayero University Kano", typed: "KASU", touched: true })
        .value
    ).toBe("KASU")
  })

  it("refuses an empty field in §A1's words, once the operator has pressed Continue", () => {
    const empty = state({ name: "", tried: true })

    expect(empty.value).toBe("")
    expect(empty.error).toBe(SHORT_NAME_EMPTY)
    expect(empty.invalid).toBe(true)
    expect(empty.blocksContinue).toBe(true)
    /*
     * The example segment falls back to B140 §5's school, so the help line
     * still reads as a reference somebody could quote.
     *
     * THE EXAMPLE AND NOT THE PLACEHOLDER, which is the pair §5 forced apart:
     * the placeholder carries an "e.g." so it cannot read as a value already
     * entered, and "RS-e.g. UNILAG-202610" is what reusing it here produced.
     */
    expect(empty.example).toBe(SHORT_NAME_EXAMPLE)
    expect(empty.example).not.toBe(SHORT_NAME_PLACEHOLDER)
  })

  it("refuses a mis-shaped one in §A1's words", () => {
    const hyphen = state({ typed: "KA-SU", touched: true })

    expect(hyphen.error).toBe(SHORT_NAME_SHAPE)
    expect(hyphen.invalid).toBe(true)
    expect(hyphen.blocksContinue).toBe(true)
  })

  /**
   * SAYS NOTHING BEFORE THE OPERATOR HAS DONE EITHER THING. A field that
   * opened red would refuse a school nobody had started typing yet.
   */
  it("stays quiet until the field is touched or Continue is pressed", () => {
    const fresh = state({ name: "" })

    expect(fresh.error).toBe(SHORT_NAME_EMPTY)
    expect(fresh.showError).toBe(false)
    expect(fresh.invalid).toBe(false)
  })

  it("upper-cases and strips space as the operator types, and leaves punctuation to be refused", () => {
    expect(typedShortName(" kasu ")).toBe("KASU")
    expect(typedShortName("ka su")).toBe("KASU")
    // NOT repaired: a silently-stripped hyphen is a short name the operator
    // never typed, on a value that locks once a statement is issued.
    expect(typedShortName("ka-su")).toBe("KA-SU")
  })

  it("derives word-initial capitals, capped at twenty", () => {
    expect(deriveShortName("University of Lagos")).toBe("UL")
    expect(deriveShortName("Kaduna State University")).toBe("KSU")
    expect(deriveShortName("")).toBe("")
    expect(deriveShortName("A B C D E F G H I J K L M N O P Q R S T U V")).toBe(
      "ABCDEFGHIJKLMNOPQRST"
    )
  })
})

describe("the short name's drawn copy (MI39:4011-4016)", () => {
  it("is the canvas's, code point for code point", () => {
    expect(SHORT_NAME_LABEL).toBe("Short name")
    /*
     * B140 §5 · NO OTHER SCHOOL'S NAME AS PLACEHOLDER (B106 §A1). MI39:4012
     * drew "KASU", which §5 refuses on two counts: "it reads as a value
     * already entered, and it names a different school."
     */
    expect(SHORT_NAME_PLACEHOLDER).toBe("e.g. UNILAG")
    expect(SHORT_NAME_EXAMPLE).toBe("UNILAG")
    // Derived from each other, so one cannot move and leave the other behind.
    expect(SHORT_NAME_PLACEHOLDER).toContain(SHORT_NAME_EXAMPLE)
    expect(SHORT_NAME_SUGGESTED_PILL).toBe("Suggested — check with the school")
    expect(SHORT_NAME_CONFIRMED_PILL).toBe("✓ Confirmed")
    expect(shortNameUseLabel("KSU")).toBe("Use KSU")
    expect(SHORT_NAME_UNCONFIRMED).toBe("Confirm the short name to continue.")
  })

  /**
   * THE TWO REFUSALS ARE THE API'S TOO — `TenantShortName::EMPTY_MESSAGE` and
   * `::SHAPE_MESSAGE`. The en dash in "2–20" is the one that matters: an
   * ASCII hyphen here would make a refusal raised in the browser and the same
   * refusal raised by the server read as two different rules on the same
   * field.
   */
  it("shares its two refusals with the API, en dash included", () => {
    expect(SHORT_NAME_EMPTY).toBe("Enter a short name.")
    expect(SHORT_NAME_SHAPE).toBe("Use 2–20 capital letters or numbers.")
    expect(SHORT_NAME_SHAPE).toContain("–")
  })

  it("writes the help line with the example resolved (MI39:4015)", () => {
    expect(shortNameHelp(false, "KASU")).toBe(
      "Used on statement references, receipts and reports, e.g. RS-KASU-202610. Can't be changed after the first statement is issued."
    )

    expect(shortNameHelp(true, "KSU")).toBe(
      `${SHORT_NAME_SUGGESTION_HELP} Used on statement references, receipts and reports, e.g. RS-KSU-202610. Can't be changed after the first statement is issued.`
    )
  })
})

describe("the schema's short name", () => {
  it("accepts the shape §A1 permits", () => {
    expect(issuesAt(filled({ shortName: "KASU" }), "shortName")).toEqual([])
    expect(issuesAt(filled({ shortName: "AB" }), "shortName")).toEqual([])
    expect(issuesAt(filled({ shortName: "A1B2C3" }), "shortName")).toEqual([])
  })

  it("refuses everything §A1 does, in §A1's own sentence", () => {
    for (const bad of [
      "",
      "A",
      "KA-SU",
      "kasu",
      "KA SU",
      "ABCDEFGHIJKLMNOPQRSTU",
    ]) {
      expect(issuesAt(filled({ shortName: bad }), "shortName")).toEqual([
        SHORT_NAME_SHAPE,
      ])
    }
  })

  /**
   * AND A MISSING ONE IS REFUSED, not defaulted. The API requires it, so a
   * wizard that let the key through absent would onboard a school whose
   * go-live "Short name confirmed" row can never close from the wizard —
   * which is the state this slice ends.
   */
  it("refuses a payload with no short name at all", () => {
    const values = filled()
    delete values.shortName

    expect(issuesAt(values, "shortName")).not.toEqual([])
  })
})

/**
 * ===================================================================
 * THE WEBSITE BLOCK — B137 §1 (MI39:4170-4197)
 * ===================================================================
 * Two choices, collected before the school exists and applied by
 * `SiteProvisioner`. `sites` is a tenant table, so there is nothing here to
 * read or preview — which is why the block's own note says the site is set up
 * when provisioning runs and stays unpublished.
 */
describe("the website block's drawn copy", () => {
  it("is the canvas's, code point for code point", () => {
    expect(SITE_BLOCK_LABEL).toBe("Website")
    expect(SITE_TEMPLATE_CAPTION).toBe("Template · Campus")
    expect(SITE_THEME_LABEL).toBe("Colour theme")
    expect(SITE_LOCKED_SECTIONS_STRONG).toBe("Header and footer")
    expect(SITE_LOCKED_SECTIONS_REST).toBe(
      " are always on — they carry Apply now and Student login."
    )
    expect(SITE_MIN_SECTIONS).toBe(
      "Keep at least one section between the header and footer."
    )
    expect(SITE_BLOCK_NOTE).toBe(
      "The site is set up with template content when provisioning runs, and stays unpublished. Edit the words and photos, then publish, from Websites once the school exists."
    )
  })

  it("counts the shown sections in the label (MI39:4186)", () => {
    expect(siteSectionsLabel(10, 10)).toBe("Sections · 10 of 10 shown")
    expect(siteSectionsLabel(7, 10)).toBe("Sections · 7 of 10 shown")
  })
})

describe("the ten sections an operator may switch off", () => {
  /**
   * EXACTLY THE HEADER AND THE FOOTER ARE EXCLUDED, which means the TOP BAR
   * IS NOT. That one is the case worth pinning: the obvious mistake is to use
   * the set the page's own content() helper returns, which also drops the top
   * bar — it is merely PINNED in place (`isPinned()`) and may be hidden, and
   * `website.js` marks only two sections `locked: true`.
   */
  it("is the twelve minus the header and the footer, in drawn order", () => {
    expect(HIDEABLE_SECTIONS).toEqual([
      "topbar",
      "hero",
      "tiles",
      "about",
      "stats",
      "news",
      "ann",
      "progs",
      "training",
      "voices",
    ])

    expect(HIDEABLE_SECTIONS).toContain("topbar")
    expect(HIDEABLE_SECTIONS).not.toContain("header")
    expect(HIDEABLE_SECTIONS).not.toContain("footer")
  })

  it("is drawn in the same order the twelve are, with nothing invented", () => {
    expect(SECTION_ORDER).toHaveLength(12)
    expect(ALWAYS_ON_SECTIONS).toEqual(["header", "footer"])
    // Every hideable key has a drawn label and sub-line to put beside its
    // toggle; a key with no spec would draw a switch with no name.
    for (const type of HIDEABLE_SECTIONS) {
      expect(SECTION_TYPES[type]?.label ?? "").not.toBe("")
      expect(SECTION_TYPES[type]?.sub ?? "").not.toBe("")
    }
  })

  /**
   * HIDING THE LAST ONE IS REFUSED, and the toggle does not move (MI39:8850
   * returns before setState). Asserted at the boundary from BOTH sides,
   * because the rule is an off-by-one away from either refusing the ninth or
   * permitting the tenth — and permitting the tenth produces a site whose
   * only sections are the two that cannot be hidden, which
   * `SitePublishChecklist` then blocks at publish time, days later.
   */
  it("refuses the switch that would leave the page empty, and permits the one before it", () => {
    const nine = HIDEABLE_SECTIONS.slice(0, 9)
    const last = HIDEABLE_SECTIONS[9]

    expect(
      siteHidingWouldEmptyThePage(nine, last, HIDEABLE_SECTIONS.length)
    ).toBe(true)

    expect(
      siteHidingWouldEmptyThePage(
        HIDEABLE_SECTIONS.slice(0, 8),
        HIDEABLE_SECTIONS[8],
        HIDEABLE_SECTIONS.length
      )
    ).toBe(false)
  })

  /** Switching one back ON is never refused, whatever the count. */
  it("never refuses switching a hidden section back on", () => {
    expect(
      siteHidingWouldEmptyThePage(
        HIDEABLE_SECTIONS.slice(0, 9),
        HIDEABLE_SECTIONS[0],
        HIDEABLE_SECTIONS.length
      )
    ).toBe(false)
  })
})

describe("the Review step's Website row (MI39:8918)", () => {
  it("names the theme the way a person says it, with the count", () => {
    expect(siteReviewValue("Harmattan", 10, 10)).toBe(
      "Campus · Harmattan theme · 10 of 10 sections · set up unpublished — edit and publish from Websites"
    )
  })

  /**
   * THE COUNT IS DERIVED, NOT LITERAL. A hard-coded 10 would be a second
   * place to change when a thirteenth section ships — and the dangerous
   * failure is a stale count that happens to equal the new total, which reads
   * as "all of them" and inverts the claim.
   */
  it("moves with the hideable set rather than quoting a literal", () => {
    expect(siteReviewValue("Savanna", 7, HIDEABLE_SECTIONS.length)).toContain(
      `7 of ${HIDEABLE_SECTIONS.length} sections`
    )
  })
})

describe("the schema's website fields", () => {
  it("accepts the eight themes and refuses anything else", () => {
    for (const theme of THEMES) {
      expect(issuesAt(filled({ siteTheme: theme.id }), "siteTheme")).toEqual([])
    }

    expect(THEMES).toHaveLength(8)
    expect(
      issuesAt(filled({ siteTheme: "midnight" }), "siteTheme")
    ).not.toEqual([])
    expect(issuesAt(filled({ siteTheme: "" }), "siteTheme")).not.toEqual([])
  })

  it("accepts every hideable section, the top bar included", () => {
    expect(
      issuesAt(
        filled({ siteHiddenSections: [...HIDEABLE_SECTIONS] }),
        "siteHiddenSections.0"
      )
    ).toEqual([])

    // Named on its own, because this is the key a narrower set would drop.
    expect(
      issuesAt(
        filled({ siteHiddenSections: ["topbar"] }),
        "siteHiddenSections.0"
      )
    ).toEqual([])
  })

  /**
   * AND REFUSES THE TWO THAT CARRY THE ROUTES. `setSectionVisible()` refuses
   * them server-side; refusing them here as well means the operator is told
   * which choice is wrong instead of having it silently dropped by the seeder.
   */
  it("refuses hiding the header or the footer", () => {
    for (const locked of ALWAYS_ON_SECTIONS) {
      expect(
        issuesAt(
          filled({ siteHiddenSections: [locked] }),
          "siteHiddenSections.0"
        )
      ).not.toEqual([])
    }
  })
})

/**
 * A SHARED FEE NEEDS ITS SHARE, AND THE WIZARD HAS TO ASK FOR IT.
 *
 * This is the defect that stopped a real onboarding run on the sandbox, and it
 * is worth stating in full because every link in it looked reasonable:
 *
 *  - step 4 lifts `ownerChips`, which offers "Split between Qverse and
 *    {short}" (`feeContractChips.ts:43`);
 *  - it did not lift the percentage input that has always been drawn beside
 *    those chips (`FeeEditor.tsx:156-161`);
 *  - so the wizard could send `{revenueOwner: "SPLIT"}` with no share;
 *  - `ProvisionTenantRequest` accepted it, on a comment that said
 *    `FeeType::booted()` would "normalise the trio" — true for the other two
 *    owners, false for this one;
 *  - `FeeOwnership::normalise()` refuses a share-less split on save, by
 *    design, because inventing a percentage "would put a figure nobody chose
 *    on somebody's money";
 *  - and `contract_fees_seeded` is step ELEVEN of twelve, so the school was
 *    built, seeded, its primary admin invited, and then rolled back.
 *
 * Run 11 on the sandbox stored exactly
 * `"tui":{"isActive":true,"amount":100000,"revenueOwner":"SPLIT"}`.
 */
describe("the split share (the sandbox's run-11 failure)", () => {
  const split = (over: Record<string, unknown>) =>
    filled({
      contractFees: {
        ...defaultContractFees(),
        tui: {
          isActive: true,
          amount: 100000,
          revenueOwner: "SPLIT",
          splitPct: null,
          ...over,
        },
      },
    })

  const SENTENCE = "Tuition fee: Qverse's share must be between 1% and 99%."

  it("refuses the exact payload that killed run 11", () => {
    expect(issuesAt(split({}), "contractFees.tui.splitPct")).toEqual([SENTENCE])
  })

  /*
   * THE SENTENCE IS THE CONSOLE'S OWN, not a second wording for the same
   * state: `feeContractChecks.ts:101` draws SPLIT_SHARE_OUT_OF_RANGE as
   * "{name}: Qverse's share must be between 1% and 99%." A refusal invented
   * here would read differently at step 4 and in the drawer for one fact.
   */
  it("says it in the console's drawn words", () => {
    const drawn = readFileSync(
      path.join(
        process.cwd(),
        "src/modules/institutions/drawer/feeContractChecks.ts"
      ),
      "utf8"
    )

    expect(drawn).toContain("Qverse's share must be between 1% and 99%.")
  })

  /*
   * THE DISCRIMINATING CASE, and the one a gate written the obvious way would
   * have missed. The amount's refusal is gated on `isActive`, because an
   * unpriced fee that is switched off is a legal draft. The share is NOT:
   * `ContractFeeProvisioner::seedFor` assigns `revenue_owner` whatever
   * `is_active` says, and `normalise()` runs on every save — so a fee left OFF
   * with the split chip picked detonates provisioning exactly as a switched-on
   * one does. Gating this on `isActive` reproduces the defect for the quieter
   * half of the cases, and this test is what reddens if anybody does.
   */
  it("refuses a share-less split even while the fee is switched OFF", () => {
    expect(
      issuesAt(
        split({ isActive: false, amount: null }),
        "contractFees.tui.splitPct"
      )
    ).toEqual([SENTENCE])
  })

  it("refuses both ends of the range and accepts both edges inside it", () => {
    expect(
      issuesAt(split({ splitPct: 0 }), "contractFees.tui.splitPct")
    ).toEqual([SENTENCE])
    expect(
      issuesAt(split({ splitPct: 100 }), "contractFees.tui.splitPct")
    ).toEqual([SENTENCE])
    expect(
      issuesAt(split({ splitPct: 1 }), "contractFees.tui.splitPct")
    ).toEqual([])
    expect(
      issuesAt(split({ splitPct: 99 }), "contractFees.tui.splitPct")
    ).toEqual([])
  })

  /*
   * The other two owners carry no share, and must not be asked for one: the
   * API clears the field for them as meaningless, so a refusal here would
   * block a wizard over a figure that will never be stored.
   */
  it("asks no share of a Qverse-owned or school-owned fee", () => {
    for (const revenueOwner of ["QVERSE", "SCHOOL"] as const) {
      expect(
        issuesAt(
          split({ revenueOwner, splitPct: null }),
          "contractFees.tui.splitPct"
        )
      ).toEqual([])
    }
  })

  /*
   * THE CONTROL ITSELF. The schema refusing a share-less split is only half a
   * fix: if the step draws no field, the operator is refused with no way to
   * comply. Read off the source the way this suite's neighbours read the
   * dialog's wiring.
   */
  it("draws the percentage input beside the split chip", () => {
    const step = readFileSync(
      path.join(
        process.cwd(),
        "src/modules/institutions/components/WizardFeesStep.tsx"
      ),
      "utf8"
    )

    expect(step).toContain('term.revenueOwner === "SPLIT"')
    expect(step).toContain('label="Qverse keeps"')
    expect(step).toContain("onPatch(family.key, { splitPct: next })")
    // The drawer's own suffix sentence, which names what the school gets.
    expect(step).toContain("gets ${100 - (term.splitPct ?? 0)}%")
  })
})

/**
 * A SCHOOL WITH NO DOMAIN OF ITS OWN CAN BE ONBOARDED.
 *
 * Claude Design's intake form asks "Own domain for the site? (optional)"
 * (`Onboarding Intake Form.dc.html`) and `ONBOARDING_GUIDE.md`'s prerequisites
 * name only the subdomain slug. The build required it anyway, on the FIRST of
 * five screens — `domain` is in `WIZARD_STEP_FIELDS[0]` and Continue calls
 * `form.trigger` on that list — so a tester with no domain to give never
 * reached Review, which is why Parts B and C of the runbook went untested.
 *
 * The only way past it was to invent a hostname, and that invented host was
 * then written as the institution's PRIMARY domain, PENDING: a permanent
 * primary address nobody will ever point. The sandbox carries exactly that row
 * (`lms.qatestpoly.example`).
 */
describe("the custom domain is optional", () => {
  it("accepts a school that has none", () => {
    expect(issuesAt(filled({ domain: "" }), "domain")).toEqual([])
  })

  /*
   * AND BLANK TRAVELS AS ABSENT. An empty string on the wire would still be
   * put through the API's hostname regex and its uniqueness check — the second
   * of which only one school in the estate could ever pass.
   */
  it("sends no domain at all rather than an empty one", () => {
    const payload = provisionPayload(
      provisionInstitutionSchema.parse(filled({ domain: "" }))
    )

    expect(payload.domain).toBeUndefined()
  })

  /*
   * THE DISCRIMINATING CASE, and the reason this is two defects rather than
   * one. Making the field optional would be no use if a typo still answered
   * with a library's string.
   *
   * It did: `.min(3)` carried no message, the resolver keeps the FIRST issue,
   * and the dialog's `Field` renders the error IN PLACE OF the drawn hint — so
   * an operator lost the helper and got "Too small: expected string to have
   * >=3 characters" instead. The rule was also redundant, because the shortest
   * string the hostname regex accepts is `a.b`.
   *
   * Asserted as the WHOLE array, not a `toContain`: the raw sentence used to
   * sit beside the drawn one, so a containment check passed throughout.
   */
  it("refuses a typo in the console's own words and nothing else", () => {
    expect(issuesAt(filled({ domain: "ab" }), "domain")).toEqual([
      "Enter a valid hostname, e.g. unilag.qhub.ng",
    ])
    expect(issuesAt(filled({ domain: "nope!" }), "domain")).toEqual([
      "Enter a valid hostname, e.g. unilag.qhub.ng",
    ])
  })

  /*
   * The field stays validated on step 1. It accepts blank; it has not stopped
   * being checked, and it has not moved.
   */
  it("is still checked on the step that asks for it", () => {
    expect(WIZARD_STEP_FIELDS[0]).toContain("domain")
  })
})

/**
 * A POLYTECHNIC ANSWERS TO NBTE, AND THE LIST HAD NO NBTE IN IT.
 *
 * The sandbox's QA run onboarded "QA Onboarding Test Polytechnic" and its
 * stored answers read `"regulator":"NUC"` — because that was the only way
 * through. The regulator is recorded and never enforced (the column's own
 * migration: "accreditation gating is per-programme, not per-tenant"), so the
 * cost is not a broken gate; it is that the one field a compliance read would
 * quote back was false.
 *
 * THIS DOES NOT MAKE A POLYTECHNIC ONBOARDABLE, and that is deliberate. Its
 * ND and HND ladders have nowhere to live — `levels` is tenant-global with
 * both columns UNIQUE, and `derivedLevels()` keys on duration alone, so two
 * two-year ladders resolve to the same rungs however they are numbered. That
 * half is a product ruling and a design gap, filed rather than guessed.
 */
describe("the regulator list", () => {
  it("offers NBTE", () => {
    expect(
      provisionInstitutionSchema.safeParse(filled({ regulator: "NBTE" }))
        .success
    ).toBe(true)
  })

  /*
   * THE TWO LISTS ARE MIRRORS AND MUST NOT DRIFT.
   *
   * `regulatorSchema` is what the wire accepts and `REGULATOR_OPTIONS` is what
   * the operator can click. A value in the schema with no chip is unreachable;
   * a chip with no schema member is refused on submit with a message about a
   * field the operator did pick. Both halves of NBTE were added, and this is
   * what holds the next one together.
   */
  it("offers a chip for every value the wire accepts, and no others", () => {
    expect(REGULATOR_OPTIONS.map((option) => option.value)).toEqual(
      regulatorSchema.options
    )
  })
})

/**
 * B160 §6's institution type, through the wizard's own rules.
 *
 * The chips themselves are markup in a dialog with no test file; what can be
 * wrong in an interesting way is WHICH STEP asks for it, whether a submission
 * without it is refused, and what happens to a category the new type does not
 * offer. All three are here.
 */
describe("the institution type", () => {
  /**
   * IT IS ASKED ON STEP 2, NOT STEP 1 — and this assertion exists because an
   * earlier phase put it on step 1, reasoning from §6's prose.
   *
   * The canvas settles it: "Institution type" is the first block inside
   * `wizStep2`, immediately above "Programs they run". That is the only
   * placement that works, because the type is what narrows that list — asking
   * a step earlier would validate a field whose control the operator has not
   * reached, and the wizard would not advance.
   */
  it("is asked on the step that shows it, and first on that step", () => {
    expect(WIZARD_STEP_FIELDS[0]).not.toContain("institutionType")
    expect(WIZARD_STEP_FIELDS[1][0]).toBe("institutionType")
    expect(WIZARD_STEP_FIELDS[1]).toContain("programCategories")
  })

  /** Required, now that there are chips to set it with. */
  it("is required, and a submission without one is refused", () => {
    expect(
      provisionInstitutionSchema.safeParse(
        filled({ institutionType: undefined })
      ).success
    ).toBe(false)
  })

  it("accepts each of the five types", () => {
    for (const type of INSTITUTION_TYPE_OPTIONS.map((o) => o.value)) {
      expect(
        provisionInstitutionSchema.safeParse(filled({ institutionType: type }))
          .success,
        type
      ).toBe(true)
    }
  })

  it("refuses a type the vocabulary does not have", () => {
    expect(
      provisionInstitutionSchema.safeParse(
        filled({ institutionType: "FEDERAL_INSTITUTE" })
      ).success
    ).toBe(false)
  })
})

/**
 * WHAT HAPPENS TO AN ALREADY-TICKED CATEGORY WHEN THE TYPE CHANGES.
 *
 * Leaving it would carry a combination the wire is about to refuse all the way
 * to the Review row and then to a 422 the operator could not have predicted
 * from the screen.
 */
describe("categoriesAfterTypeChange", () => {
  /**
   * THE PAIR. A polytechnic keeps DIPLOMA and loses POSTGRADUATE from the same
   * starting tick-list — either half alone passes against a function that
   * keeps everything, or one that keeps nothing.
   */
  it("keeps what the new type offers and drops what it does not", () => {
    expect(
      categoriesAfterTypeChange(
        ["DEGREE", "POSTGRADUATE", "DIPLOMA"],
        "POLYTECHNIC"
      )
    ).toEqual(["DEGREE", "DIPLOMA"])
  })

  it("can empty the list, when nothing ticked survives", () => {
    expect(categoriesAfterTypeChange(["POSTGRADUATE"], "MONOTECHNIC")).toEqual(
      []
    )
  })

  /** The order the operator picked in is kept; this is a filter, not a reset. */
  it("preserves the order the operator ticked in", () => {
    expect(
      categoriesAfterTypeChange(["CERTIFICATE", "DEGREE"], "POLYTECHNIC")
    ).toEqual(["CERTIFICATE", "DEGREE"])
  })

  it("tolerates nothing having been ticked yet", () => {
    expect(categoriesAfterTypeChange(undefined, "UNIVERSITY")).toEqual([])
    expect(categoriesAfterTypeChange([], "UNIVERSITY")).toEqual([])
  })
})
