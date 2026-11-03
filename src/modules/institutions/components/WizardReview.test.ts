import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import type { InstitutionType } from "@/modules/institutions/types"

import { defaultContractFees } from "@/modules/institutions/components/wizardContract"
import {
  parseInstantEnabled,
  PROVISIONING_NOTE,
  REVIEW_STEP_LABEL,
  reviewRows,
  WizardReview,
  type WizardReviewValues,
} from "@/modules/institutions/components/WizardReview"
import { HOST_LABEL } from "@/modules/institutions/wizardAdmin"

/**
 * The Review step (MI:8127-8141) is a read-back, so what it is worth pinning
 * is exactly the text: which rows exist, in which order, and what each one
 * says for a shared and for a dedicated database.
 *
 * Two rows must NOT come back:
 * - "Integrations" ("SIS: …"), purged with the rest of the course-text SIS
 *   survivals by Q26;
 * - "Hosting · capacity", whose region bundle 16 dropped and whose learner
 *   band the wizard never collected.
 *
 * "Custom domain" DOES come back: D-15 made the wizard's existing text input
 * the custom-host field, so the address the row names is the one the submit
 * records — the tenant's primary TenantDomain, in the column's default
 * PENDING state, which is what the drawn sentence describes.
 *
 * And "Reachable today at" is a promise about a host that only resolves once
 * wildcard DNS and a wildcard certificate exist, which is what
 * `tenancy.instant_enabled` switches — so it is absent while that is off.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */

function values(over: Partial<WizardReviewValues> = {}): WizardReviewValues {
  return {
    name: "University of Lagos",
    slug: "unilag",
    staffEmailDomain: "unilag.edu.ng",
    domain: "lms.unilag.edu.ng",
    adminName: "R. Osei",
    adminEmail: "registrar@unilag.edu.ng",
    // B160 §6. UNIVERSITY, because this fixture's categories are a
    // university's — a POLYTECHNIC here would make the fixture describe a
    // school that cannot run what it declares, and the "Programme categories"
    // row would contradict the "Programs" row two lines below it.
    institutionType: "UNIVERSITY",
    programCategories: ["DEGREE", "POSTGRADUATE"],
    levels: ["100L", "200L", "300L", "400L"],
    rollMethod: "CSV",
    calendarUnit: "SEMESTER",
    // The wizard's own defaults for the website block (B137 §1): B114's
    // reference look, with every section shown.
    siteTheme: "harmattan",
    siteHiddenSections: [],
    shortName: "UNILAG",
    // The step opens with the three switched off, so the fixture's default
    // Review has no fee lines — which is the state most of this file asserts.
    contractFees: defaultContractFees(),
    ...over,
  }
}

/** The three with one switched on and priced, as step 4 would leave them. */
function priced(
  key: "reg" | "acc" | "tui",
  amount: number,
  owner: "QVERSE" | "SCHOOL" | "SPLIT" = "SCHOOL"
) {
  return {
    ...defaultContractFees(),
    [key]: { isActive: true, amount, revenueOwner: owner },
  }
}

function rows(
  over: Partial<WizardReviewValues> = {},
  options: { dedicated?: boolean; instantEnabled?: boolean } = {}
) {
  return reviewRows(values(over), {
    dedicated: options.dedicated ?? false,
    instantEnabled: options.instantEnabled ?? false,
  })
}

/** Just the labels, which is the drawn order. */
function labels(...args: Parameters<typeof rows>): string[] {
  return rows(...args).map((row) => row.k)
}

/** One row's value, by its drawn label. */
function value(label: string, ...args: Parameters<typeof rows>): string {
  const found = rows(...args).find((row) => row.k === label)

  if (found === undefined) throw new Error(`no "${label}" row`)

  return found.v
}

/** The rendered block as a person reads it. */
function reads(
  over: Partial<WizardReviewValues> = {},
  options: { dedicated?: boolean; instantEnabled?: boolean } = {}
): string {
  return renderToStaticMarkup(
    createElement(WizardReview, {
      values: values(over),
      dedicated: options.dedicated ?? false,
      instantEnabled: options.instantEnabled ?? false,
    })
  )
    .replace(/<!-- -->/g, "")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
}

