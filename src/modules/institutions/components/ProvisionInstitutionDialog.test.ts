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
