/** The institution portal's two roles and their nav sets, from the bundle 25 canvas. */

/**
 * The shells a signed-in member of staff can hold.
 *
 * `bursary` is B123's: "an oversight, not a decision: bursary is admitted.
 * The finance role belongs in the institution portal." It was absent, so a
 * bursary officer — the one role whose whole job is the fees screens — was
 * told the account has no portal access.
 */
export type PortalRole = "admin" | "lect" | "bursary"

export type PortalView =
  | "overview"
  | "students"
  | "lect"
  | "courses"
  | "lessons"
  | "live"
  | "disc"
  | "assess"
  | "grades"
  | "results"
  | "media"
  | "msgs"
  | "announce"
  | "support"
  // The two flag-gated admin views (B75, B77). Both are in the nav set below
  // and both are governed by `moduleGate`: the entry is drawn only where the
  // institution has the module AND this build has its screens.
  | "acc"
  | "billing"
  | "inst"
  | "settings"

export type NavEntry = { view: PortalView; label: string; d: string }

/**
 * The two nav sets. They are not a subset relationship: the same view carries
 * a different label per role ("Courses" against "My courses"), because an
 * admin looks at the institution's courses and a lecturer at their own.
 */
export const NAV_ADMIN: NavEntry[] = [
  { view: "overview", label: "Overview", d: "M4 11l8-7 8 7M6 9v11h12V9" },
  {
    view: "students",
    label: "Students",
    d: "M17 21v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2M12 3a4 4 0 110 8 4 4 0 010-8zM23 21v-2a4 4 0 00-3-3.87",
  },
  {
    view: "lect",
    label: "Lecturers",
    d: "M22 10L12 5 2 10l10 5 10-5zM6 12v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5",
  },
  {
    view: "courses",
    label: "Courses",
    d: "M4 19.5A2.5 2.5 0 016.5 17H20M4 19.5A2.5 2.5 0 006.5 22H20V2H6.5A2.5 2.5 0 004 4.5v15z",
  },
  {
    view: "results",
    label: "Results",
    d: "M9 11l3 3L22 4M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11",
  },
  { view: "media", label: "Media", d: "M3 5h18v14H3zM10 9.5l5 2.5-5 2.5z" },
  {
    view: "announce",
    label: "Announcements",
    d: "M3 11l18-8-4 16-6-4-3 4-1-6-4-2z",
  },
  {
    view: "support",
    label: "Support",
    d: "M21 11.5a8.38 8.38 0 01-8.5 8.5 8.5 8.5 0 118.5-8.5zM12 17v.5M12 13a2.5 2.5 0 10-2.5-2.5",
  },
  /**
   * IP:3053 — label and icon verbatim, and in the canvas's own position:
   * Accommodation, then Billing, then Instalments. Both of these entries are
   * flag-gated (README B75 GATING, B77 FLAG), so `moduleGate` decides whether
   * they reach the rail; they stay in this list either way, because the crumb
   * over the isn't-enabled card is read from here.
   */
  {
    view: "acc",
    label: "Accommodation",
    d: "M3 18V7M3 14h18v4M21 18v-3a3 3 0 00-3-3h-8v2M7 12a2 2 0 100-4 2 2 0 000 4z",
  },
  { view: "billing", label: "Billing", d: "M2 7h20v10H2zM2 11h20" },
  /**
   * IP:3055. "Instalments" in the rail, one L, as drawn — the registry's own
   * label for the same flag is "Installment plans", and the isn't-enabled card
   * uses each spelling exactly where the canvas puts it.
   */
  {
    view: "inst",
    label: "Instalments",
    d: "M2 7h20v10H2zM6 11h3M11 11h3M16 11h2M6 14h12",
  },
  {
    view: "settings",
    label: "Settings",
    d: "M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09a1.65 1.65 0 00-1-1.51 1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09a1.65 1.65 0 001.51-1 1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33h0a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51h0a1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82v0a1.65 1.65 0 001.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z",
  },
]

/**
 * The bursary's rail: an ORDERED SUBSET of the admin one, in B123's order.
 *
 * Derived rather than copied, exactly as the canvas derives it
 * (`BURS.map(k => NAVA.find(nv => nv[0] === k))`), so a label or icon changed
 * on an admin entry cannot drift from the same entry here.
 *
 * WHAT IS HIDDEN, not refused: Overview, Lecturers, Courses, Results, Media
 * and Announcements. B123 — "these aren't finance work" — and hiding follows
 * B105's "hide, don't refuse".
 *
 * `collect` (Fee collection, B115) IS IN B123'S LIST AND IS NOT HERE, because
 * this build has no such view: NAV_ADMIN carries overview, students, lect,
 * courses, results, media, announce, support, acc, billing, inst and
 * settings. Putting a rail entry in front of a view that does not exist is
 * the defect fd507d4 fixed and nav.config.test.ts now guards — a student's
 * Payments link pointed at a page nobody had built. It goes in with B115's
 * own slice, and the test below fails if somebody adds the key without the
 * view.
 */
const BURSARY_RAIL: PortalView[] = [
  "billing",
  "inst",
  "acc",
  "students",
  "support",
  "settings",
]