describe("the drawn rows, in the drawn order", () => {
  it("is the canvas order with the purged and withheld rows gone", () => {
    expect(labels()).toEqual([
      "Institution",
      // B161 §3: SECOND, "as drawn" — the canvas puts it between Institution
      // and Location, immediately under the type it follows from.
      "Programme categories",
      "Location",
      "Official domain",
      "Custom domain",
      "Primary admin",
      "Programs",
      "Levels (groups)",
      "Student onboarding",
      "Calendar",
      "Website",
      "Fees & contract",
      "Registration form",
      "Database",
    ])
  })

  it("puts the instant address in its drawn place once it is switched on", () => {
    // Fourth, between "Official domain" and "Primary admin" (MI:8131).
    expect(labels({}, { instantEnabled: true })).toEqual([
      "Institution",
      "Programme categories",
      "Location",
      "Official domain",
      "Reachable today at",
      "Custom domain",
      "Primary admin",
      "Programs",
      "Levels (groups)",
      "Student onboarding",
      "Calendar",
      "Website",
      "Fees & contract",
      "Registration form",
      "Database",
    ])
  })

  it("reads back the wizard's answers word for word", () => {
    expect(value("Institution")).toBe("University of Lagos · University")
    expect(value("Official domain")).toBe("unilag.edu.ng")
    expect(value("Primary admin")).toBe(
      "R. Osei · registrar@unilag.edu.ng · 7-day invitation on success"
    )
    expect(value("Programs")).toBe("Degree (Undergraduate), Postgraduate")
    expect(value("Levels (groups)")).toBe("100L, 200L, 300L, 400L")
    expect(value("Student onboarding")).toBe(
      "Excel / CSV upload · roll arrives after go-live"
    )
    expect(value("Calendar")).toBe("Semesters")
  })

  /**
   * TWO OF THE THREE UNMEASURED SLOTS ARE SETTLED, differently — B160 §6 with
   * B161 §3. This test asserted `" · — · —"` on the Institution row until
   * both were.
   *
   * The TYPE is collected now, so it is read. OWNERSHIP is out of scope, and
   * §6 draws the row with its slot DROPPED rather than em-dashed — so the row
   * is TWO slots, and a trailing " · —" would read as a slot still to fill
   * when there is none.
   *
   * "Location" is still unmeasured and still a design gap.
   */
  it("draws two slots where it drew three, and Location is still unmeasured", () => {
    expect(value("Institution")).not.toContain(" · — · —")
    expect(value("Institution").split(" · ")).toHaveLength(2)
    expect(value("Location")).toBe("—")
  })

  /**
   * AND AN UNPICKED TYPE EM-DASHES ITS OWN SLOT rather than collapsing the
   * row, which is this component's stated convention: "a value with SOME
   * slots read keeps its drawn joiner and em-dashes the rest".
   *
   * `reviewRows` renders a DRAFT, so this is a state an operator really sees
   * on the way to the step that collects the type. A first implementation
   * dropped the em-dashed slot and rendered an unnamed school as just
   * "University" — the row changing shape depending on what was filled in.
   */
  it("em-dashes an unpicked type rather than collapsing the row", () => {
    expect(value("Institution", { institutionType: undefined })).toBe(
      "University of Lagos · —"
    )
    expect(value("Programme categories", { institutionType: undefined })).toBe(
      "—"
    )
  })

  it("falls back to the em dash for an answer the wizard does not hold", () => {
    expect(value("Institution", { name: "" })).toBe("— · University")
    expect(value("Official domain", { staffEmailDomain: "  " })).toBe("—")
    expect(value("Primary admin", { adminName: "", adminEmail: "" })).toBe(
      "— · — · 7-day invitation on success"
    )
    expect(value("Programs", { programCategories: [] })).toBe("—")
    expect(value("Levels (groups)", { levels: [] })).toBe("—")
  })

  /**
   * THE FIVE SENTENCES, VERBATIM FROM THE CANVAS — and this is the test that
   * keeps the matrix and the drawn copy from drifting apart.
   *
   * The row's words come from the canvas and its MEMBERSHIP comes from
   * `CATEGORIES_BY_TYPE`, which is the one copy of B161 §3's matrix. Pinning
   * the composed output against what the canvas wrote by hand is what makes
   * that single-sourcing safe: if somebody reorders the matrix or renames a
   * category, this fails rather than the Review row quietly telling an
   * operator the wrong thing about what their school may run.
   *
   * Note the register: "Degree" and "Certificate" here, where the onboarding
   * CHIPS say "Degree (Undergraduate)" and "Certificate / Short courses" —
   * and "Diploma (ND / HND)" here, where `Program::CATEGORY_LABELS` says bare
   * "Diploma". Three registers, all deliberate.
   */
  it("reads back what each kind of institution may run, as drawn", () => {
    const sentence = (institutionType: InstitutionType) =>
      value("Programme categories", { institutionType })

    expect(sentence("UNIVERSITY")).toBe("Degree · Postgraduate · Certificate")
    expect(sentence("POLYTECHNIC")).toBe(
      "Diploma (ND / HND) · Certificate · Degree"
    )
    expect(sentence("MONOTECHNIC")).toBe("Certificate · Diploma (ND / HND)")
    expect(sentence("COLLEGE_OF_EDUCATION")).toBe("Degree · Certificate")
    expect(sentence("SECONDARY_SCHOOL")).toBe("Secondary school")
  })

  /**
   * AND IT IS " · " AND NOT ", " — the canvas's joiner for this row, which is
   * NOT the one `joined()` uses for the "Programs" and "Levels" rows two
   * lines below. Reusing that helper here would have been the obvious move
   * and would have drawn the wrong separator.
   */
  it("joins the categories with the canvas's separator, not joined()'s", () => {
    expect(value("Programme categories")).toContain(" · ")
    expect(value("Programme categories")).not.toContain(", ")
    expect(value("Programs")).toContain(", ")
  })

  it("names the selected programmes in the order the chips are drawn", () => {
    expect(
      value("Programs", { programCategories: ["SECONDARY_SCHOOL", "DEGREE"] })
    ).toBe("Degree (Undergraduate), Secondary School")
  })

  it("names the chosen onboarding method, not the default", () => {
    expect(value("Student onboarding", { rollMethod: "SCHOOL_SIS" })).toBe(
      "School's own API / SIS · roll arrives after go-live"
    )
  })
})

