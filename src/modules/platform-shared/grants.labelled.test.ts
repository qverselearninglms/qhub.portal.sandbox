import { describe, expect, it } from "vitest"

import { GRANT_LABELS } from "@/modules/platform-fee-collection/drawn"

/**
 * B144 §A2 — "Every grant a console route checks gets a label; a test asserts
 * there are no gaps."
 *
 * ===================================================================
 * THIS IS THAT TEST, IN THE ONLY HONEST FORM AVAILABLE
 * ===================================================================
 * §A2 rules the requirement and words exactly ONE of the labels it needs
 * (`institutions.update` → "Institutions · edit"). Thirty-seven grants a
 * console route gates on have no drawn label, and authoring them here is the
 * one thing this codebase does not do.
 *
 * So the test asserts the two halves that ARE true today and names the gap
 * precisely:
 *
 *  1. every label in the table maps to a grant a route actually checks — no
 *     strays, which is the half of "no gaps" that is fully satisfiable now;
 *  2. the unlabelled remainder is EXACTLY the 37 below.
 *
 * The second is a shrinking list and the signal runs the right way: the day
 * Design words one of the 37, this test reddens until its label lands, and the
 * day all 37 land the list is empty and §A2 is met in full. A test asserting
 * "no gaps" outright would simply have been red for months and been skipped.
 *
 * ===================================================================
 * WHY THE GRANT LIST IS COMMITTED AND NOT DERIVED
 * ===================================================================
 * It comes from the API repo's route table —
 * `grep -o "platform\.can:[a-z_.]*" routes/api/platform.php | sort -u` —
 * which a frontend test cannot read. So it is a fixture, generated from that
 * command and pasted, and the 44th match it reports is dropped: `platform
 * .can:a,b` is a docblock example of the OR form, not a grant.
 *
 * ===================================================================
 * AND ONE CONSEQUENCE OF SEQUENCING, RECORDED HERE
 * ===================================================================
 * §A2 also withdraws the `MissingPermissionBanner` treatment, which today
 * shows the raw grant key. Withdrawing it BEFORE the 37 labels land would
 * replace a precise key with `GRANT_UNLABELLED` ("Your role can't do this.
 * Ask a platform owner to check your role.") on 37 of 43 refusal paths —
 * strictly less useful than what ships. The banner therefore stays until the
 * labels exist, and that order is raised with Design rather than decided
 * here.
 */

/** Every grant a console route gates on — 43 of them. */
export const CONSOLE_ROUTE_GRANTS = [
  "activity.read",
  "announcements.manage",
  "anomalies.manage",
  "audit.read",
  "billing.manage",
  "billing.read",
  "contracts.manage",
  "contracts.publish",
  "contracts.read",
  "data.export",
  "incidents.manage",
  "infrastructure.manage",
  "infrastructure.read",
  "institutions.create",
  "institutions.read",
  "institutions.suspend",
  "institutions.update",
  "media.manage",
  "media.read",
  "metrics.read",
  "programmes.manage",
  "programmes.read",
  "regforms.manage",
  "regforms.read",
  "reports.manage",
  "reports.read",
  "roles.manage",
  "settlements.issue",
  "settlements.read",
  "settlements.remit",
  "sites.manage",
  "sites.publish",
  "sites.view",
  "tasks.manage",
  "tasks.read",
  "team.manage",
  "team.read",
  "tenant.access",
  "tenant_data.import",
  "tenant_data.read",
  "tickets.manage",
  "tickets.read",
  "upgrades.manage",
] as const

/** The 37 §A2 rules must have a label and B144 does not word. */
const UNWORDED = [
  "activity.read",
  "announcements.manage",
  "anomalies.manage",
  "audit.read",
  "billing.manage",
  "billing.read",
  "contracts.manage",
  "contracts.publish",
  "data.export",
  "incidents.manage",
  "infrastructure.manage",
  "institutions.create",
  "institutions.read",
  "institutions.suspend",
  "media.manage",
  "media.read",
  "metrics.read",
  "programmes.manage",
  "programmes.read",
  "reports.manage",
  "reports.read",
  "roles.manage",
  "settlements.issue",
  "settlements.read",
  "settlements.remit",
  "sites.manage",
  "sites.publish",
  "tasks.manage",
  "tasks.read",
  "team.manage",
  "team.read",
  "tenant.access",
  "tenant_data.import",
  "tenant_data.read",
  "tickets.manage",
  "tickets.read",
  "upgrades.manage",
] as const

describe("§A2 · every console grant gets a label", () => {
  /**
   * NO STRAY LABELS. A label for a grant no route checks is dead copy that
   * reads as covered — and it is the failure mode a hand-maintained table has,
   * because a grant can be renamed on the server while its label survives
   * here.
   */
  it("labels nothing that is not a grant a route checks", () => {
    const known = new Set<string>(CONSOLE_ROUTE_GRANTS)

    for (const grant of Object.keys(GRANT_LABELS)) {
      expect(known.has(grant)).toBe(true)
    }
  })

  /**
   * AND THE GAP IS EXACTLY THE 37 §A2 LEAVES UNWORDED.
   *
   * Both directions, which is what makes it a shrinking list rather than a
   * decoration: a grant that gains a label must leave this array, and a grant
   * that loses one must join it. Either way the test reddens and whoever
   * changed it has to say which.
   */
  it("has a label for every grant except the 37 B144 does not word", () => {
    const unlabelled = CONSOLE_ROUTE_GRANTS.filter(
      (grant) => GRANT_LABELS[grant] === undefined
    )

    expect([...unlabelled].sort()).toEqual([...UNWORDED].sort())
  })

  /** The six that ARE worded, so a deletion cannot pass as "still a gap". */
  it("keeps the six labels Design has drawn", () => {
    expect(Object.keys(GRANT_LABELS).sort()).toEqual([
      "contracts.read",
      "infrastructure.read",
      "institutions.update",
      "regforms.manage",
      "regforms.read",
      "sites.view",
    ])
  })

  /**
   * THE FIXTURE IS NOT SILENTLY EMPTY. A generated list that came back empty
   * would make both assertions above pass against nothing — the shape of
   * every "both arms of the probe passed" failure.
   */
  it("reads a route table that actually had grants in it", () => {
    expect(CONSOLE_ROUTE_GRANTS.length).toBe(43)
    expect(UNWORDED.length).toBe(37)
    expect(Object.keys(GRANT_LABELS).length + UNWORDED.length).toBe(
      CONSOLE_ROUTE_GRANTS.length
    )
  })
})
