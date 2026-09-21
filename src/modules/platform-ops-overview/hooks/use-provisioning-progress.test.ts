import { describe, expect, it } from "vitest"

import type { ProvisioningProgress } from "@/modules/platform-ops-overview/hooks/use-provisioning-progress"

/**
 * The status union has to name every state the endpoint can hand back.
 *
 * It did not. `PAUSED_AWAITING_CREDENTIAL` was missing, so the type said a
 * paused run was unreachable while the API returned one — which is why tsc
 * stayed silent about the Operations page having no chip for it. A union that
 * under-reports cannot fail a build; it just makes the next reader wrong.
 *
 * Pinned in both directions on purpose. Forward alone would let the union grow
 * a sixth member in silence, which is the same failure again with a different
 * literal in it.
 *
 * Type-only import, so nothing here pulls react-query into a node test.
 */

type Status = ProvisioningProgress["status"]

/**
 * What `TenantProvisioningRun::progress()` can put in `status`.
 *
 * It returns `$this->status` unmapped, so this is the model's own constant
 * list (TenantProvisioningRun.php:27-42) minus the one value this endpoint
 * cannot reach — see the TIMED_OUT case below.
 */
const REACHABLE = [
  "QUEUED",
  "RUNNING",
  "PAUSED_AWAITING_CREDENTIAL",
  "SUCCEEDED",
  "FAILED",
] as const

type Listed = (typeof REACHABLE)[number]

/** Anything the union carries that the list above forgot. Should be `never`. */
type Unlisted = Exclude<Status, Listed>

describe("ProvisioningProgress['status']", () => {
  it("accepts every status the API can return", () => {
    // tsc is the assertion: a literal missing from the union fails this
    // annotation at compile time, and the expect only proves the list ran.
    const reachable: readonly Status[] = REACHABLE

    expect(reachable).toContain("PAUSED_AWAITING_CREDENTIAL")
    expect(reachable).toHaveLength(5)
  })

  it("carries nothing the API cannot return", () => {
    // Bracketed so the conditional does not distribute: `[never] extends
    // [never]` is the check that actually means "empty".
    const noneUnlisted: [Unlisted] extends [never] ? true : false = true

    expect(noneUnlisted).toBe(true)
  })

  it("spells the paused status the way the API stores it", () => {
    // Verbatim TenantProvisioningRun::STATUS_PAUSED. The Operations page keys
    // its chip map on this exact string, so a typo here would be a silent
    // fallthrough to the neutral pill rather than a failure.
    const paused: Status = "PAUSED_AWAITING_CREDENTIAL"

    expect(paused).toBe("PAUSED_AWAITING_CREDENTIAL")
  })

  it("leaves out TIMED_OUT, which this endpoint cannot reach", () => {
    // TenantProvisioningRun::STATUS_TIMED_OUT exists, but expirePausedRuns()
    // deletes the tenant in the same breath as it sets the status, and the
    // foreign key is SET NULL — so the run is detached and
    // GET /platform/tenants/{tenant}/provisioning, which both binds a tenant
    // and filters on tenant_id, can never return it. Naming it here would
    // make the union claim a state this hook cannot observe.
    const timedOut = "TIMED_OUT"

    expect(REACHABLE as readonly string[]).not.toContain(timedOut)
  })
})