describe("B140 §4 · the contract rows", () => {
  /*
   * THE PAIR THAT DISCRIMINATES. A fee switched on gets a line; the two left
   * alone get none. Asserting only the first would pass if every family were
   * listed, and only the second would pass if the section were never built.
   */
  it("lists one line per active fee and none for a fee nobody switched on", () => {
    const listed = labels({ contractFees: priced("acc", 12500, "QVERSE") })

    expect(listed).toContain("Access fee")
    expect(listed).not.toContain("Registration fee")
    expect(listed).not.toContain("Tuition fee")
  })

  it("is §4's four facts, with the fee's name as the row", () => {
    expect(
      value("Access fee", { contractFees: priced("acc", 12500, "QVERSE") })
    ).toBe("₦12,500 · Qverse revenue · At LMS account creation")
  })

  /*
   * THE SCHOOL IS NAMED, because `ownerChips` composes the school-owned
   * labels around its short name. A row that read "'s — collected on its
   * behalf" is what a missing short name looks like.
   */
  it("names the school in a school-owned line", () => {
    expect(
      value("Registration fee", { contractFees: priced("reg", 7500, "SCHOOL") })
    ).toBe(
      "₦7,500 · UNILAG's — collected on its behalf · After the registration form"
    )
  })

  /*
   * NAIRA IN, KOBO TO THE FORMATTER. `fee_types.amount` is a decimal naira
   * column and `naira()` takes minor units, so the fifty kobo below is the
   * case that catches a missing conversion in either direction: ×100 omitted
   * draws "₦250", and a double conversion draws "₦2,500,050".
   */
  it("draws the kobo part of a priced fee", () => {
    expect(
      value("Tuition fee", { contractFees: priced("tui", 25000.5) })
    ).toContain("₦25,000.50")
  })

  /*
   * THE PUBLISH STATE IS THE DRAFT HALF AND ONLY THAT HALF. Publishing writes
   * to a tenant table and this step runs before the tenant exists, so a
   * "published" line here would be a claim nothing could have made true.
   */
  it("says the contract is a draft, and where to publish it", () => {
    expect(value("Fees & contract")).toBe(
      "Contract: draft — publish it from the drawer after provisioning"
    )
    expect(reads()).not.toContain("published v1")
  })

  it("keeps the section when no fee is switched on", () => {
    // The row that is always there is the publish state: a contract nobody
    // priced is still a draft, and the operator is still told where it goes.
    expect(labels()).toContain("Fees & contract")
    expect(labels()).not.toContain("Access fee")
  })

  /**
   * NO LONGER WITHHELD — the tab it points at landed in the same commit.
   *
   * The row was held back because it reads "brand and publish it from the
   * institution drawer → Registration form" and the drawer had no such tab,
   * so it would have sent an operator looking for a control that was not
   * there. This assertion is the thing that said so, and reversing it here
   * rather than in a later commit is the point: a withheld affordance and the
   * thing it waits on move together, or one commit ships a row pointing at
   * nothing and the next ships a tab nobody is told about.
   *
   * THE SENTENCE IS MI:9019's, VERBATIM, including the "→" — which is a path
   * through the console, not the signpost link's "↗" that leaves the drawer.
   */
  it("draws the Registration form row now that the drawer has the tab", () => {
    expect(labels()).toContain("Registration form")

    expect(value("Registration form")).toBe(
      "A standard form is ready · brand and publish it from the institution drawer → Registration form"
    )
  })
})

