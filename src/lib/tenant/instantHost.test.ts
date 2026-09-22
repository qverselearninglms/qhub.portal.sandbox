import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  hostLabel,
  INSTANT_HOST_LABEL_MAX,
  INSTANT_HOST_SUFFIX,
  instantHost,
  suggestSlug,
} from "@/lib/tenant/instantHost"
import { INSTITUTION_SLUG_PATTERN } from "@/modules/institutions/schemas"

/**
 * The slug→host mapping exists twice — here and in `Tenant::hostLabel()` —
 * because the console names the address before the API has ever been asked
 * for it. Two implementations of one rule only stay one rule if something
 * holds them together, so these are the backend's own fixtures
 * (tests/Feature/InstantHostTest.php, test_a_slug_maps_to_a_hostname_label_
 * by_one_rule) case for case: if the API's rule moves, this file goes red
 * rather than the console quietly naming an address nothing answers on.
 */
const PARITY: ReadonlyArray<readonly [string, string]> = [
  // A new slug is already a hostname label: the rule is the identity.
  ["unilag", "unilag"],

  // Onboarded before D5. The slug is untouched — it is the database name —
  // and the ADDRESS is the mapped form (Q14).
  ["fed_poly", "fed-poly"],

  // A run of characters collapses to one hyphen, and the ends are trimmed: a
  // label may not begin or end with one.
  ["_fed__poly_", "fed-poly"],

  // Case is not a hostname's business.
  ["FED_Poly", "fed-poly"],

  // Longer than the address keeps, so the address is the first twenty
  // characters — stable, if no longer exact.
  ["abcdefghijklmnopqrstuvwxyz", "abcdefghijklmnopqrst"],
]

describe("the one slug-to-host rule", () => {
  it("maps every backend fixture to the same label", () => {
    for (const [slug, label] of PARITY) {
      expect(hostLabel(slug), `hostLabel(${slug})`).toBe(label)
    }
  })

  it("hangs each label under the instant zone", () => {
    for (const [slug, label] of PARITY) {
      expect(instantHost(slug), `instantHost(${slug})`).toBe(
        `${label}.${INSTANT_HOST_SUFFIX}`
      )
    }
  })

  it("keeps the zone the backend's config default names", () => {
    expect(INSTANT_HOST_SUFFIX).toBe("qhub.qverselearning.org")
    expect(INSTANT_HOST_LABEL_MAX).toBe(20)
  })

  /**
   * A caller that has no slug in hand must not be handed an address. The
   * support-session frame is the live case: OperationsPage nulls `console_`
   * in the same update that opens the session, so the frame renders with
   * `slug=""`. Hanging the suffix off nothing would put
   * `.qhub.qverselearning.org` — a host nothing answers on — on the one
   * surface this mapping exists to keep honest.
   */
  it("gives no address to a slug that maps to no label", () => {
    for (const slug of ["", "   ", "___", "-", "———"]) {
      expect(hostLabel(slug), `hostLabel(${JSON.stringify(slug)})`).toBe("")
      expect(instantHost(slug), `instantHost(${JSON.stringify(slug)})`).toBe("")
    }
  })

  it("never returns a bare suffix", () => {
    for (const slug of ["", "   ", "___", "unilag", "fed_poly"]) {
      expect(instantHost(slug), slug).not.toBe(`.${INSTANT_HOST_SUFFIX}`)
      expect(instantHost(slug), slug).not.toMatch(/^\./)
    }
  })

  it("never returns a label a hostname may not carry", () => {
    for (const slug of [
      "unilag",
      "fed_poly",
      "_fed__poly_",
      "FED_Poly",
      "  spaced out  ",
      "abcdefghijklmnopqrstuvwxyz",
      "mak.ac.ug",
    ]) {
      const label = hostLabel(slug)

      expect(label, slug).toMatch(/^[a-z0-9]([a-z0-9-]*)?$/)
      expect(label.length, slug).toBeLessThanOrEqual(INSTANT_HOST_LABEL_MAX)
    }
  })
})

/**
 * The suggestion is a different rule from the mapping on purpose, and the
 * difference is the whole point of it: a suggested slug has to be a slug the
 * API accepts. Q14 forbids both the underscore and the hyphen in a NEW slug,
 * so a suggestion that mapped separators — rather than dropping them — would
 * make the wizard 422 on its own default for every institution whose name has
 * a space in it, which is all of them.
 */
