import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import { REVIEW_STEP_LABEL } from "@/modules/institutions/components/WizardReview"
import {
  feesStepNote,
  PROVISIONED_DONE,
  WIZARD_STEP_FIELDS,
  WIZARD_STEPS,
} from "@/modules/institutions/wizardAdmin"

/**
 * THE CANVAS'S FOURTH WIZARD STEP — Fees & contract.
 *
 * `Marketing Intelligence.dc.html` draws five steps and the fourth is an
 * `<iframe>` of the Fees & contract screen, carrying one drawn sentence.
 * Production had no equivalent at all, so a school was provisioned and its
 * fees were somebody's later errand.
 *
 * THE STEP IS SPLIT IN TWO, AND B140 §4 IS WHY.
 *
 * The BUILDER cannot run where the step is drawn. `fee_contracts` is a TENANT
 * table and the school's database does not exist until provisioning builds it
 * — which Review triggers after this step — and the builder writes on every
 * chip press. So the builder runs at the first moment it can: the instant the
 * run SUCCEEDS, on the tenant that now exists.
 *
 * The ANSWERS do not need a tenant, and §4 says Review must list them back
 * ("one line per active fee"), which is only possible if the wizard holds
 * them. So step 4 collects the three facts §4 names, Review reads them back,
 * and `ContractFeeProvisioner` applies them as it creates the rows.
 *
 * Four things therefore have to stay true, and each has a test below:
 *  - the post-provision sentence is the canvas's, character for character;
 *  - the builder is reachable ONLY from a succeeded run, never from a failed,
 *    paused or timed-out one, because those have no tenant to bill;
 *  - step 4 is a step of the FORM, at §1's position, with Review after it;
 *  - the bar and the footer read the same list, which is what §1 rules.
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

describe("B140 §1 · where the step sits in the form", () => {
  /*
   * §1's five, in §1's order. The labels are the table's verbatim, and the
   * list is what the bar draws AND what the footer counts.
   */
  it("is the fourth of five steps, with Review last", () => {
    expect([...WIZARD_STEPS, REVIEW_STEP_LABEL]).toEqual([
      "Identity & admin",
      "Academics",
      "Platform & website",
      "Fees & contract",
      "Review",
    ])
  })

  /*
   * ONE LIST, WHICH IS THE WHOLE OF §1's COMPLAINT.
   *
   * Production drew seven chips from `STEPPER` over a footer that counted
   * `STEPS` — "Step 1 of 6" under a bar of seven. §1 rules the footer "is
   * computed from the same list the bar draws, so the two can't disagree
   * again", so there is one array and both read it. A second array is the
   * regression this pins.
   */
  it("draws the bar and counts the footer from the same array", () => {
    expect(dialog).toContain("{STEPS.map((label, i) => (")
    expect(dialog).toContain("Step {step + 1} of {STEPS.length}")
    expect(dialog).not.toContain("STEPPER.map")
    expect(dialog).not.toContain("const STEPPER")
  })

  /*
   * THE FIELDS ARE INDEXED BY THE SAME LIST, so a step added or moved without
   * its row would validate another step's fields. Four collecting steps, four
   * rows; Review collects nothing and has none.
   */
  it("has one field group per collecting step", () => {
    expect(WIZARD_STEP_FIELDS).toHaveLength(WIZARD_STEPS.length)
    expect(WIZARD_STEP_FIELDS[3]).toEqual(["contractFees"])
  })

  /**
   * §1: "On step 5 the button reads 'Provision tenant'."
   *
   * Matched on the ternary's arm rather than on the bare string, because the
   * old label is quoted in the comment beside it — a prose mention is not a
   * drawn label, and a scan that cannot tell them apart fails on its own
   * explanation.
   */
  it("reads Provision tenant on the last step", () => {
    expect(dialog).toContain('? "Provision tenant"')
    expect(dialog).not.toContain('? "Provision institution"')
  })

  it("still puts submit on the last step and nowhere else", () => {
    expect(dialog).toContain("const isLastStep = step === STEPS.length - 1")
  })
})
