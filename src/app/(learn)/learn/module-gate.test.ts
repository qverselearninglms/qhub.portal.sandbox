import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

/**
 * The student app against GET /tenant/features (START_HERE §5 step 1).
 *
 * The transport is pinned beside the portal's own wiring test; this is the
 * student page's three seams — the rail, the view, and the screen a restored
 * session reopens — scanned the way the rest of this suite tests a page.
 *
 * A SECONDARY CHECK, and only that: what each condition answers is tested by
 * CALLING it, in `src/modules/learn/data/moduleGate.test.ts`. A source grep
 * cannot tell a gate that resolves correctly from one whose input is always
 * undefined at the seam it is read. What it adds is that the page reaches for
 * the gate at each seam at all — a gate missing from one is a door left open.
 */

const PAGE = readFileSync(
  path.join(process.cwd(), "src/app/(learn)/learn/page.tsx"),
  "utf8"
)

describe("where the student page writes the gate", () => {
  it("reads the flags and hands them to the shell, which filters the rail", () => {
    expect(PAGE).toContain("useTenantFeatures(signedIn)")
    expect(PAGE).toContain("flags={flags}")
  })

  it("gates the screen a restored session reopens", () => {
    expect(PAGE).toContain("learnRestoreOpens(kept.view, flags)")
    expect(PAGE).not.toContain("moduleViewOpens(")
  })

  it("answers a disabled module's view with the drawn card, not a 404", () => {
    expect(PAGE).toContain("learnShowsNotEnabled(view, flags)")
    expect(PAGE).toContain("ModuleNotEnabled")
    // Both names, since B176 §5's Messaging body reads mid-clause and wants
    // the short one while Payments and Accommodation want the full one.
    // Matched on the arguments rather than on the whole call, which prettier
    // wraps across lines as soon as a third argument lands.
    expect(PAGE).toContain("learnModuleNotice(")
    expect(PAGE).toContain('chrome?.school ?? ""')
    expect(PAGE).toContain('chrome?.short ?? ""')
  })

  it("draws the card behind the same overlay gate as every other view", () => {
    // A lesson or a quiz still covers it, as it covers Home and the rest.
    expect(PAGE).toContain(
      "overlay === null &&\n        learnShowsNotEnabled(view, flags)"
    )
  })

  it("gives both new views a crumb, read off the rail's own labels", () => {
    expect(PAGE).toContain('payments: "Payments"')
    expect(PAGE).toContain('acc: "Accommodation"')
  })
})
