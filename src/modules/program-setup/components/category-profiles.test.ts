import { describe, expect, it } from "vitest"

import {
  CATEGORY_ORDER,
  CATEGORY_PROFILES,
} from "@/modules/program-setup/components/category-profiles"
import {
  DURATION_UNIT_BY_CATEGORY,
  programCategorySchema,
} from "@/modules/program-setup/schemas"

/**
 * THE SETUP WIZARD'S CATEGORY REGISTER, AND WHY THIS FILE EXISTS.
 *
 * B160 §6 added DIPLOMA as a fifth category, and adding it to the schema
 * reddened NOTHING in this module — there was no test file here at all, and
 * nothing anywhere enumerated these structures. Three of them are
 * compiler-enforced `Record<ProgramCategory, …>`, so a missing member is a
 * type error; `CATEGORY_ORDER` is a plain ordered array, where a missing
 * member is not an error but a card the wizard never draws.
 *
 * EVERY COUNT AND SET HERE IS DERIVED FROM `programCategorySchema`, never
 * written out. A literal list would have to be edited by whoever adds the
 * sixth category — which is exactly the edit that gets missed, and a stale
 * count equal to the new total inverts the claim it was making.
 */
describe("the setup wizard's category register", () => {
  const categories = programCategorySchema.options

  it("draws a card for every category the schema admits, in the schema's order", () => {
    expect(CATEGORY_ORDER).toEqual([...categories])
  })

  it("has a profile for every category, and none it does not admit", () => {
    expect(Object.keys(CATEGORY_PROFILES).sort()).toEqual(
      [...categories].sort()
    )
  })

  it("knows a duration unit for every category", () => {
    expect(Object.keys(DURATION_UNIT_BY_CATEGORY).sort()).toEqual(
      [...categories].sort()
    )
  })

  /** Every card needs words; an unlabelled one renders a shouted constant. */
  it("gives every category a label and a description", () => {
    for (const key of categories) {
      expect(CATEGORY_PROFILES[key].label, key).not.toBe("")
      expect(CATEGORY_PROFILES[key].description, key).not.toBe("")
      expect(CATEGORY_PROFILES[key].label, key).not.toBe(key)
    }
  })
})

/**
 * B160 §6's nine `CategoryProfile` values for DIPLOMA, pinned as literals.
 *
 * §6 gave eight and B161's reading (ii) confirmed the ninth
 * (`defaultSchemeType`) explicitly rather than leaving it inferred from "the
 * same scheme type as DEGREE".
 */
describe("the DIPLOMA profile", () => {
  it("is Design's nine values and not DEGREE's", () => {
    expect(CATEGORY_PROFILES.DIPLOMA).toEqual({
      label: "Diploma (ND / HND)",
      description:
        "Years with year-groups, credit units and a classed CGPA. National and Higher National Diplomas.",
      courseTerm: "Course",
      structureHint: "Faculty / school → Department",
      usesCreditUnits: true,
      usesLevels: true,
      showsAccreditation: true,
      defaultSchemeType: "CREDIT_WEIGHTED_GPA",
      gpaIsOptIn: false,
    })
  })

  /**
   * IT IS FOURTH, and the position is as much of the ruling as the
   * membership: "Degree · Postgraduate · Certificate · Diploma · Secondary
   * school". The ordered assertion above would catch a misplacement too; this
   * names the index so a failure reads as a position bug rather than a set
   * one.
   */
  it("sits fourth in the drawn order", () => {
    expect(CATEGORY_ORDER.indexOf("DIPLOMA")).toBe(3)
  })

  /**
   * AND IT ASKS IN YEARS — §6 describes the category as "Years with
   * year-groups", and an ND is two years. THE PAIR IS THE POINT: a diploma
   * must not inherit CERTIFICATE's weeks, which is the conversion that makes
   * the certificate create path post 0.15 and 422.
   */
  it("asks for a duration in years, not weeks", () => {
    expect(DURATION_UNIT_BY_CATEGORY.DIPLOMA.label).toBe("years")
    expect(DURATION_UNIT_BY_CATEGORY.DIPLOMA.toYears(2)).toBe(2)
    expect(DURATION_UNIT_BY_CATEGORY.CERTIFICATE.label).toBe("weeks")
  })
})
