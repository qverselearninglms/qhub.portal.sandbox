import { describe, expect, it } from "vitest"

import {
  CATEGORY_DEFAULTS,
  PROGRAM_CATEGORY_OPTIONS,
} from "@/modules/institutions/components/onboarding-options"
import {
  awardTypeSchema,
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
