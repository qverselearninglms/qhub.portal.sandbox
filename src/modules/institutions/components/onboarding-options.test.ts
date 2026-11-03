import { describe, expect, it } from "vitest"

import {
  CATEGORIES_BY_TYPE,
  CATEGORY_DEFAULTS,
  INSTITUTION_TYPE_OPTIONS,
  PROGRAM_CATEGORY_OPTIONS,
  categoriesForType,
} from "@/modules/institutions/components/onboarding-options"
import {
  awardTypeSchema,
  institutionTypeSchema,
  programCategorySchema,
} from "@/modules/institutions/schemas"

/**
 * THE CONSOLE PROVISIONING WIZARD'S OWN CATEGORY REGISTER — a different one
 * from the setup wizard's `CATEGORY_PROFILES`, and deliberately worded
 * differently ("Certificate / Short courses" here, "Certificate" there).
 *
 * `PROGRAM_CATEGORY_OPTIONS` is a plain array, so a category the schema
 * admits but this list omits is NOT a type error — it is a tick box the
 * operator never sees, while the wire would accept it. Derived from the
 * schema so the sixth category cannot be half-added.
 */
describe("the provisioning wizard's category options", () => {
  const categories = programCategorySchema.options

  it("offers every category the schema admits, in the schema's order", () => {
    expect(PROGRAM_CATEGORY_OPTIONS.map((o) => o.value)).toEqual([
      ...categories,
    ])
  })

  it("gives every option words an operator can read", () => {
    for (const option of PROGRAM_CATEGORY_OPTIONS) {
      expect(option.label, option.value).not.toBe(option.value)
      expect(option.description, option.value).not.toBe("")
    }
  })

  it("has defaults for every category", () => {
    expect(Object.keys(CATEGORY_DEFAULTS).sort()).toEqual(
      [...categories].sort()
    )
  })
})

/**
 * B160 §6's four `CATEGORY_DEFAULTS` values for DIPLOMA, with the two
 * corrections B161 made to them.
 */
describe("the DIPLOMA defaults", () => {
  it("are Design's four values, with the calendar unit shouted", () => {
    expect(CATEGORY_DEFAULTS.DIPLOMA).toEqual({
      calendarUnit: "SEMESTER",
      periodsPerSession: 2,
      regulator: "NBTE",
      awards: ["DIPLOMA"],
    })
  })

  /**
   * THE AWARD IS `DIPLOMA`, AND NOT `ND`/`HND` — B161 §1's reading (a), and
   * the NEGATIVE is the assertion that matters.
   *
   * §6 gave `awards: ["ND", "HND"]`, which this field cannot hold: it is
   * `AwardType[]`, a closed vocabulary mirroring `Tenant::AWARD_TYPES`, and
   * the server validates it with `Rule::in`. Shipping §6 as written would
   * have been a type error here and a 422 on every attempt to onboard a
   * school that runs diplomas. "ND" and "HND" belong to `DIPLOMA_AWARDS`, the
   * programme create form's Award select, which writes a different column.
   *
   * Asserting the value alone would not catch a future edit that ADDED them
   * alongside, so their absence is pinned too — and that they are not even in
   * the vocabulary.
   */
  it("never carries ND or HND, which this vocabulary cannot express", () => {
    expect(CATEGORY_DEFAULTS.DIPLOMA.awards).not.toContain("ND")
    expect(CATEGORY_DEFAULTS.DIPLOMA.awards).not.toContain("HND")

    const vocabulary: readonly string[] = awardTypeSchema.options
    expect(vocabulary).toContain("DIPLOMA")
    expect(vocabulary).not.toContain("ND")
    expect(vocabulary).not.toContain("HND")
  })

  /** Every award a default names has to be one the wire accepts. */
  it("names only awards the vocabulary admits, for every category", () => {
    const vocabulary: readonly string[] = awardTypeSchema.options

    for (const [category, defaults] of Object.entries(CATEGORY_DEFAULTS)) {
      for (const award of defaults.awards) {
        expect(vocabulary, `${category} → ${award}`).toContain(award)
      }
    }
  })
})

