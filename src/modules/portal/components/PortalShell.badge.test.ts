import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import { badgeLabel } from "@/modules/portal/components/PortalShell"

/**
 * How the portal's nav prints a count (portal-student-24-42:G12).
 *
 * Q102 (README:629-630) is one format everywhere: hidden at zero, literal
 * from one to nine, "9+" past nine. The portal printed the raw number, and
 * the RESULTS badge counts an institution's marks awaiting approval — so a
 * term with 312 of them put "312" inside a pill drawn for a single digit.
 *
 * The rule is a function rather than an inline ternary so it can be read
 * here: PortalShell holds hooks, next-themes and a stylesheet import, none of
 * which this node-only suite runs.
 */

const SHELL = readFileSync(
  path.join(process.cwd(), "src/modules/portal/components/PortalShell.tsx"),
  "utf8"
)

describe("a nav badge's number", () => {
  it("caps at 9+ past nine — the RESULTS queue's own fault", () => {
    expect(badgeLabel(312)).toBe("9+")
    expect(badgeLabel(10)).toBe("9+")
  })

  it("is the literal figure to nine", () => {
    expect(badgeLabel(1)).toBe("1")
    expect(badgeLabel(9)).toBe("9")
  })

  it("is the same rule the student app's rail draws", () => {
    const rail = readFileSync(
      path.join(process.cwd(), "src/modules/learn/components/LearnShell.tsx"),
      "utf8"
    )

    expect(rail).toContain('{n > 9 ? "9+" : n}')
    expect(badgeLabel(9)).toBe("9")
    expect(badgeLabel(10)).toBe("9+")
  })
})

describe("where the pill is drawn at all", () => {
  it("is hidden at zero, which is not news", () => {
    // The guard is the caller's, as it has always been; this asserts the
    // formatter did not replace it with a "0" pill.
    expect(SHELL).toContain("badge !== undefined && badge > 0")
    expect(SHELL).toContain("{badgeLabel(badge)}")
  })
})
