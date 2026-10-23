/**
 * What happens to each page of the legacy `(dashboard)` app.
 *
 * The legacy app was never designed: it is live on every institution host,
 * and about twenty-five of the calls behind it name API routes that do not
 * exist. Retiring it wholesale would take working surfaces down with it, so
 * it is retired page by page, and this table is the record of which.
 *
 * THE RULE THIS TABLE IS BUILT ON
 *
 * A page is redirected only when a drawn view does the same job for the same
 * reader — the institution portal's views for staff, the student app's for
 * students. Everything else keeps its address (`replacement: null`) and has
 * its dead calls repaired or removed instead. "Undesigned" is a reason to
 * stop sending people at a page; it is not a reason to delete the only
 * surface that does the work.
 *
 * WHERE A REDIRECT ACTUALLY LANDS
 *
 * Both replacements hold the view they are showing in React state; the only
 * view either reads from the address bar is the portal's `?view=forgot`. A
 * redirect therefore lands on the app's default view — the portal's Overview,
 * the student app's Home — whatever view a reason below names. The named view
 * is the job the retired page did, not the screen the reader arrives at.
 * Deep-linkable views would be a design decision, not a routing one, so the
 * reasons say where the work went rather than promising a route.
 *
 * WHAT IS NEVER REDIRECTED, WHATEVER ELSE CHANGES
 *
 * The student's three fees pages — the invoice list, one invoice, and the
 * gateway's callback — are the only surface on which a student pays anything.
 * Nothing designed replaces them. They keep their addresses and their query
 * strings, and the guard at the bottom of this file refuses to load a table
 * that says otherwise. The (admission) app is outside this table entirely:
 * it is not under `(dashboard)`, so the proxy never looks it up.
 *
 * KEEPING THIS TABLE HONEST
 *
 * Every page under `src/app/(dashboard)` must appear here exactly once —
 * `routeMap.test.ts` enumerates the filesystem and fails on any page that has
 * no decision. A new legacy page is therefore impossible to add silently.
 */

/** Where a retired page goes. `null` means it stays where it is. */
export type Replacement = "/portal" | "/learn" | null

export type LegacyRoute = {
  /** The page's address under a tenant host, with `[param]` left as written. */
  path: string
  replacement: Replacement
  /** Why it goes there, or why nothing replaces it. */
  reason: string
}

/** The institution portal: staff (admin and lecturer views). */
const PORTAL = "/portal"
/** The student app. */
const LEARN = "/learn"
/** Stays where it is. */
const KEEP = null

type Entry = readonly [path: string, replacement: Replacement, reason: string]

