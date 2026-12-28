import { readdirSync } from "node:fs"
import { join } from "node:path"

import { describe, expect, it } from "vitest"

import { navConfig, type NavGroup, type NavItem } from "@/config/nav.config"

/**
 * EVERY SIDEBAR LINK MUST LEAD SOMEWHERE.
 *
 * ===================================================================
 * WHY THIS EXISTS
 * ===================================================================
 * A nav entry whose href has no route is not a cosmetic problem. The sidebar
 * renders these as Next.js `<Link>`s, so the router prefetches them on sight
 * — a dead one is a 404 the user did not ask for, and on this stack a
 * prefetch to a missing route has been known to take more with it than the
 * page itself.
 *
 * It was found the slow way: a student's "Payments" entry pointed at
 * `/student/payments`, which has never existed, while the page that answers
 * it — `/student/fees` — had been there all along. Nothing failed. The build
 * passed, the types passed, 9,994 tests passed, and the only symptom was a
 * student clicking Payments and landing nowhere.
 *
 * ===================================================================
 * THE ACKNOWLEDGED LIST IS A BACKLOG, AND IT MAY ONLY SHRINK
 * ===================================================================
 * Sixteen other entries point at pages nobody has built. They are NOT fixed
 * here, because the two ways to fix one are to build the page or to remove the
 * entry, and removing a nav entry is a navigation decision — the sidebar is a
 * designed surface, and what appears in it is not a call this file is
 * entitled to make.
 *
 * So they are recorded instead. The second case below asserts that every
 * acknowledged path really is still missing, which makes the list
 * shrink-only: fix one and the test tells you to delete its line. A NEW dead
 * link fails immediately, which is the thing this is for.
 */

/** Paths with a nav entry and no page. Each needs a page built or the entry removed. */
const ACKNOWLEDGED_MISSING: readonly string[] = [
  // Admin — system pages the sidebar offers and nobody built. Both Settings
  // entries are BUILT: B219 §31's shared account Settings serves them.
  "/admin/system/analytics",
  "/admin/system/config",
  // (Admissions' `/admission/application-form` was here. It is fixed, not
  // deferred any longer: an applicant reported a blank admission process, and
  // the path turned out to be load-bearing in a way this list did not see —
  // `RoleGuard` redirects a denied user to `roleDashboardPath[role]`, which
  // held the same dead string, so the applicant's 404 was the FALLBACK from a
  // guard that had already refused them. The navigation decision this line was
  // waiting on was settled by what the app already does: sign-in lands on
  // `/process-admission` (`safeCallback.ts`'s DEFAULT_CALLBACK_PATH),
  // `SuccessModal` returns there, and the form is a step reached from it. See
  // `role-landing.test.ts`, which sweeps `roleDashboardPath` the way this file
  // sweeps the nav.)
  // Guest: the whole shell is navigated to and absent — which is why
  // `/guest/settings` stays here while the other four Settings links are now
  // served. §31 says "point the four dead links at it", and these are five:
  // the guest area has no layout and no dashboard, so a Settings page inside
  // it would render with no chrome and its "back to your dashboard" would
  // point at the second dead path on this list. Building the guest SHELL is
  // the work, and it is not §31's.
  "/guest/dashboard",
  "/guest/settings",
  // Manager.
  "/manager/analytics",
  "/manager/departments",
  "/manager/messages",
  "/manager/students",
  // Student.
  "/student/profile",
  // Tutor.
  "/tutor/resources",
  "/tutor/timetable/calendar",
]

/**
 * Every path `src/app` actually serves.
 *
 * Route groups — the `(dashboard)` and `(portal)` style directories — are
 * stripped, because they organise files without appearing in a URL. Getting
 * that wrong in either direction makes this test useless: keep them and every
 * href looks missing, strip the wrong thing and every href looks fine.
 */
function servedRoutes(root = "src/app"): Set<string> {
  const found = new Set<string>()

  const walk = (dir: string, segments: string[]): void => {
    let entries
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }

    if (entries.some((e) => e.isFile() && /^page\.tsx?$/.test(e.name))) {
      found.add("/" + segments.join("/"))
    }

    for (const entry of entries) {
      if (!entry.isDirectory()) continue

      const isGroup = entry.name.startsWith("(") && entry.name.endsWith(")")
      // `@slot` folders are parallel routes and `_private` ones are never
      // routable; neither contributes a URL segment.
      if (entry.name.startsWith("_") || entry.name.startsWith("@")) continue

      walk(
        join(dir, entry.name),
        isGroup ? segments : [...segments, entry.name]
      )
    }
  }

  walk(root, [])

  return found
}

/** A dynamic route serves any single value in that position: `[id]` matches `7`. */
function isServed(href: string, routes: Set<string>): boolean {
  if (routes.has(href)) return true

  const wanted = href.split("/").filter(Boolean)

  for (const route of routes) {
    const parts = route.split("/").filter(Boolean)
    if (parts.length !== wanted.length) continue

    const matches = parts.every((part, i) => {
      if (part.startsWith("[") && part.endsWith("]")) return true
      return part === wanted[i]
    })

    if (matches) return true
  }

  return false
}

function everyHref(): { role: string; title: string; href: string }[] {
  const out: { role: string; title: string; href: string }[] = []

  const visit = (role: string, items: NavItem[]): void => {
    for (const item of items) {
      if (item.href) out.push({ role, title: item.title, href: item.href })
      if (item.children) visit(role, item.children)
    }
  }

  for (const [role, groups] of Object.entries(navConfig)) {
    for (const group of groups as NavGroup[]) visit(role, group.items)
  }

  return out
}

describe("the sidebar's links", () => {
  it("all lead to a page that exists", () => {
    const routes = servedRoutes()

    // The premise, asserted rather than assumed: if the walk found nothing,
    // every href would read as broken and the message would send somebody
    // hunting through the nav instead of fixing this helper.
    expect(routes.size).toBeGreaterThan(50)

    const dead = everyHref()
      .filter(({ href }) => !isServed(href, routes))
      .filter(({ href }) => !ACKNOWLEDGED_MISSING.includes(href))
      .map(({ role, title, href }) => `${href}  (${role} → "${title}")`)

    expect(dead).toEqual([])
  })

  it("has no acknowledged path that has since been built", () => {
    // Keeps the backlog honest and shrink-only. A path fixed or built while
    // still listed here would leave the list quietly covering nothing, which
    // is how an allow-list stops being a guard.
    const routes = servedRoutes()

    const nowServed = ACKNOWLEDGED_MISSING.filter((href) =>
      isServed(href, routes)
    )

    expect(nowServed).toEqual([])
  })

  it("has no acknowledged path that is no longer in the nav at all", () => {
    // The other way the list goes stale: an entry removed from the sidebar
    // leaves a line here claiming a problem nobody has.
    const hrefs = new Set(everyHref().map(({ href }) => href))

    const gone = ACKNOWLEDGED_MISSING.filter((href) => !hrefs.has(href))

    expect(gone).toEqual([])
  })

  it("sends a student's Payments entry to the page that answers it", () => {
    // The defect this file was written for. `/student/payments` has never
    // existed; `/student/fees` is "My Fees · View and pay your outstanding fee
    // obligations" and has its own invoice and payment-callback routes.
    // Keyed by the UserRole literal — STUDENT, not "student".
    const student = everyHref().filter(({ role }) => role === "STUDENT")
    const payments = student.find(({ title }) => title === "Payments")

    expect(payments).toBeDefined()
    expect(payments?.href).toBe("/student/fees")
  })
})
