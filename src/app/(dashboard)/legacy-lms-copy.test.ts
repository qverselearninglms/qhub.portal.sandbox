import { existsSync, readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

/**
 * The legacy `(dashboard)` app names no LMS product on screen, and no longer
 * carries the integration at all.
 *
 * This file began as a COPY guard: the ruling was about what a reader sees —
 * nav labels, page titles, straplines, buttons, toasts, table headers, empty
 * states and permission-gate sentences — while the plumbing kept its names,
 * because an identifier never reaches a reader.
 *
 * That ruling has been superseded by removal. The user's instruction was to
 * get rid of Moodle, and the integration is gone: the API deleted its half at
 * 3b4a9a0a, and the portal's module, its twelve Moodle-named pages, the dead
 * route fixtures and the withdrawn feature keys went with this change. So the
 * assertions that scanned those files for the product name have no subject
 * left and have been removed with them — what remains is the surfaces that
 * SURVIVE and must stay clean, plus a guard that the removal stays done.
 *
 * Written as absences (the suite is node-only, so copy is checked against the
 * source that holds it) because a reintroduced label is exactly the regression
 * that would be invisible in a diff review of an unrelated change.
 */

const read = (file: string) =>
  readFileSync(path.join(process.cwd(), file), "utf8")

const exists = (file: string) => existsSync(path.join(process.cwd(), file))

/**
 * Comments carry the module's own history and the API's section names, which is
 * where the product may still be named; only what renders is asserted, so they
 * come off first. A line comment is only stripped where it starts the line, so
 * a "//" inside a string stays put.
 */
const stripComments = (source: string) =>
  source.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/^[ \t]*\/\/.*$/gm, " ")

/** JSX wraps a sentence across lines; the sentence is still one sentence. */
const flat = (source: string) => stripComments(source).replace(/\s+/g, " ")

/**
 * The three dashboards that were redirected away but still render their own
 * quick-link cards, each of which named the product in a card title, a meta
 * line or a button.
 */
const REDIRECTED_DASHBOARDS = [
  "src/app/(dashboard)/admin/(routes)/dashboard/page.tsx",
  "src/app/(dashboard)/manager/(routes)/dashboard/page.tsx",
  "src/app/(dashboard)/student/dashboard/page.tsx",
]

/**
 * The product name as a word of prose, bounded on both sides.
 *
 * The boundary is what separated copy from plumbing while plumbing survived:
 * every identifier that had to live continued into another word and so failed
 * the trailing \b — `MoodleSyncGradesPage`, `useMoodleSyncUiStore` — while
 * every shape a sentence can use the name in is caught, including the ones no
 * enumeration would have thought to list: a bare column header, a tab label,
 * "Moodle-synced", "Moodle's", "from Moodle". Asserted against the
 * comment-stripped source, so a file's own history can still say what it used
 * to integrate with.
 */
const PRODUCT = /\bMoodle\b/

/**
 * The removal itself, asserted so it cannot be undone by a merge or restored
 * by someone reading an old branch. These are paths, not copy: if any of them
 * is back, the rest of this file is checking the wrong thing.
 */
describe("the LMS integration is gone from the portal", () => {
  const REMOVED = [
    "src/modules/moodle-sync",
    "src/app/(dashboard)/admin/(routes)/moodle-sync",
    "src/app/(dashboard)/student/moodle",
    "src/app/(dashboard)/admin/(routes)/assessments",
    "src/app/(dashboard)/tutor/assessments",
    "src/lib/utils/permissions.json",
    "src/lib/utils/app.config.settings.json",
  ]

  it.each(REMOVED)("is not on disk: %s", (file) => {
    expect(exists(file), `${file} is back`).toBe(false)
  })

  it("leaves no Moodle-named address in the route map", () => {
    const map = read("src/lib/legacy/routeMap.ts")

    expect(map.toLowerCase()).not.toContain("moodle")
  })

  it("leaves no call to a deleted sync route in the service fixtures", () => {
    // The fixture asserted 42 api/v1/moodle-sync routes existed, from a list
    // frozen 2026-09-19 — five weeks before the API deleted them. It was
    // green against routes that were already gone.
    expect(read("src/services/apiRoutes.snapshot.txt")).not.toContain(
      "moodle-sync"
    )
    expect(read("src/lib/legacy/serviceRoutes.test.ts")).not.toContain(
      '"/moodle-sync/'
    )
  })
})

describe("the dashboards that used to link to the LMS-sync module", () => {
  it.each(REDIRECTED_DASHBOARDS)(
    "names no LMS product on screen: %s",
    (file) => {
      expect(flat(read(file)), `${file} names the product`).not.toMatch(PRODUCT)
    }
  )

  it("offers no quick link to a page that has gone", () => {
    for (const file of REDIRECTED_DASHBOARDS) {
      const source = read(file)

      expect(source, `${file} links at a deleted page`).not.toContain(
        "/admin/moodle-sync"
      )
      expect(source, `${file} links at a deleted page`).not.toContain(
        "/admin/assessments"
      )
    }
  })
})

