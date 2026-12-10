import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  personalInfoSchema,
  qualificationFieldsSchema,
  sponsorInfoSchema,
} from "../schema/admission-schema"
import { DEFAULT_FORM_VALUES } from "../types/form-types"

/**
 * B204 ask 5 — the four yes/no questions, as a drawn radio pair.
 *
 * The behaviour that needed the data model changed is "No preselection": a
 * boolean defaulting to `false` draws No already chosen and records an answer
 * nobody gave, which then rides to the API as a real `false`. So these fields
 * are `boolean | null`, null meaning unanswered.
 */

const read = (p: string) => readFileSync(path.join(process.cwd(), p), "utf8")
const A = "src/app/(admission)/(routes)/admission-application-form"

describe("an unanswered question", () => {
  it("is the default, so nothing is preselected", () => {
    expect(DEFAULT_FORM_VALUES.has_disability).toBeNull()
    expect(DEFAULT_FORM_VALUES.has_sponsor).toBeNull()
    expect(DEFAULT_FORM_VALUES.awaiting_result).toBeNull()
    expect(DEFAULT_FORM_VALUES.agreeToTerms).toBeNull()
  })

  it("defaults to Yes only for the next of kin, as B204 ruled", () => {
    expect(DEFAULT_FORM_VALUES.is_next_of_kin_primary_contact).toBe(true)
  })

  it("is refused, with the ruled words", () => {
    const result = personalInfoSchema.safeParse({
      ...DEFAULT_FORM_VALUES,
      has_disability: null,
    })

    expect(result.success).toBe(false)
    const said = result.success
      ? []
      : result.error.issues
          .filter((i) => i.path[0] === "has_disability")
          .map((i) => i.message)
    expect(said).toContain("Choose Yes or No.")
  })

  it("cannot be submitted, which is what keeps null off the wire", () => {
    // The API has these as ['required','boolean'] and Laravel's boolean rule
    // takes neither null nor "" — so the form must never get that far.
    expect(
      qualificationFieldsSchema.safeParse({ awaiting_result: null }).success
    ).toBe(false)
  })
})

describe("No is a real answer", () => {
  it("is accepted, not mistaken for unanswered", () => {
    // The case a `||` would have broken: `false` has to stay selected and has
    // to pass validation.
    expect(
      qualificationFieldsSchema.safeParse({ awaiting_result: false }).success
    ).toBe(true)
  })

  it("does not drag in the fields the Yes branch guards", () => {
    // has_sponsor === false must not demand sponsor details.
    const result = sponsorInfoSchema.safeParse({
      ...DEFAULT_FORM_VALUES,
      has_sponsor: false,
    })

    expect(result.success).toBe(true)
  })

  it("still demands them on Yes", () => {
    // Control: the branch exists and this is what trips it.
    const result = sponsorInfoSchema.safeParse({
      ...DEFAULT_FORM_VALUES,
      has_sponsor: true,
      sponsor_name: "",
    })

    expect(result.success).toBe(false)
  })
})

describe("an unanswered gate does not fire the branch behind it", () => {
  const schema = read(`${A}/schema/admission-schema.ts`)

  it("tests awaiting_result with === false, never with !", () => {
    /*
     * `!null` is true, so `if (!data.awaiting_result)` would have demanded
     * every exam-sitting field before the applicant had said whether their
     * results were even out — six misleading errors instead of the one true
     * one. The question carries its own refusal, so the form still cannot be
     * submitted unanswered.
     */
    expect(schema).toContain("if (data.awaiting_result === false)")
    expect(schema).not.toMatch(/if \(!data\.awaiting_result\)/)
  })

  it("has no negated read of these fields left anywhere", () => {
    for (const file of [
      "components/steps/ReviewStep.tsx",
      "components/steps/SponsorInfoStep.tsx",
      "services/application-submit.service.ts",
    ]) {
      const body = read(`${A}/${file}`)
      expect(body).not.toMatch(
        /!values\.awaiting_result|!hasSponsor|!values\.has_/
      )
    }
  })
})

describe("the switch is gone and nothing hand-rolls one", () => {
  it("exports no FormSwitch, because all five call sites moved", () => {
    const fields = read(`${A}/components/FormFields.tsx`)

    expect(fields).not.toContain("FormSwitch")
    // And the primitive it wrapped goes with it.
    expect(fields).not.toMatch(/from "@\/components\/ui\/switch"/)
  })

  it("keeps a selected No selected", () => {
    const fields = read(`${A}/components/FormFields.tsx`)

    // `value={value || null}` would treat `false` as unanswered and clear the
    // selection the applicant just made. Only `??` distinguishes them.
    expect(fields).toContain("value={value ?? null}")
  })

  it("leaves no Switch in the review step either", () => {
    const review = read(`${A}/components/steps/ReviewStep.tsx`)

    expect(review).not.toMatch(/<Switch[\s/>]/)
    expect(review).toContain("<FormYesNo")
  })

  it("folds the program step's duplicated envelope into FormSelect", () => {
    const program = read(`${A}/components/steps/ProgramSelectionStep.tsx`)

    // It bypassed FormSelect because programId is numeric; `numeric` does that
    // conversion inside the component now.
    expect(program).toContain("numeric")
    expect(program).not.toMatch(/<SelectTrigger/)
    // No hand-written asterisks or bare <label> left.
    expect(program).not.toMatch(/<span className="text-destructive">\*<\/span>/)
    expect(program).not.toMatch(/<label className="text-sm font-medium">/)
    expect(program).toContain("<FieldLabelRow")
  })
})