describe("the Database row", () => {
  it("says only the segment for a shared cluster", () => {
    // "Shared cluster · {region}" as drawn; region went with bundle 16.
    expect(value("Database")).toBe("Shared cluster")
    expect(value("Database")).not.toContain("·")
  })

  it("names host, port and the CA bundle for a dedicated server", () => {
    expect(
      value(
        "Database",
        {
          dbHost: "db.unilag.edu.ng",
          dbPort: 3307,
          dbSslCa: "-----BEGIN-----",
        },
        { dedicated: true }
      )
    ).toBe("Dedicated · db.unilag.edu.ng:3307 · CA verified")
  })

  it("says plainly when no CA bundle was attached", () => {
    expect(
      value(
        "Database",
        { dbHost: "db.unilag.edu.ng", dbPort: 3307 },
        { dedicated: true }
      )
    ).toBe("Dedicated · db.unilag.edu.ng:3307 · no CA bundle")
  })

  it("falls back to the port the connection actually uses", () => {
    expect(
      value("Database", { dbHost: "db.unilag.edu.ng" }, { dedicated: true })
    ).toBe("Dedicated · db.unilag.edu.ng:3306 · no CA bundle")
  })

  it("leaves a host nobody typed unmeasured rather than calling it 'host'", () => {
    expect(value("Database", {}, { dedicated: true })).toBe(
      "Dedicated · —:3306 · no CA bundle"
    )
  })

  it("ignores a host left behind when the segment is back on shared", () => {
    // The wizard clears the dedicated set on the way back, but the row must
    // not claim a server nobody chose even if one survived.
    expect(
      value("Database", { dbHost: "db.unilag.edu.ng" }, { dedicated: false })
    ).toBe("Shared cluster")
  })
})

describe("the instant address", () => {
  it("is the promise the switch makes, and is absent while it is off", () => {
    expect(labels({}, { instantEnabled: false })).not.toContain(
      "Reachable today at"
    )
    expect(reads({}, { instantEnabled: false })).not.toContain(
      "qhub.qverselearning.org"
    )
  })

  it("names the host and what it costs, verbatim, when it is on", () => {
    expect(value("Reachable today at", {}, { instantEnabled: true })).toBe(
      "unilag.qhub.qverselearning.org · instant, certificate-free"
    )
  })

  it("maps an older underscored slug to its one hostname label", () => {
    expect(
      value(
        "Reachable today at",
        { slug: "fed_poly" },
        { instantEnabled: true }
      )
    ).toBe("fed-poly.qhub.qverselearning.org · instant, certificate-free")
  })

  it("names no address at all for a slug that maps to none", () => {
    // A bare suffix names a host that does not exist.
    expect(labels({ slug: "___" }, { instantEnabled: true })).not.toContain(
      "Reachable today at"
    )
  })
})

