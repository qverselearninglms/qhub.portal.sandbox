import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

/**
 * The legacy `(dashboard)` app names no LMS product on screen.
 *
 * The ruling is about what a reader sees: nav labels, page titles, straplines,
 * buttons, toasts, table headers, empty states and permission-gate sentences.
 * The plumbing keeps its names — component and hook identifiers, schema fields,
 * store types, feature-flag keys and the `moodle-sync` API paths all stay, so
 * these are assertions about copy, not about the module.
 *
 * Written as absences (the suite is node-only, so copy is checked against the
 * source that holds it) because a reintroduced label is exactly the regression
 * that would be invisible in a diff review of an unrelated change.
 */

const read = (file: string) =>
  readFileSync(path.join(process.cwd(), file), "utf8")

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

const MS = "src/app/(dashboard)/admin/(routes)/moodle-sync"
const MOD = "src/modules/moodle-sync/components"

const SYNC_PAGES = [
  `${MS}/page.tsx`,
  `${MS}/categories/page.tsx`,
  `${MS}/users/page.tsx`,
  `${MS}/courses/page.tsx`,
  `${MS}/enrollments/page.tsx`,
  `${MS}/enrollments/errors/page.tsx`,
  `${MS}/assessments/page.tsx`,
  `${MS}/grades/page.tsx`,
  `${MS}/calendar/page.tsx`,
]

const SYNC_COMPONENTS = [
  `${MOD}/assessments/assessment-list.tsx`,
  `${MOD}/assessments/assessment-browse-list.tsx`,
  `${MOD}/assessments/upcoming-assessments-widget.tsx`,
  `${MOD}/grades/grade-list.tsx`,
  `${MOD}/grades/my-grades-widget.tsx`,
  `${MOD}/calendar/calendar-event-list.tsx`,
  `${MOD}/courses/course-sync-table.tsx`,
  `${MOD}/courses/course-bulk-push-toolbar.tsx`,
  `${MOD}/users/user-sync-table.tsx`,
  `${MOD}/enrollments/enrollment-sync-table.tsx`,
  `${MOD}/categories/category-tree.tsx`,
  `${MOD}/categories/category-pull-panel.tsx`,
  `${MOD}/categories/category-push-dialog.tsx`,
]

const STUDENT_PAGES = [
  "src/app/(dashboard)/student/moodle/grades/page.tsx",
  "src/app/(dashboard)/student/moodle/calendar/page.tsx",
  "src/app/(dashboard)/student/moodle/assessments/upcoming/page.tsx",
]

/**
 * The three dashboards that were redirected away but still render their own
 * quick-link cards, each of which named the product in a card title, a meta
 * line or a button. They are not under `moodle-sync/`, so the scan above never
 * reached them.
 */
const REDIRECTED_DASHBOARDS = [
  "src/app/(dashboard)/admin/(routes)/dashboard/page.tsx",
  "src/app/(dashboard)/manager/(routes)/dashboard/page.tsx",
  "src/app/(dashboard)/student/dashboard/page.tsx",
]

/** The assessments surfaces that describe the sync without being part of it. */
const ASSESSMENT_PAGES = [
  "src/app/(dashboard)/admin/(routes)/assessments/page.tsx",
  "src/app/(dashboard)/admin/(routes)/assessments/sync-status/page.tsx",
]

/**
 * The product name as a word of prose, bounded on both sides.
 *
 * The boundary is what separates copy from plumbing: every identifier that must
 * survive continues into another word and so fails the trailing \b —
 * `MoodleSyncGradesPage`, `useMoodleSyncUiStore`, `MoodleRoleSchema`,
 * `parentMoodleCategoryId` — while every shape a sentence can use the name in
 * is caught, including the ones no enumeration would have thought to list: a
 * bare column header, a tab label, "Moodle-synced", "Moodle's", "from Moodle".
 * Asserted against the comment-stripped source, so the module's own history can
 * still say what it integrates with.
 */
const PRODUCT = /\bMoodle\b/

