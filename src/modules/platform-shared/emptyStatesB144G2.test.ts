import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import { NO_MESSAGE_SET } from "@/modules/institutions/drawer/MaintenanceTab"
import { NO_DESCRIPTION } from "@/modules/platform-team/components/RolesView"
import { NO_INSTANT_ADDRESS } from "@/modules/platform-websites/components/WebsiteBuilder"

/**
 * B144 §G2 — THE CONSOLE'S EMPTY STATES, ALL FOUR IN ONE PLACE.
 *
 * ===================================================================
 * WHY ONE FILE AND NOT FOUR
 * ===================================================================
 * §G2 approves four strings as a set, and punctuates them INCONSISTENTLY:
 * "No description yet." and "No message set yet." take a full stop; "No
 * address yet" and "No instant address yet" do not. That difference is the
 * thing most likely to be silently "fixed" by whoever next edits one of them,
 * and it cannot be noticed from inside any single module — which is how three
 * of the four drifted from each other before the ruling.
 *
 * So the set is asserted together, with its punctuation named. If Design
 * withdraws the inconsistency, this file is where that lands.
 *
 * ===================================================================
 * NONE OF THE FOUR WAS ASSERTED ANYWHERE BEFORE THIS
 * ===================================================================
 * Measured: `grep -rn "No description\.\|No message set\.\|No instant address
 * yet\.\|No captures yet" --include="*.test.*" src/` returned nothing. They
 * were inline literals — the role description at FOUR separate sites in one
 * 3600-line file — so a lift could change one and leave three.
 */

/** The dashboard has no suite of its own, so its two strings are read off source. */
function source(relative: string): string {
  return readFileSync(path.resolve(process.cwd(), relative), "utf8")
}

describe("§G2 · the strings that gain 'yet'", () => {
  /**
   * "yet" IS THE RULING, not a flourish: §G2 approves these "with 'yet' where
   * it's a never-set state". A role that has never been described, or a
   * maintenance window whose message was never written, is a gap waiting to be
   * filled — and the old "No description." read as a finding about the role.
   */
  it("says a never-set value is not set YET", () => {
    expect(NO_DESCRIPTION).toBe("No description yet.")
    expect(NO_MESSAGE_SET).toBe("No message set yet.")
    expect(NO_INSTANT_ADDRESS).toBe("No instant address yet")

    for (const line of [NO_DESCRIPTION, NO_MESSAGE_SET, NO_INSTANT_ADDRESS]) {
      expect(line).toContain("yet")
    }
  })

  /**
   * THE PUNCTUATION IS ASSERTED AS RULED, inconsistency included. This is the
   * assertion that stops the set being tidied: two of §G2's strings take a
   * full stop and two do not, and the ruling lists each one separately.
   */
  it("keeps §G2's own inconsistent stops", () => {
    expect(NO_DESCRIPTION.endsWith(".")).toBe(true)
    expect(NO_MESSAGE_SET.endsWith(".")).toBe(true)
    expect(NO_INSTANT_ADDRESS.endsWith(".")).toBe(false)
  })

  /**
   * ONE CONSTANT BEHIND THE FOUR ROLE SITES. The sentence was inline at
   * RolesView.tsx:1020, :1639, :3382 and :3573 — four chances to edit one and
   * miss three, which is why it is hoisted now.
   */
  it("reaches every role-description site through one constant", () => {
    const code = source("src/modules/platform-team/components/RolesView.tsx")

    expect(code).not.toContain('?? "No description')
    expect((code.match(/\?\? NO_DESCRIPTION/g) ?? []).length).toBe(4)
  })
})

describe("§G2 · the dashboard's four", () => {
  /**
   * "No captures yet." GAINS ITS STOP. §G2 lists the dashboard's strings with
   * one, and the shipped line had none — which put it in neither camp above.
   */
  it("ends the captures line with a stop", () => {
    const code = source(
      "src/modules/platform-observability/components/EstateDashboard.tsx"
    )

    expect(code).toContain('"No captures yet."')
    expect(code).not.toContain('"No captures yet"}')
  })

  /**
   * AND ONE THING §G2 DID NOT RULE, recorded rather than changed.
   *
   * `MetricChart.tsx` carries a LONGER variant of the same state — "No
   * captures yet — the collector runs every fifteen minutes." §G2 names the
   * dashboard's four strings and not this one, so two wordings now ship for
   * one state. Shortening it would be authoring copy; this asserts the
   * divergence exists so it is raised rather than discovered.
   */
  it("records the second, unruled wording of the same state", () => {
    const code = source(
      "src/modules/platform-observability/components/MetricChart.tsx"
    )

    expect(code).toContain(
      "No captures yet — the collector runs every fifteen minutes."
    )
  })
})