export const NAV_LECTURER: NavEntry[] = [
  { view: "overview", label: "My teaching", d: "M4 11l8-7 8 7M6 9v11h12V9" },
  {
    view: "students",
    label: "My students",
    d: "M17 21v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2M12 3a4 4 0 110 8 4 4 0 010-8z",
  },
  {
    view: "courses",
    label: "My courses",
    d: "M4 19.5A2.5 2.5 0 016.5 17H20M4 19.5A2.5 2.5 0 006.5 22H20V2H6.5A2.5 2.5 0 004 4.5v15z",
  },
  {
    view: "lessons",
    label: "Lessons",
    d: "M2 3h6a4 4 0 014 4v14a3 3 0 00-3-3H2zM22 3h-6a4 4 0 00-4 4v14a3 3 0 013-3h7z",
  },
  {
    view: "live",
    label: "Live classes",
    d: "M23 7l-7 5 7 5V7zM14 5H3a2 2 0 00-2 2v10a2 2 0 002 2h11a2 2 0 002-2V7a2 2 0 00-2-2z",
  },
  {
    view: "disc",
    label: "Discussions",
    d: "M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2v10z",
  },
  {
    view: "assess",
    label: "Assessments",
    d: "M9 11l3 3L22 4M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11",
  },
  {
    view: "grades",
    label: "Grading",
    d: "M12 20h9M16.5 3.5a2.12 2.12 0 013 3L7 19l-4 1 1-4L16.5 3.5z",
  },
  { view: "media", label: "Media", d: "M3 5h18v14H3zM10 9.5l5 2.5-5 2.5z" },
  {
    view: "msgs",
    label: "Messages",
    d: "M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2v10zM8 9h8M8 13h5",
  },
  {
    view: "announce",
    label: "Announcements",
    d: "M3 11l18-8-4 16-6-4-3 4-1-6-4-2z",
  },
  {
    view: "support",
    label: "Support",
    d: "M21 11.5a8.38 8.38 0 01-8.5 8.5 8.5 8.5 0 118.5-8.5z",
  },
]

export type PortalNotice = { text: string; when: string }

/**
 * The portal role for a signed-in user, from the session's roles.
 *
 * Design's rule: the role comes from the session, never inferred from the
 * email address. Returns null for anyone who is not portal staff — students
 * have their own app, and being able to authenticate is not the same as
 * belonging here.
 */
export function portalRoleFor(roles: string[]): PortalRole | null {
  if (roles.includes("TUTOR")) return "lect"

  const staff = ["ADMIN", "SUPER_ADMIN", "STAFF", "HOD", "DEAN", "DIRECTOR"]
  if (roles.some((r) => staff.includes(r))) return "admin"

  // AFTER the staff check, which is what makes somebody holding both land in
  // the admin shell: B123 — "a person holding both admin and bursary gets the
  // admin shell, with Billing first in the rail. There's no view switch,
  // because finance views are already in the admin shell."
  if (roles.includes("BURSARY")) return "bursary"

  return null
}

/**
 * The rail this shell draws, BEFORE the module gate.
 *
 * Role selection only. B123's "(if the module is on)" for Instalments and
 * Accommodation is not applied here, and deliberately: the shell already runs
 * every rail through `visibleNav(nav, portalViewFlag, flags,
 * PORTAL_SURFACE_BUILT)`, which answers the same question from the
 * institution's flags AND from whether this build has the screen. Filtering
 * here as well would be a second answer to one question — and the weaker of
 * the two, since it knows nothing about surfaces that are flagged on but
 * unbuilt.
 *
 * So the bursary's entries are gated by exactly the mechanism the admin's
 * already were, and nothing about that mechanism changed.
 */
export function portalNavFor(role: PortalRole): NavEntry[] {
  if (role === "lect") return NAV_LECTURER

  if (role === "bursary") {
    return BURSARY_RAIL.map(
      (view) => NAV_ADMIN.find((entry) => entry.view === view) as NavEntry
    )
  }

  return NAV_ADMIN
}

/**
 * The drawn label of the screen someone was on, for the expired banner's
 * "…you'll land back on {screen}" (bundle 46 §"Bundle 71").
 *
 * Read off the nav sets above rather than the canvas's own `names` map
 * (IP:2025). That map is keyed by canvas view keys and, where it overlaps this
 * union, it disagrees: it has no entry at all for `msgs`, `results`, `lessons`
 * or `support`, and it names `lect` "lecturers" — so five of the admin shell's
 * ten screens and two of the lecturer's twelve would silently fall through to
 * the fallback while a sixth printed a label nobody sees in the sidebar. The
 * nav IS the drawn list of screen names, so taking them from there means the
 * banner and the sidebar cannot drift apart.
 *
 * Per ROLE, because the same view carries a different label in each shell — an
 * admin's "Courses" is a lecturer's "My courses" — and the banner should say
 * what that person was actually looking at. The role's own nav is also exactly
 * the set of screens that shell can reach, so anything outside it has no drawn
 * name and returns null: the caller then draws the ruled fallback, "the screen
 * you were on".
 */
export function portalScreenLabel(
  role: PortalRole,
  view: PortalView
): string | null {
  // The bursary's labels are the admin's: its rail is a subset of that one,
  // so reading from NAV_ADMIN keeps one answer for what a view is called.
  const nav = role === "lect" ? NAV_LECTURER : NAV_ADMIN

  return nav.find((entry) => entry.view === view)?.label ?? null
}

/** Whether a remembered screen is one of this shell's own — see the banner's
 * return-to promise. The value comes out of this browser's own storage, so a
 * string that is no longer a view (a union that changed between releases)
 * must not be set as one. */
export function isPortalView(
  view: string | null | undefined
): view is PortalView {
  return (
    typeof view === "string" &&
    NAV_ADMIN.concat(NAV_LECTURER).some((entry) => entry.view === view)
  )
}