describe("the slug the wizard suggests", () => {
  it("drops the separators rather than mapping them", () => {
    expect(suggestSlug("University of Lagos")).toBe("universityoflagos")
    expect(suggestSlug("Fed Poly")).toBe("fedpoly")
    expect(suggestSlug("Fed_Poly")).toBe("fedpoly")
  })

  it("starts with a letter, whatever the name starts with", () => {
    expect(suggestSlug("7th Day Academy")).toBe("thdayacademy")
    expect(suggestSlug("  Makerere  ")).toBe("makerere")
  })

  it("stays inside what the address keeps exactly", () => {
    expect(suggestSlug("Federal University of Agriculture Abeokuta")).toBe(
      "federaluniversityofa"
    )
    expect(
      suggestSlug("Federal University of Agriculture Abeokuta")
    ).toHaveLength(INSTANT_HOST_LABEL_MAX)
  })

  it("produces a value the form's own rule accepts", () => {
    for (const name of [
      "University of Lagos",
      "Fed_Poly",
      "7th Day Academy",
      "Federal University of Agriculture Abeokuta",
      "Makerere",
    ]) {
      expect(suggestSlug(name), name).toMatch(INSTITUTION_SLUG_PATTERN)
    }
  })

  it("is its own address: the mapping leaves a suggestion alone", () => {
    for (const name of [
      "University of Lagos",
      "Fed_Poly",
      "Federal University of Agriculture Abeokuta",
    ]) {
      const slug = suggestSlug(name)

      expect(hostLabel(slug), name).toBe(slug)
    }
  })

  it("has nothing left to suggest from a name with no letters or digits", () => {
    expect(suggestSlug("———")).toBe("")
  })
})

/**
 * The refusal the API sends is the one the form states, so the form's rule
 * has to be the API's rule: "start with a letter and contain only lowercase
 * letters and digits — no underscores, no hyphens", at most twenty characters
 * (ProvisionTenantRequest, Tenant::INSTANT_HOST_LABEL_MAX).
 */
describe("what the form accepts as a new slug", () => {
  it("takes an alphanumeric label starting with a letter", () => {
    expect("unilag").toMatch(INSTITUTION_SLUG_PATTERN)
    expect("mak2").toMatch(INSTITUTION_SLUG_PATTERN)
  })

  it("refuses the underscore and the hyphen — it is an address (Q14)", () => {
    expect("fed_poly").not.toMatch(INSTITUTION_SLUG_PATTERN)
    expect("fed-poly").not.toMatch(INSTITUTION_SLUG_PATTERN)
  })

  it("refuses a leading digit and a single character", () => {
    expect("7unilag").not.toMatch(INSTITUTION_SLUG_PATTERN)
    expect("u").not.toMatch(INSTITUTION_SLUG_PATTERN)
  })

  it("stops where the address stops", () => {
    expect("a".repeat(INSTANT_HOST_LABEL_MAX)).toMatch(INSTITUTION_SLUG_PATTERN)
    expect("a".repeat(INSTANT_HOST_LABEL_MAX + 1)).not.toMatch(
      INSTITUTION_SLUG_PATTERN
    )
  })
})

/**
 * MI-044-15: the support-session dialog and the in-session frame name the
 * TENANT'S HOST, not its slug (canvas MI:4594 and MI:4541 both draw
 * `{slug}.qhub.qverselearning.org`). An operator about to act as QHub Support
 * inside somebody else's institution is told which address they are about to
 * open; a bare slug names a database, and the two are not the same string for
 * every school.
 *
 * Asserted against the source, the way InfrastructureTab.test.ts asserts its
 * own wiring: both renders sit inside components that fetch on mount, and the
 * fact under test is which expression reaches the mono line.
 */
describe("the surfaces that name a tenant's address", () => {
  const source = (file: string) =>
    readFileSync(path.resolve(process.cwd(), file), "utf8")

  it("sends the support-session dialog and frame through the mapping", () => {
    const dialog = source(
      "src/modules/platform-shared/SupportSessionDialog.tsx"
    )

    expect(dialog).toContain(
      'import { instantHost } from "@/lib/tenant/instantHost"'
    )
    expect(dialog).toContain("{instantHost(slug)}")
    expect(dialog).toContain(
      "{instantHost(slug)} · you see what their admins see"
    )
    expect(dialog).not.toContain("{slug} · you see what their admins see")
  })

  it("suggests a wizard slug through suggestSlug, never a mapped one", () => {
    const wizard = source(
      "src/modules/institutions/components/ProvisionInstitutionDialog.tsx"
    )

    expect(wizard).toContain('const suggestion = suggestSlug(nameValue ?? "")')
    expect(wizard).not.toContain('.replace(/[^a-z0-9]+/g, "_")')
    expect(wizard).not.toContain('.replace(/[^a-z0-9]+/g, "-")')
  })
})