describe("the legacy sidebar", () => {
  const nav = read("src/config/nav.config.ts")

  it("carries no LMS-product label, item or route", () => {
    expect(nav.toLowerCase()).not.toContain("moodle")
  })

  it("points at no page the removal deleted", () => {
    expect(nav).not.toContain("/admin/assessments")
    expect(nav).not.toContain("/tutor/assessments")
  })

  it("left no empty nav group behind", () => {
    // The super-admin group held exactly one item, the LMS syncronizer, so the
    // group went with it rather than rendering a heading over nothing. The
    // admin Assessments group went the same way: both of its children were the
    // sync browse and its status page.
    expect(nav).not.toContain("Synchronize LMS")
    expect(nav).not.toMatch(/items:\s*\[\s*\]/)
    expect(nav).not.toMatch(/children:\s*\[\s*\]/)
  })
})

describe("the surfaces that list configuration", () => {
  it("carries no LMS feature in the registry", () => {
    // Both the label a reader sees and the keys themselves: the API withdrew
    // its six LMS-bridge features on 25 Sep, so these were keys no API row
    // could match even before the integration went.
    const registry = read("src/config/featureRegistry.ts")

    expect(stripComments(registry)).not.toContain("Moodle")
    expect(stripComments(registry)).not.toContain("moodle_lms")
    expect(stripComments(registry)).not.toContain("moodle_sso")
    expect(stripComments(registry)).not.toContain("course_sync")
  })

  it("offers no LMS group on the app-config tabs", () => {
    // This asserted the group stayed with an "LMS" label while the plumbing
    // kept its key. The group held exactly the two LMS settings, so it empties
    // with them and the tab goes rather than opening on nothing.
    const tabs = read(
      "src/app/(dashboard)/admin/(routes)/configurations/app-config/components/GroupTabs.tsx"
    )

    expect(tabs.toLowerCase()).not.toContain("moodle")
    expect(tabs).not.toContain('label: "LMS"')
  })

  it("keeps no LMS settings group in the shared type", () => {
    expect(read("src/types/school.d.ts")).not.toContain('| "moodle"')
  })
})

describe("the legacy audit log", () => {
  it("offers no LMS entity types in its filter", () => {
    const filters = read(
      "src/app/(dashboard)/admin/(routes)/audit/_components/AuditFilters.tsx"
    )
    expect(filters).not.toContain("MoodleUser")
    expect(filters).not.toContain("MoodleEnrollment")
  })

  it("renders no LMS entity type or id from its fixtures", () => {
    const fixtures = read(
      "src/app/(dashboard)/admin/(routes)/audit/services/audit.dummy.ts"
    )
    expect(fixtures).not.toContain('"MoodleUser"')
    expect(fixtures).not.toContain('"MoodleEnrollment"')
    expect(fixtures).not.toContain("moodleId")
    expect(fixtures).not.toContain("moodleCourseId")
  })
})

/**
 * Where a flag key stops being plumbing.
 *
 * Two surfaces list a feature's dependencies, and they listed them as keys —
 * so a dependency key was drawn as text, in a sentence, to an operator.
 *
 * The fix is the rule the API already follows when its refusal names a
 * dependency (PlatformTenantActionService: "Labels, in the order the catalogue
 * declares the dependencies"): a dependency is shown by its catalogue label. No
 * new copy — the label is the one the catalogue already carries.
 *
 * Asserted structurally rather than by scanning for the word, because the keys
 * live in the catalogue these files read at runtime, not in their own source.
 * That is also why this outlives the LMS removal: the two features that
 * depended on `moodle_lms` had the dependency dropped, but the next feature to
 * declare one will be drawn the same way.
 */
describe("the surfaces that list a feature's dependencies", () => {
  /*
   * The legacy `(dashboard)` Feature access page was the first entry here and
   * is gone: B177 §3 retired it to a redirect, so it lists no dependencies
   * and resolves no labels. Removed rather than made to satisfy the rule,
   * because the rule is about surfaces that DRAW a dependency list and a
   * redirect is not one.
   *
   * Its replacement — the portal shell's Feature access card — does not draw
   * dependencies either; the canvas's row is label, tag, note and state. If a
   * dependency line is ever drawn there, `modules/portal/data/featureAccess.ts`
   * belongs in this list (it already resolves labels through a `labelOf` map,
   * for the followed and superseding modules).
   */
  const DEPENDENCY_LISTS = [
    "src/modules/platform-controls/components/FeatureControlPanel.tsx",
  ]

  it.each(DEPENDENCY_LISTS)("draws no raw registry key: %s", (file) => {
    const source = read(file)

    expect(
      source,
      `${file} joins dependency keys straight into the copy`
    ).not.toMatch(/dependencies\s*\.join\(/)
    expect(
      source,
      `${file} does not resolve a dependency to its label`
    ).toContain("labelOf.get(")
  })
})