describe("the custom domain", () => {
  it("promises the mechanism the submit actually starts, verbatim", () => {
    // MI:8132. The host is recorded as the tenant's primary TenantDomain with
    // the column's default PENDING state, and Tenant::linkHost() keeps links
    // on the instant address until that row goes LIVE — which is exactly what
    // the sentence says happens.
    expect(value("Custom domain")).toBe(
      "lms.unilag.edu.ng — live once their IT points the CNAME; links switch automatically"
    )
    expect(reads()).toContain("live once their IT points the CNAME")
  })

  it("reads back the host the operator left, not a recomposed one", () => {
    // D-15 put "lms." + the official domain in the INPUT's default, so an
    // operator who typed their own host sees their own host here.
    expect(value("Custom domain", { domain: "portal.unilag.edu.ng" })).toBe(
      "portal.unilag.edu.ng — live once their IT points the CNAME; links switch automatically"
    )
  })

  it("is drawn whether or not the instant address is switched on", () => {
    expect(labels({}, { instantEnabled: false })).toContain("Custom domain")
    expect(labels({}, { instantEnabled: true })).toContain("Custom domain")
  })

  it("promises nothing when there is no address to promise it about", () => {
    // One em dash for the whole value, as "Location" is — not the sentence
    // hung off an address the wizard does not hold.
    expect(value("Custom domain", { domain: "  " })).toBe("—")
    expect(value("Custom domain", { domain: "" })).toBe("—")
    expect(reads({ domain: "" })).not.toContain("CNAME")
  })

  it("carries the same label as the input that records it", () => {
    expect(labels()).toContain(HOST_LABEL)
    expect(HOST_LABEL).toBe("Custom domain")
  })
})

describe("the rows the rulings took out", () => {
  it("offers no Integrations / SIS row", () => {
    expect(labels()).not.toContain("Integrations")
    expect(reads()).not.toContain("SIS:")
    expect(reads({}, { instantEnabled: true })).not.toContain("SIS:")
  })

  it("offers no Hosting · capacity row", () => {
    expect(labels()).not.toContain("Hosting · capacity")
    expect(reads()).not.toContain("learners")
  })
})

describe("the block as it renders", () => {
  it("draws every row's label and value", () => {
    const markup = reads({}, { instantEnabled: true })

    for (const row of rows({}, { instantEnabled: true })) {
      expect(markup).toContain(row.k)
      expect(markup).toContain(row.v)
    }
  })

  it("closes with the drawn paragraph (MI:3745)", () => {
    expect(PROVISIONING_NOTE).toBe(
      "Provisioning creates a live, empty tenant and emails the primary admin at the official domain. It does not load any student data — the institution does that itself."
    )
    expect(reads()).toContain(PROVISIONING_NOTE)
  })

  it("draws the rows in the drawn container", () => {
    const markup = reads()

    expect(markup).toContain("grid-template-columns:190px 1fr")
    expect(markup).toContain("background:var(--warn-bg)")
  })
})

describe("the instant-address switch", () => {
  it("is on only for a value that plainly means on", () => {
    for (const on of ["1", "true", "on", "yes", "TRUE", " On "]) {
      expect(parseInstantEnabled(on)).toBe(true)
    }
  })

  it("leaves the promise unmade for everything else", () => {
    // "no" and "off" are the ones a cast would turn into a promise about a
    // host that does not resolve; an unset or unrecognisable value is the
    // same case.
    for (const off of ["0", "false", "off", "no", "", "  ", "maybe"]) {
      expect(parseInstantEnabled(off)).toBe(false)
    }

    expect(parseInstantEnabled(undefined)).toBe(false)
    expect(parseInstantEnabled(null)).toBe(false)
  })
})

const dialog = readFileSync(
  path.resolve(
    process.cwd(),
    "src/modules/institutions/components/ProvisionInstitutionDialog.tsx"
  ),
  "utf8"
)

describe("where the wizard puts it", () => {
  it("is the last step, after the five production steps", () => {
    expect(REVIEW_STEP_LABEL).toBe("Review")
    expect(dialog).toContain(
      "const STEPS = [...WIZARD_STEPS, REVIEW_STEP_LABEL]"
    )
    expect(dialog).toMatch(
      /\{isLastStep && \(\s*<WizardReview\s+values=\{form\.getValues\(\)\}\s+dedicated=\{dedicated\}\s*\/>/
    )
  })

  it("draws the provisioning paragraph once, on the Review step", () => {
    // It stood on the Administrator step only while there was no Review step
    // to draw it on (MI:3745 draws it under these rows).
    expect(dialog).not.toContain("Provisioning creates a live, empty tenant")
  })

  it("gates the done state's host line on the same switch", () => {
    // Two host statements on one screen: the Review row and the done state's
    // line (MI40:3571). They name the same address or they name none — and
    // with the switch off both keep naming the host that actually answers.
    expect(dialog).toMatch(
      /setProvisionedDomain\(\s*\(INSTANT_ENABLED \? instantHost\(institution\.slug\) : ""\) \|\|\s*provisionedHost\(institution\)\s*\)/
    )
  })
})