describe("the legacy LMS-sync pages", () => {
  it.each(SYNC_PAGES)("names no LMS product on screen: %s", (file) => {
    expect(flat(read(file)), `${file} names the product`).not.toMatch(PRODUCT)
  })

  it("keeps a title on the overview, in the portal's own generic term", () => {
    const overview = flat(read(`${MS}/page.tsx`))
    expect(overview).toContain("LMS Sync")
    expect(overview).toContain(
      "Bidirectional sync between the portal and the LMS"
    )
  })

  it("points the back links that lead there at that same title", () => {
    // The errors page is left out: it goes back to Enrollments, not to the
    // overview.
    const children = SYNC_PAGES.filter(
      (f) => f !== `${MS}/page.tsx` && f !== `${MS}/enrollments/errors/page.tsx`
    )
    expect(children).toHaveLength(7)
    for (const file of children) {
      expect(flat(read(file)), file).toContain("Back to LMS Sync")
    }
  })
})

describe("the legacy LMS-sync components", () => {
  it.each(SYNC_COMPONENTS)("names no LMS product on screen: %s", (file) => {
    expect(flat(read(file)), `${file} names the product`).not.toMatch(PRODUCT)
  })
})

describe("the legacy student pages behind the retired nav group", () => {
  it.each(STUDENT_PAGES)("names no LMS product on screen: %s", (file) => {
    expect(flat(read(file)), `${file} names the product`).not.toMatch(PRODUCT)
  })
})

describe("the dashboards that link to the LMS-sync module", () => {
  it.each(REDIRECTED_DASHBOARDS)(
    "names no LMS product on screen: %s",
    (file) => {
      expect(flat(read(file)), `${file} names the product`).not.toMatch(PRODUCT)
    }
  )
})

describe("the legacy assessments pages", () => {
  it.each(ASSESSMENT_PAGES)("names no LMS product on screen: %s", (file) => {
    expect(flat(read(file)), `${file} names the product`).not.toMatch(PRODUCT)
  })
})

describe("the legacy sidebar", () => {
  const nav = read("src/config/nav.config.ts")

  it("carries no LMS-product label, item or route", () => {
    expect(nav.toLowerCase()).not.toContain("moodle")
  })

  it("left no empty nav group behind", () => {
    // The super-admin group held exactly one item, the LMS syncronizer, so the
    // group went with it rather than rendering a heading over nothing.
    expect(nav).not.toContain("Synchronize LMS")
    expect(nav).not.toMatch(/items:\s*\[\s*\]/)
  })
})

describe("the surfaces that list configuration", () => {
  it("keeps no product name in the feature registry's labels", () => {
    // Flag keys (`moodle_lms`, `moodle_sso`) are the API's identifiers and stay;
    // only the rendered label and description are asserted here.
    expect(read("src/config/featureRegistry.ts")).not.toContain("Moodle")
  })

  it("keeps no product name on the app-config group tabs", () => {
    const tabs = read(
      "src/app/(dashboard)/admin/(routes)/configurations/app-config/components/GroupTabs.tsx"
    )
    expect(tabs).toContain('value: "moodle"')
    expect(tabs).not.toContain('label: "Moodle"')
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
 * The header above keeps feature-flag keys as identifiers, on the ground that an
 * identifier never reaches a reader. Two surfaces disprove that: they list a
 * feature's dependencies, and they listed them as keys — so `moodle_lms` and
 * `moodle_lms_integration` were drawn as text, in a sentence, to an operator.
 *
 * The fix is the rule the API already follows when its refusal names a
 * dependency (PlatformTenantActionService: "Labels, in the order the catalogue
 * declares the dependencies"): a dependency is shown by its catalogue label. No
 * new copy — the label is the one the catalogue already carries.
 *
 * Asserted structurally rather than by scanning for the word, because the keys
 * live in the catalogue these files read at runtime, not in their own source.
 */
describe("the surfaces that list a feature's dependencies", () => {
  const DEPENDENCY_LISTS = [
    "src/app/(dashboard)/admin/(routes)/configurations/feature-access/page.tsx",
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
