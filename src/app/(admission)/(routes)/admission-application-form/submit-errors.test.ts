import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import { FormStep, STEP_FIELDS, firstStepWithError } from "./types/form-types"

/**
 * Submitting an application that fails validation has to SAY what is wrong.
 *
 * Reported from the field: "submission keeps saying to review all errors,
 * without stating the exact errors that are preventing the submission from
 * going". It was not a validation bug — the rules were right and the
 * messages existed. Submit validates the WHOLE form from the Review step, so
 * every message `setError` wrote landed on a step that was not mounted, and
 * the only complete list went to `console.warn`. The applicant was told to
 * fix errors they could not see, on a page that showed none.
 *
 * The fix is to move to the first step that owns a failing answer, which
 * makes those messages visible where they belong, and to name it in the
 * toast. `firstStepWithError` is the part that can be wrong, so it is a
 * function rather than three lines inside a hook this suite cannot render
 * (node environment, no React plugin — see process-admission/payment-path).
 */

const ACTIVE = [
  FormStep.PERSONAL_INFO,
  FormStep.NEXT_OF_KIN,
  FormStep.DOCUMENTS,
  FormStep.REVIEW,
]

describe("firstStepWithError", () => {
  it("finds the step that owns the failing answer", () => {
    expect(firstStepWithError(new Set(["next_of_kin_name"]), ACTIVE)).toBe(
      FormStep.NEXT_OF_KIN
    )
  })

  it("returns the EARLIEST failing step, not just any of them", () => {
    /*
     * The discriminating case for ordering: a person sent to the last step
     * with an error would fix it, submit again, and be sent backwards. The
     * set is deliberately given later-step-first so an implementation that
     * iterates the failures instead of the steps fails here.
     */
    expect(
      firstStepWithError(
        new Set(["passport", "next_of_kin_name", "state_of_origin"]),
        ACTIVE
      )
    ).toBe(FormStep.PERSONAL_INFO)
  })

  it("skips a step this applicant never sees", () => {
    /*
     * Sponsor fields are real fields on a real step, but a candidate with no
     * sponsor never has that step in their active list. Sending them to it
     * would be worse than saying nothing, which is why the active list is
     * passed in rather than read from the full set of steps.
     */
    expect(STEP_FIELDS[FormStep.SPONSOR_INFO]).toContain("sponsor_name")
    expect(
      firstStepWithError(new Set(["sponsor_name"]), ACTIVE)
    ).toBeUndefined()
  })

  it("returns undefined when no step owns the answer at all", () => {
    // Both invisible AND unreachable: the caller has to name it instead.
    expect(firstStepWithError(new Set(["not_a_field"]), ACTIVE)).toBeUndefined()
  })

  it("returns undefined when nothing failed", () => {
    expect(firstStepWithError(new Set(), ACTIVE)).toBeUndefined()
  })
})

const HOOK = readFileSync(
  path.join(
    process.cwd(),
    "src/app/(admission)/(routes)/admission-application-form/hooks/useAdmissionForm.ts"
  ),
  "utf8"
)

describe("the submit handler", () => {
  it("moves to the failing step so the messages become visible", () => {
    expect(HOOK).toContain(
      "const firstBadStep = firstStepWithError(failed, activeSteps)"
    )
    expect(HOOK).toContain("setCurrentStep(firstBadStep)")
  })

  it("no longer tells people to fix errors without naming where", () => {
    // The exact sentence that was reported. Its absence is the fix.
    expect(HOOK).not.toContain(
      "Please review and fix all errors before submitting."
    )
  })

  it("does not rely on the console for the only full list", () => {
    expect(HOOK).not.toContain('"Submission validation errors:"')
  })

  it("quotes a form-level rule, which no field can display", () => {
    expect(HOOK).toContain('toast.error(formLevel.join(" "))')
  })
})