/**
 * B160 §6's institution type, as DATA. The drawn chips are their own phase;
 * this is the vocabulary, the matrix and the fail-open helper underneath.
 */
describe("the institution types", () => {
  const types = institutionTypeSchema.options

  /**
   * THE FIVE KEYS AS LITERALS, and `MONOTECHNIC` is the one worth writing
   * out: §6 gave four types and omitted it, while §6's own intake-form canvas
   * drew it. B161 §3 settles it as the fifth.
   */
  it("are the ruled five, in the order the canvas draws them", () => {
    expect([...types]).toEqual([
      "UNIVERSITY",
      "POLYTECHNIC",
      "MONOTECHNIC",
      "COLLEGE_OF_EDUCATION",
      "SECONDARY_SCHOOL",
    ])
  })

  it("each offer a label, and one option per key in the schema's order", () => {
    expect(INSTITUTION_TYPE_OPTIONS.map((o) => o.value)).toEqual([...types])

    for (const option of INSTITUTION_TYPE_OPTIONS) {
      expect(option.label, option.value).not.toBe(option.value)
      expect(option.label, option.value).not.toBe("")
    }
  })

  it("each have a matrix row", () => {
    expect(Object.keys(CATEGORIES_BY_TYPE).sort()).toEqual([...types].sort())
  })

  /** B161 §3's final matrix, verbatim and in its drawn order. */
  it("offer exactly the ruled categories", () => {
    expect(CATEGORIES_BY_TYPE).toEqual({
      UNIVERSITY: ["DEGREE", "POSTGRADUATE", "CERTIFICATE"],
      POLYTECHNIC: ["DIPLOMA", "CERTIFICATE", "DEGREE"],
      MONOTECHNIC: ["CERTIFICATE", "DIPLOMA"],
      COLLEGE_OF_EDUCATION: ["DEGREE", "CERTIFICATE"],
      SECONDARY_SCHOOL: ["SECONDARY_SCHOOL"],
    })
  })

  /** Every category the matrix names has to be one the wizard can offer. */
  it("name no category the wizard does not have an option for", () => {
    const offered = PROGRAM_CATEGORY_OPTIONS.map((o) => o.value)

    for (const [type, categories] of Object.entries(CATEGORIES_BY_TYPE)) {
      expect(categories, type).not.toEqual([])

      for (const category of categories) {
        expect(offered, `${type} → ${category}`).toContain(category)
      }
    }
  })
})

describe("categoriesForType", () => {
  /**
   * THE PAIR THAT CARRIES THE FEATURE: a polytechnic is offered DIPLOMA and a
   * university is not. Either half alone passes against a helper that returns
   * everything, or nothing.
   */
  it("narrows a polytechnic to its own categories and a university to its", () => {
    expect(categoriesForType("POLYTECHNIC")).toContain("DIPLOMA")
    expect(categoriesForType("UNIVERSITY")).not.toContain("DIPLOMA")
  })

  it("gives a monotechnic only certificates and diplomas", () => {
    expect(categoriesForType("MONOTECHNIC")).toEqual(["CERTIFICATE", "DIPLOMA"])
  })

  /**
   * AND NO TYPE FAILS OPEN, matching `Tenant::offersCategory()` on the
   * server. A type nobody has answered means the question is open, not that
   * the answer is no — narrowing to nothing would leave an operator who has
   * not picked a type staring at an empty category list with no way to tell
   * why.
   */
  it("offers every category when no type is chosen", () => {
    const everything = PROGRAM_CATEGORY_OPTIONS.map((o) => o.value)

    expect(categoriesForType(null)).toEqual(everything)
    expect(categoriesForType(undefined)).toEqual(everything)
  })
})