const ENTRIES: readonly Entry[] = [
  // ─── admin ───────────────────────────────────────────────────────────────
  ["/admin", PORTAL, "the portal's Overview is the admin's drawn home"],
  ["/admin/dashboard", PORTAL, "the portal's Overview is the drawn dashboard"],
  [
    "/admin/academics/academic-structure",
    KEEP,
    "faculties, departments and programmes have no drawn view; W4-LEG-1b repairs its calls",
  ],
  [
    "/admin/academics/academic-year",
    KEEP,
    "the session editor has no drawn view — portal Settings shows the calendar, it does not set it",
  ],
  [
    "/admin/academics/admissions",
    KEEP,
    "admission cycles have no drawn view; W4-LEG-1b repairs its calls",
  ],
  [
    "/admin/academics/course-structure",
    KEEP,
    "the programme/course structure editor has no drawn view",
  ],
  [
    "/admin/academics/courses-management",
    PORTAL,
    "the portal's Courses view is the drawn catalogue; by design it fills from a bulk import, not by hand",
  ],
  [
    "/admin/academics/program-setup",
    KEEP,
    "the programme setup wizard has no drawn view",
  ],
  ["/admin/announcements", PORTAL, "the portal's Announcements view"],
  [
    "/admin/assessments",
    KEEP,
    "an admin browse over the Moodle mirror; no drawn admin assessments view",
  ],
  [
    "/admin/assessments/sync-status",
    KEEP,
    "Moodle sync status has no drawn view",
  ],
  ["/admin/audit", KEEP, "the institution has no drawn audit view"],
  ["/admin/audit/logs", KEEP, "the institution has no drawn audit view"],
  [
    "/admin/audit/entity/[type]/[id]",
    KEEP,
    "the institution has no drawn audit view",
  ],
  [
    "/admin/audit/user/[userId]",
    KEEP,
    "the institution has no drawn audit view",
  ],
  ["/admin/calendar", KEEP, "the institution calendar has no drawn view"],
  [
    "/admin/configurations/admission-config",
    KEEP,
    "the admission step editor has no drawn view; W4-LEG-1d removes it and hard-wires the default steps",
  ],
  [
    "/admin/configurations/app-config",
    KEEP,
    "portal Settings is the institution record, not an application-configuration editor",
  ],
  [
    "/admin/configurations/clearance-types",
    KEEP,
    "clearance has no drawn view",
  ],
  [
    "/admin/configurations/feature-access",
    KEEP,
    "tenant feature access has no drawn view",
  ],
  [
    "/admin/configurations/feature-registry",
    KEEP,
    "the feature registry has no drawn view",
  ],
  [
    "/admin/configurations/roles",
    KEEP,
    "roles are drawn in the platform console, not the institution portal; W4-LEG-1b repairs its calls",
  ],
  [
    "/admin/configurations/roles/[id]",
    KEEP,
    "roles are drawn in the platform console, not the institution portal",
  ],
  [
    "/admin/configurations/roles/[id]/edit",
    KEEP,
    "roles are drawn in the platform console, not the institution portal",
  ],
  ["/admin/documents", KEEP, "document review has no drawn view"],
  ["/admin/enrollment", KEEP, "enrolment administration has no drawn view"],
  [
    "/admin/finance/fees",
    KEEP,
    "student fee management: the portal's Billing view is the institution's own subscription, not student fees",
  ],
  ["/admin/finance/fees/invoices", KEEP, "student fee management, undrawn"],
  [
    "/admin/finance/fees/reports/collections",
    KEEP,
    "student fee management, undrawn",
  ],
  [
    "/admin/finance/fees/reports/overdue",
    KEEP,
    "student fee management, undrawn",
  ],
  ["/admin/finance/fees/types", KEEP, "student fee management, undrawn"],
  ["/admin/finance/fees/types/new", KEEP, "student fee management, undrawn"],
  ["/admin/finance/fees/types/[id]", KEEP, "student fee management, undrawn"],
  [
    "/admin/grades/grading-schemes",
    KEEP,
    "grading schemes have no drawn view; W4-LEG-1c repairs this surface",
  ],
  [
    "/admin/grades/publish-results",
    KEEP,
    "kept with the rest of the legacy grades surface W4-LEG-1c repairs",
  ],
  [
    "/admin/grades/results",
    KEEP,
    "kept with the rest of the legacy grades surface W4-LEG-1c repairs",
  ],
  [
    "/admin/grades/summary",
    KEEP,
    "kept with the rest of the legacy grades surface W4-LEG-1c repairs",
  ],
  ["/admin/hostels", KEEP, "hostels have no drawn view"],
  ["/admin/moodle-sync", KEEP, "Moodle sync has no drawn view"],
  ["/admin/moodle-sync/assessments", KEEP, "Moodle sync has no drawn view"],
  ["/admin/moodle-sync/calendar", KEEP, "Moodle sync has no drawn view"],
  ["/admin/moodle-sync/categories", KEEP, "Moodle sync has no drawn view"],
  ["/admin/moodle-sync/courses", KEEP, "Moodle sync has no drawn view"],
  ["/admin/moodle-sync/enrollments", KEEP, "Moodle sync has no drawn view"],
  [
    "/admin/moodle-sync/enrollments/errors",
    KEEP,
    "Moodle sync has no drawn view",
  ],
  ["/admin/moodle-sync/grades", KEEP, "Moodle sync has no drawn view"],
  ["/admin/moodle-sync/users", KEEP, "Moodle sync has no drawn view"],
  [
    "/admin/notification",
    KEEP,
    "notification templates and sends have no drawn view — the portal broadcasts through Announcements and shows the rest on its bell",
  ],
  [
    "/admin/registration-form",
    KEEP,
    // NOT A LEGACY PAGE. This is the drawn registration form builder (S9A),
    // newly mounted here because the institution console's own navigation has
    // no admissions entry to put it behind yet. It appears in this table only
    // because the guard enumerates everything under (dashboard); redirecting
    // it to the portal would send a registrar away from the one screen that
    // does this job.
    "the drawn form builder lives here until the console's navigation has somewhere to put it",
  ],
  [
    "/admin/support",
    PORTAL,
    "the portal's Support view, and the ticket it raises",
  ],
  ["/admin/timetable", KEEP, "the institution timetable has no drawn view"],
  [
    "/admin/timetable/venue-check",
    KEEP,
    "the institution timetable has no drawn view",
  ],
  [
    "/admin/users/staff",
    KEEP,
    "the portal's Lecturers view is teaching staff; non-teaching staff have no drawn view",
  ],
  ["/admin/users/students", PORTAL, "the portal's Students view"],
  [
    "/admin/users/summary",
    PORTAL,
    "the portal's Overview carries the institution's own figures",
  ],
  ["/admin/users/tutors", PORTAL, "the portal's Lecturers view"],

  // ─── director ────────────────────────────────────────────────────────────
  ["/director", PORTAL, "the portal's Overview is the drawn dashboard"],
  [
    "/director/dashboard",
    PORTAL,
    "the portal's Overview is the drawn dashboard",
  ],
  [
    "/director/financial-reports",
    KEEP,
    "the director's financial reports have no drawn view; W4-LEG-1c repairs this surface",
  ],
  [
    "/director/grades",
    KEEP,
    "the director's grade summary has no drawn view; W4-LEG-1c repairs this surface",
  ],
  ["/director/scholars", KEEP, "the scholars list has no drawn view"],

  // ─── manager ─────────────────────────────────────────────────────────────
  ["/manager", PORTAL, "the portal's Overview is the drawn dashboard"],
  [
    "/manager/dashboard",
    PORTAL,
    "the portal's Overview is the drawn dashboard",
  ],
  [
    "/manager/academics/academic-structure",
    KEEP,
    "faculties, departments and programmes have no drawn view; W4-LEG-1b repairs its calls",
  ],
  [
    "/manager/academics/academic-year",
    KEEP,
    "the session editor has no drawn view",
  ],
  [
    "/manager/academics/admissions",
    KEEP,
    "admission cycles have no drawn view; W4-LEG-1b repairs its calls",
  ],
  [
    "/manager/academics/course-structure",
    KEEP,
    "the programme/course structure editor has no drawn view",
  ],
  [
    "/manager/academics/courses-management",
    PORTAL,
    "the portal's Courses view is the drawn catalogue; by design it fills from a bulk import, not by hand",
  ],
  [
    "/manager/academics/program-setup",
    KEEP,
    "the programme setup wizard has no drawn view",
  ],
  ["/manager/announcements", PORTAL, "the portal's Announcements view"],
  ["/manager/clearance", KEEP, "clearance has no drawn view"],
  ["/manager/documents", KEEP, "document review has no drawn view"],
  [
    "/manager/finance/fees",
    KEEP,
    "student fee management: the portal's Billing view is the institution's own subscription, not student fees",
  ],
  ["/manager/finance/fees/invoices", KEEP, "student fee management, undrawn"],
  [
    "/manager/finance/fees/reports/collections",
    KEEP,
    "student fee management, undrawn",
  ],
  [
    "/manager/finance/fees/reports/overdue",
    KEEP,
    "student fee management, undrawn",
  ],
  ["/manager/finance/fees/types", KEEP, "student fee management, undrawn"],
  ["/manager/finance/fees/types/new", KEEP, "student fee management, undrawn"],
  ["/manager/finance/fees/types/[id]", KEEP, "student fee management, undrawn"],
  [
    "/manager/grades/grading-schemes",
    KEEP,
    "grading schemes have no drawn view; W4-LEG-1c repairs this surface",
  ],
  [
    "/manager/grades/publish-results",
    KEEP,
    "kept with the rest of the legacy grades surface W4-LEG-1c repairs",
  ],
  [
    "/manager/grades/results",
    KEEP,
    "kept with the rest of the legacy grades surface W4-LEG-1c repairs",
  ],
  [
    "/manager/grades/summary",
    KEEP,
    "kept with the rest of the legacy grades surface W4-LEG-1c repairs",
  ],
  ["/manager/hostels", KEEP, "hostels have no drawn view"],
  [
    "/manager/notification",
    KEEP,
    "notification templates and sends have no drawn view — the portal broadcasts through Announcements and shows the rest on its bell",
  ],
  [
    "/manager/review-applications",
    KEEP,
    "application review belongs to the admission app, which this table leaves alone",
  ],
  [
    "/manager/review-applications/[id]",
    KEEP,
    "application review belongs to the admission app, which this table leaves alone",
  ],
  [
    "/manager/support",
    PORTAL,
    "the portal's Support view, and the ticket it raises",
  ],
  [
    "/manager/users/staff",
    KEEP,
    "the portal's Lecturers view is teaching staff; non-teaching staff have no drawn view",
  ],
  ["/manager/users/students", PORTAL, "the portal's Students view"],
  [
    "/manager/users/summary",
    PORTAL,
    "the portal's Overview carries the institution's own figures",
  ],
  ["/manager/users/tutors", PORTAL, "the portal's Lecturers view"],

  // ─── student ─────────────────────────────────────────────────────────────
  ["/student", LEARN, "the student app's Home"],
  ["/student/dashboard", LEARN, "the student app's Home"],
  ["/student/assessments/[id]", LEARN, "the student app's Quizzes & exams"],
  [
    "/student/assessments/my-assessments",
    LEARN,
    "the student app's Quizzes & exams",
  ],
  [
    "/student/assessments/my-assessments/upcoming",
    LEARN,
    "the student app's Quizzes & exams",
  ],
  ["/student/courses", LEARN, "the student app's Courses"],
  ["/student/notifications", LEARN, "the student app's bell"],
  ["/student/results", LEARN, "the student app's Grades"],
  ["/student/results/grades", LEARN, "the student app's Grades"],
  [
    "/student/attendance",
    KEEP,
    "the student app shows attendance for live classes only; course attendance has no drawn view",
  ],
  ["/student/clearance", KEEP, "clearance has no drawn view"],
  ["/student/documents", KEEP, "the student's documents have no drawn view"],
  ["/student/enrollment", KEEP, "course registration has no drawn view"],
  [
    "/student/fees",
    KEEP,
    "the only surface on which a student pays anything — never redirected",
  ],
  [
    "/student/fees/[invoiceId]",
    KEEP,
    "the only surface on which a student pays anything — never redirected",
  ],
  [
    "/student/fees/payment/callback",
    KEEP,
    "where the gateway returns with its reference — never redirected, query and all",
  ],
  ["/student/hostel", KEEP, "hostels have no drawn view"],
  [
    "/student/moodle/assessments/upcoming",
    KEEP,
    "the Moodle mirror has no drawn view; W4-LEG-1c repairs its calls",
  ],
  [
    "/student/moodle/calendar",
    KEEP,
    "the Moodle mirror has no drawn view; W4-LEG-1c repairs its calls",
  ],
  [
    "/student/moodle/grades",
    KEEP,
    "the Moodle mirror has no drawn view; W4-LEG-1c repairs its calls",
  ],
  [
    "/student/my-application",
    KEEP,
    "the applicant's own admission record, which this table leaves alone",
  ],
  ["/student/settings", KEEP, "the student app has no drawn settings view"],
  ["/student/timetable", KEEP, "the student timetable has no drawn view"],
  [
    "/student/timetable/calendar",
    KEEP,
    "the student timetable has no drawn view",
  ],
  [
    "/student/timetable/upcoming",
    KEEP,
    "the student timetable has no drawn view",
  ],

  // ─── tutor ───────────────────────────────────────────────────────────────
  ["/tutor", PORTAL, "the portal's My teaching"],
  [
    "/tutor/assessments",
    KEEP,
    "a browse over the Moodle mirror, not the portal's own authored papers; W4-LEG-1c repairs its calls",
  ],
  [
    "/tutor/attendance",
    PORTAL,
    "the portal's Live classes carries the register",
  ],
  ["/tutor/courses", PORTAL, "the portal's My courses"],
  ["/tutor/grading/book", PORTAL, "the portal's Grading"],
  ["/tutor/grading/submit", PORTAL, "the portal's Grading"],
  ["/tutor/notifications", PORTAL, "the portal's bell"],
  [
    "/tutor/timetable",
    KEEP,
    "the portal's Live classes lists live sessions, not the lecture timetable",
  ],
]

