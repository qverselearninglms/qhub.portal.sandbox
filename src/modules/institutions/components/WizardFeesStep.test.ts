import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import { REVIEW_STEP_LABEL } from "@/modules/institutions/components/WizardReview"
import {
  feesStepNote,
  PROVISIONED_DONE,
} from "@/modules/institutions/wizardAdmin"

/**
 * THE CANVAS'S FOURTH WIZARD STEP — Fees & contract.
 *
 * `Marketing Intelligence.dc.html` draws five steps and the fourth is an
 * `<iframe>` of the Fees & contract screen, carrying one drawn sentence.
 * Production had no equivalent at all, so a school was provisioned and its
 * fees were somebody's later errand.
 *
 * WHAT IS WORTH PINNING IS WHERE IT RUNS, because it cannot run where it is
 * drawn. `fee_contracts` is a TENANT table and the school's database does not
 * exist until provisioning builds it — which the canvas's own Review step
 * triggers AFTER this one. So the step runs at the first moment it can: the
 * instant the run SUCCEEDS, on the tenant that now exists.
 *
 * Three things therefore have to stay true, and each has a test below:
 *  - the sentence is the canvas's, character for character;
 *  - the step is reachable ONLY from a succeeded run, never from a failed,
 *    paused or timed-out one, because those have no tenant to bill;
 *  - Review is still the last step of the FORM, so adding this did not
 *    renumber the steps or displace the submit.
 *
 * Read off the source for the wiring, as the Review step's own spec does:
 * the branch is a ternary in a 1,700-line component and rendering the whole
 * dialog to assert on it would pin the dialog, not the decision.
 */

const dialog = readFileSync(
  path.join(
    process.cwd(),
    "src/modules/institutions/components/ProvisionInstitutionDialog.tsx"
  ),
  "utf8"
)

describe("the drawn sentence", () => {
  it("is MI:4204's, character for character", () => {
    expect(feesStepNote("Ebonyi State University")).toBe(
      "Pick the fees Qverse collects for Ebonyi State University: whose money " +
        "each one is, when it's raised and what it unlocks. Publish here, or " +
        "continue with a draft and publish from the institution drawer → " +
        "Fees & contract."
    )
  })

  /*
   * The canvas is HTML, so its copy carries `&amp;` and `→` as entities. A
   * lift that pasted the escaped form would draw "Fees &amp; contract" on the
   * screen, and the arrow is part of the drawn path, not decoration.
   */
  it("carries a real ampersand and a real arrow, not entities", () => {
    const note = feesStepNote("X")

    expect(note).toContain("Fees & contract.")
    expect(note).not.toContain("&amp;")
    expect(note).toContain("→")
    expect(note).not.toContain("-&gt;")
  })

  it("names the school the operator typed", () => {
    expect(feesStepNote("Kaduna State University")).toContain(
      "collects for Kaduna State University:"
    )
  })
})

describe("where it runs", () => {
  /*
   * THE GUARD IS THE WHOLE POINT. A failed, paused or timed-out run has no
   * usable tenant — a rollback drops the half-built database — so offering a
   * contract screen for one would read a table that is not there.
   */
  it("is reachable only from a SUCCEEDED run", () => {
    expect(dialog).toContain(
      'useProvisioningProgress(provisioningId).data?.status === "SUCCEEDED"'
    )
    expect(dialog).toMatch(
      /onDone=\{\s*provisioned && provisioningId !== null\s*\?\s*\(\) => setFeesFor\(provisioningId\)\s*:\s*close\s*\}/
    )
  })

  it("mounts the real contract screen, not a second copy of it", () => {
    expect(dialog).toContain(
      'import { FeesContractTab } from "@/modules/institutions/drawer/FeesContractTab"'
    )
    expect(dialog).toMatch(/<FeesContractTab\s+tenantId=\{feesFor\}/)
  })

  it("closes with the drawn word rather than a new one", () => {
    expect(PROVISIONED_DONE).toBe("Done")
    expect(dialog).toContain("{PROVISIONED_DONE}")
  })
})

describe("what it did not disturb", () => {
  /*
   * Review stays the last step of the FORM. The step list drives
   * WIZARD_STEP_FIELDS by index, so inserting a step would have renumbered
   * every per-step validation — and the submit lives on the last one.
   */
  it("leaves the form's step list exactly as it was", () => {
    expect(dialog).toContain(
      "const STEPS = [...WIZARD_STEPS, REVIEW_STEP_LABEL]"
    )
    expect(REVIEW_STEP_LABEL).toBe("Review")
  })

  /*
   * THE CHIP IS DRAWN, and the first lift of this got it wrong.
   *
   * It shipped with no chip, on the reasoning that the stepper is replaced by
   * the provisioning panel by the time the step runs. True, and beside the
   * point: the operator walks the form first, and a step that appears only
   * after they have finished is one they never knew was coming. It was
   * reported missing within the hour.
   *
   * So the stepper draws one more entry than the form navigates. The split is
   * the thing to pin: `STEPS` stays the form's, `STEPPER` is what is drawn.
   */
  it("draws the step as the path's last chip, without joining the form's steps", () => {
    expect(dialog).toContain("const STEPPER = [...STEPS, FEES_STEP_LABEL]")
    expect(dialog).toContain("{STEPPER.map((label, i) => (")

    // Navigation still reads the shorter list: submit must not move.
    expect(dialog).toContain("const isLastStep = step === STEPS.length - 1")
  })
})
