import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

/**
 * This suite has no JSX runner (vitest.config.ts), so nothing renders the
 * dialog. What it pins is the dialog's own wiring of "Retry as-is": that the
 * button re-runs the run the tenant already has, and that nothing about the
 * wizard's answers is kept around to be sent a second time.
 *
 * It used to pin the opposite — a `retryPayload` helper and a `submitted`
 * payload kept on the dialog, resubmitted to the register endpoint. That
 * resubmit could not work: it carried the same slug and domain, and a FAILED
 * build frees neither. Both are gone, and these tests are what stops them
 * coming back.
 *
 * The request the retry actually makes is pinned next to the hook, in
 * wizardAdmin.test.ts.
 */
const code = readFileSync(
  path.resolve(
    process.cwd(),
    "src/modules/institutions/components/ProvisionInstitutionDialog.tsx"
  ),
  "utf8"
)
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

describe("the dialog's wiring of the retry", () => {
  it("retries through the retry mutation, named on the run's tenant", () => {
    expect(code).toMatch(/const retry = useRetryProvisioning\(provisioningId\)/)
    expect(code).toMatch(/onRetry=\{/)
    expect(code).toMatch(/if \(retry\.isPending\) return\s*retry\.mutate\(\)/)
  })

  it("sends the retry no arguments at all", () => {
    // mutate() with a payload is the shape this button must never grow back:
    // the answers belong to the run, not to the form behind the panel.
    expect(code).not.toMatch(/retry\.mutate\(\s*[^)\s]/)
    expect(code).not.toMatch(/retry\.mutateAsync/)
  })

  it("keeps no payload to resubmit, and has no helper for building one", () => {
    expect(code).not.toMatch(/retryPayload/)
    expect(code).not.toMatch(/submitted/)
  })

  it("leaves the register path to the submit alone", () => {
    expect(code).toMatch(
      /const send = async \(payload: ProvisionInstitutionPayload\)/
    )
    expect(code).toMatch(/provision\.mutateAsync\(payload,/)
    expect(code).toMatch(/await send\(provisionPayload\(values\)\)/)
    // One call site, and it is the wizard's own submit — the retry is no
    // longer routed through it.
    expect(code.match(/send\(/g)).toHaveLength(1)
  })
})

/**
 * Bundle 67 ruling 36 (README:1531-1534): "Custom host: editable input,
 * default lms.{officialDomain}, sits in the Platform step under the
 * official-domain field, helper ...". The input, the default and the
 * placement already shipped under D-15; what the ruling adds is the helper,
 * and what it must not lose is the placement.
 */
describe("the custom host field ruling 36 settles", () => {
  /** The Platform step's own block — the first of the wizard's five. */
  const platformStep = code.slice(
    code.indexOf("{step === 0 && ("),
    code.indexOf("{step === 1 && (")
  )

  it("keeps the host field in the Platform step, under the official domain", () => {
    expect(platformStep).not.toBe("")

    const official = platformStep.indexOf("label={OFFICIAL_DOMAIN_LABEL}")
    const host = platformStep.indexOf("label={HOST_LABEL}")

    expect(official).toBeGreaterThan(-1)
    expect(host).toBeGreaterThan(official)
  })

  it("carries the ruled helper as the field's hint", () => {
    expect(platformStep).toMatch(
      /label=\{HOST_LABEL\}\s*hint=\{hostHint\(slugValue\)\}/
    )
    // The sentence itself lives beside the ruling it was lifted from; the
    // dialog reaches for it rather than retyping it into the JSX.
    expect(code).toMatch(/\n {2}hostHint,\n/)
    expect(code).not.toContain("Where staff and students sign in.")
    expect(code).not.toContain("The address students and staff will use.")
  })

  it("leaves the editable input and the lms.{officialDomain} default alone", () => {
    expect(platformStep).toMatch(
      /register\("domain",\s*\{\s*onChange: \(\) => setDomainTouched\(true\),\s*\}\)\}\s*placeholder=\{HOST_PLACEHOLDER\}/
    )
    expect(code).toMatch(
      /const suggestion = customHostDefault\(officialDomain\)/
    )
  })
})

/**
 * The other half of the timed-out run's drawn line: "Start the wizard again;
 * the form's answers are kept for 30 days and prefill" (MI:3543). Starting
 * the wizard again is this dialog opening, so the read hangs off the trigger
 * itself; the mapping is tested beside the service it lives in.
 */
describe("the wizard's prefill from a lapsed onboarding", () => {
  it("reads the runs list when the wizard opens", () => {
    expect(code).toMatch(/onClick=\{\(\) => void openWizard\(\)\}/)
    expect(code).toMatch(/queryFn: \(\) => provisioningRunsService\.list\(\)/)
    expect(code).toMatch(/prefill = prefillFromRuns\(page\.data\)/)
  })

  /*
   * The list takes the onboarding permission, not the reading one. A refusal
   * leaves the wizard empty, which is what it was before — so there is
   * nothing to retry and nothing to report.
   */
  it("treats a refusal as nothing to prefill with, not as an error", () => {
    expect(code).toMatch(/retry: false/)
    expect(code).toMatch(/\} catch \{\s*return\s*\}/)
    expect(code).not.toMatch(/toast\.\w+\([^)]*prefill/i)
  })

  it("restores the answers into the wizard's own defaults", () => {
    expect(code).toMatch(
      /form\.reset\(\s*\{ \.\.\.form\.getValues\(\), \.\.\.prefill\.values \},\s*\{\s*keepDefaultValues: true,?\s*\}\s*\)/
    )
  })

  /*
   * The guard reads the form's own values: react-hook-form keeps isDirty
   * current only for a form that subscribed to it during render, and this
   * one has not — a handler reading that flag would be reading a false.
   */
  it("never restores over a form the operator has typed in", () => {
    expect(code).toMatch(
      /const started = WIZARD_STEP_FIELDS\[0\]\.some\(\s*\(field\) => \(form\.getValues\(field\) \?\? ""\) !== ""\s*\)/
    )
    expect(code).toMatch(/if \(prefill === null \|\| started\) return/)
    expect(code).not.toMatch(/formState\.isDirty/)
  })

  // Restored answers are the operator's own: the three suggestion effects
  // stop at their "touched" flag, and a remembered host reopens its section.
  it("stops the wizard's suggestions running over them", () => {
    expect(code).toMatch(/setDomainTouched\(true\)/)
    expect(code).toMatch(/setProfileTouched\(true\)/)
    expect(code).toMatch(
      /setDedicated\(prefill\.values\.dbHost !== undefined\)/
    )
  })

  /*
   * The slug is the one restored answer that can fail to arrive: the mapper
   * leaves out a slug the narrowed rule refuses. The flag follows whether an
   * answer actually came back, so the suggestion runs off the restored name
   * in that case rather than leaving a required field the operator never
   * typed empty and unexplained.
   */
  it("lets the slug suggestion run when no slug was restored", () => {
    const opener = /const openWizard = async \(\) => \{([\s\S]*?)\n  \}/.exec(
      code
    )?.[1]

    expect(opener).toMatch(
      /setSlugTouched\(prefill\.values\.slug !== undefined\)/
    )
    // The flag the field's own onChange sets is not the flag the prefill
    // sets: an unconditional true here is what left the operator with an
    // empty required slug no suggestion would ever fill.
    expect(opener).not.toMatch(/setSlugTouched\(true\)/)
  })

  /*
   * Closing puts every one of them back, so the next open is a fresh wizard
   * that offers the kept answers again rather than one wearing the last one.
   *
   * close()'s `form.reset()` empties the wizard only because the prefill's
   * reset kept the form's defaultValues — hence the assertion above; without
   * it this one passes while the wizard still opens full.
   */
  it("clears the flags it set when the wizard closes", () => {
    const closer = /const close = \(\) => \{([\s\S]*?)\n  \}/.exec(code)?.[1]

    expect(closer).toMatch(/form\.reset\(\)/)
    expect(closer).toMatch(/setSlugTouched\(false\)/)
    expect(closer).toMatch(/setDomainTouched\(false\)/)
    expect(closer).toMatch(/setProfileTouched\(false\)/)
    expect(closer).toMatch(/setDedicated\(false\)/)
  })

  /* The secret the wizard never collects stays uncollected. */
  it("adds no password field to the form", () => {
    expect(code).not.toMatch(/dbPassword/)
    expect(code).not.toMatch(/adminPassword/)
  })
})