export const LEGACY_ROUTES: readonly LegacyRoute[] = ENTRIES.map(
  ([path, replacement, reason]) => ({ path, replacement, reason })
)

/**
 * The student's payment surface. Written out here rather than derived, so the
 * guard below cannot be satisfied by a table that renamed the prefix.
 */
const STUDENT_PAYMENT_PATHS = [
  "/student/fees",
  "/student/fees/[invoiceId]",
  "/student/fees/payment/callback",
] as const

/**
 * Refuses to load a table that redirects a page a student pays on.
 *
 * This is not defence against today's table — the test below asserts the same
 * thing — but against the edit that adds a sweeping rule later. It fails on
 * import, so it fails in the test run and the build rather than in front of a
 * student halfway through paying.
 */
for (const path of STUDENT_PAYMENT_PATHS) {
  const route = LEGACY_ROUTES.find((candidate) => candidate.path === path)

  if (route === undefined) {
    throw new Error(
      `Legacy route map: ${path} is missing. The student payment pages must each carry a decision.`
    )
  }

  if (route.replacement !== null) {
    throw new Error(
      `Legacy route map: ${path} is redirected to ${route.replacement}. The student payment pages are never redirected.`
    )
  }
}

const EXACT = new Map(LEGACY_ROUTES.map((route) => [route.path, route]))

