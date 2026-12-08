import { readFileSync, readdirSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import {
  ADMISSION_AREA_ROLES,
  UserRole,
  roleDashboardPath,
} from "@/config/nav.config"

/**
 * WHERE EACH ROLE LANDS, AND WHETHER THAT PLACE EXISTS.
 *
 * ===================================================================
 * WHAT WENT WRONG, AND WHY NOTHING CAUGHT IT
 * ===================================================================
 * An applicant signed in and got a blank page where the admission process
 * should have been. Two separate defects stacked:
 *
 *   1. `(admission)/layout.tsx` guarded the whole area on `UserRole.STUDENT`
 *      alone. `RegistrationController:56` gives a self-registered account the
 *      `applicant` role, and `RoleGuard` renders `null` — not a message — when
 *      the role does not match and no fallback is passed. So the nav, the step
 *      indicator and the form all disappeared together.
 *   2. The denial's own escape hatch was broken too: `RoleGuard` redirects to
 *      `roleDashboardPath[user.role]`, and APPLICANT's entry was
 *      `/admission/application-form` — a path that has never been a route.
 *      The admission segments are `(admission)/(routes)/process-admission` and
 *      `(admission)/(routes)/admission-application-form`; both groups are
 *      parenthesised, so there is no `/admission` prefix in either URL.
 *
 * Neither was a typo a type could catch. `roleDashboardPath` is
 * `Record<UserRole, string>`, so every role has to have SOME string and any
 * string satisfies it — the type proves the table is complete and says nothing
 * about whether its values resolve. This file is the missing half: it resolves
 * them against the filesystem, which is where Next.js reads routes from.
 *
 * ===================================================================
 * THE ROUTE SET IS WALKED, NOT LISTED
 * ===================================================================
 * A hand-written list of valid routes would be a second copy of the app's
 * directory tree and would rot the first time a page moved — and it would rot
 * SILENTLY, because a stale list still answers every question asked of it. The
 * walk below mirrors the one rule that made the dead path look plausible: a
 * directory wrapped in parentheses is a route GROUP and contributes nothing to
 * the URL.
 */

const APP_DIR = join(process.cwd(), "src", "app")

/** Every URL `src/app` actually serves, by the App Router's own naming rules. */
function servedRoutes(dir: string, url = ""): Set<string> {
  const found = new Set<string>()

  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)

    if (statSync(full).isDirectory()) {
      /* Parallel routes (`@slot`) render into a parent, not at a URL. */
      if (entry.startsWith("@")) continue

      /* A `(group)` organises files and contributes NOTHING to the URL. */
      const next = /^\(.*\)$/.test(entry) ? url : `${url}/${entry}`

      for (const route of servedRoutes(full, next)) found.add(route)
      continue
    }

    if (entry === "page.tsx" || entry === "page.ts") {
      found.add(url === "" ? "/" : url)
    }
  }

  return found
}

/**
 * The one role whose landing path is still dead, named rather than skipped.
 *
 * GUEST lands on `/guest/dashboard`, and no `guest` segment exists anywhere in
 * `src/app` — `guestNav`'s two items are dead for the same reason. This is NOT
 * the applicant's defect with a different name: fixing the applicant's was
 * correcting a path to a page that exists, and there is no guest page to point
 * at. Choosing where a guest lands is a product decision, so it is recorded
 * here as a known gap instead of being quietly excluded from the sweep. When a
 * guest surface ships, delete this line and the assertion below tightens by
 * itself.
 */
const LANDING_STILL_DEAD: UserRole[] = [UserRole.GUEST]

describe("role landing paths", () => {
  const routes = servedRoutes(APP_DIR)

  it("walks the app and finds the admission area's two real URLs", () => {
    /*
     * THE CALIBRATION. If the walk above were broken — wrong root, groups not
     * stripped — every assertion in this file would pass vacuously against an
     * empty set. So the walk is asked for the two routes the bug turned on
     * before anything is asked of the table.
     */
    expect(routes.has("/process-admission")).toBe(true)
    expect(routes.has("/admission-application-form")).toBe(true)

    /* And it does NOT invent the path the table used to hold. */
    expect(routes.has("/admission/application-form")).toBe(false)
  })

  it("lands every role on a page that exists", () => {
    const dead = Object.values(UserRole)
      .filter((role) => !LANDING_STILL_DEAD.includes(role))
      .map((role) => [role, roleDashboardPath[role]] as const)
      .filter(([, path]) => !routes.has(path))

    expect(dead).toEqual([])
  })

  it("lands an applicant on the admission process, not on the form", () => {
    /*
     * The hub and not the form. `/process-admission` is where sign-in already
     * lands (`safeCallback.ts`'s DEFAULT_CALLBACK_PATH), where `SuccessModal`
     * returns after a submission, and the only surface that draws the whole
     * stepper. The form is one step reached from it
     * (`ApplicationFormSection:70`), behind the application fee that gates it,
     * so landing an applicant straight on the form would skip that gate.
     */
    expect(roleDashboardPath[UserRole.APPLICANT]).toBe("/process-admission")
  })
})

describe("the admission area's guard", () => {
  it("admits an applicant", () => {
    expect(ADMISSION_AREA_ROLES).toContain(UserRole.APPLICANT)
  })

  it("still admits a student, who finishes the process after admission", () => {
    expect(ADMISSION_AREA_ROLES).toContain(UserRole.STUDENT)
  })

  it("hands that list to the layout's RoleGuard", () => {
    /*
     * THE VALUE ASSERTIONS ABOVE ARE NOT ENOUGH ON THEIR OWN. They prove the
     * exported list is right; they cannot see whether the layout still reads
     * it. Narrowing the guard back to `role={UserRole.STUDENT}` inline would
     * reproduce the original bug exactly and leave this list untouched and
     * green. So the wiring is asserted too — the one thing a value test
     * cannot reach.
     */
    const layout = readFileSync(
      join(APP_DIR, "(admission)", "layout.tsx"),
      "utf8"
    )

    expect(layout).toContain("role={ADMISSION_AREA_ROLES}")
  })
})