const DYNAMIC = LEGACY_ROUTES.filter((route) => route.path.includes("[")).map(
  (route) => ({ route, segments: route.path.split("/") })
)

/** Trailing slashes only — the address is otherwise taken as written. */
function normalise(pathname: string): string {
  return pathname.length > 1 && pathname.endsWith("/")
    ? pathname.slice(0, -1)
    : pathname
}

/**
 * Where this address goes now, or `null` to leave it alone.
 *
 * A literal page wins over a `[param]` one, the way Next.js itself resolves
 * them: `/student/assessments/my-assessments` is its own page, not an
 * assessment whose id happens to read "my-assessments".
 *
 * An address that is not in the table — the portal, the student app, the
 * admission form, anything else — is left alone.
 */
export function legacyReplacement(pathname: string): string | null {
  const path = normalise(pathname)
  const exact = EXACT.get(path)

  if (exact !== undefined) {
    return exact.replacement
  }

  const segments = path.split("/")

  for (const { route, segments: pattern } of DYNAMIC) {
    if (pattern.length !== segments.length) continue

    const fits = pattern.every(
      (segment, index) =>
        segment === segments[index] ||
        (segment.startsWith("[") &&
          segment.endsWith("]") &&
          segments[index] !== "")
    )

    if (fits) {
      return route.replacement
    }
  }

  return null
}

/**
 * Where the legacy chrome's own home link sends the reader.
 *
 * Sidebar's logo and Header's "Home" are the chrome of the whole `(dashboard)`
 * group, not of the staff pages in it — a student reading `/student/fees`, the
 * one surface this table exists to protect, sits inside the same chrome. So
 * the link cannot name one app. It follows the rule the table follows: a
 * student belongs in the student app, everyone else in the institution portal.
 *
 * APPLICANT and GUEST land with the staff roles, and that is a decision rather
 * than an oversight: neither has a drawn app of its own, and neither has a
 * page in this group to click the link from — `(dashboard)` holds admin,
 * director, manager, student and tutor and nothing else. If either is ever
 * given a page here, it needs its own destination rather than this default.
 *
 * A reader with no session resolves to the portal too, which is where the
 * chrome's staff majority signs in.
 */
export function legacyChromeHome(role: string | undefined): string {
  return role === "STUDENT" ? LEARN : PORTAL
}
