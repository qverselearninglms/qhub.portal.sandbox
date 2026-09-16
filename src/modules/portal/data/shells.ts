import {
  NAV_ADMIN,
  NAV_LECTURER,
  type PortalRole,
  type PortalView,
} from "@/modules/portal/types"

/**
 * The view switch a dual-role account gets (D14c) — the pill beside the role
 * tag, IP39:202-203, and where each shell opens.
 *
 * Dual is "holding tutor PLUS any admin-shell role (staff/hod/dean/director/
 * admin/super_admin)" (bundle 60 D14c, README39:1206-1207). That rule is the
 * API's: GET /auth/me answers `portal.shells`, and this file reads it rather
 * than re-deciding from the role list. A rule about what a person may see
 * belongs in one place, and the portal is not it.
 *
 * WHERE A SWITCH LANDS — the ruling and the canvas disagree, and the RULING
 * WINS. IP39:2253 sends BOTH directions to "overview"
 * (`{ role: isAdmin ? "lect" : "admin", view: "overview" }`); bundle 60 D14c
 * rules "The lecturer shell's home = My courses" (README39:1207), which is the
 * view NAV_LECTURER labels "My courses" — `courses`. So switching INTO the
 * lecturer shell lands on My courses, not on My teaching. The admin shell's
 * home is ruled nowhere, and stays "overview": the view sign-in has always
 * landed on, and the first entry of the admin nav.
 *
 * WHERE SIGN-IN LANDS A DUAL-ROLE ACCOUNT IS RULED: the ADMIN shell. D14 (c)
 * (README39:883-887): "A person with both admin and tutor roles gets the ADMIN
 * shell with a visible "Teaching view" switch; never two logins." — repeated
 * at README39:1125 ("dual-role admins see a pill") and in the canvas's own
 * comment at IP39:2250. So `signInLanding` does not take portalRoleFor's
 * tutor-wins answer for such an account. The API's `portal.defaultShell`
 * gives the same answer (admin for a dual account); the portal still works it
 * out here, so where a person lands does not hang on that key.
 */

/** IP39:203, the pill's title. */
export const ROLE_SWITCH_TITLE =
  "You hold both admin and teaching roles — one login, two views"

/** IP39:2252 — the label names the shell the pill switches TO. */
export const TEACHING_VIEW = "Teaching view"
export const ADMIN_VIEW = "Admin view"

/** IP39:2254 — the bell line each switch writes, keyed by the shell left behind. */
const NOTICE_LEAVING_ADMIN =
  "Teaching view — you're seeing what you see as a lecturer; your admin rights are unchanged"
const NOTICE_LEAVING_LECTURER = "Admin view — back to the institution shell"

/**
 * Each shell's home, as the ruling has it. The API sends the same map on
 * `portal.home`; this is what stands in when it did not answer.
 */
export const SHELL_HOME: Record<PortalRole, PortalView> = {
  lect: "courses",
  admin: "overview",
}

/** What the portal keeps of /auth/me's `portal` key. */
export type PortalShells = {
  /** Whether both shells are held — the pill's whole condition. */
  dual: boolean
  /** Where each shell opens, the API's answer where it gave one. */
  home: Record<PortalRole, PortalView>
}

/** No session, or an /auth/me that could not be read: one shell, no pill. */
export const NO_SHELLS: PortalShells = { dual: false, home: SHELL_HOME }

const SHELL_KEYS: PortalRole[] = ["lect", "admin"]

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null

/**
 * A home the shell can actually be sent to: one of ITS OWN nav entries.
 *
 * The map is read off the wire, and a shell has no screen for a view its nav
 * does not carry — an admin home of "lessons" would land on a blank frame.
 * Anything this build does not recognise falls back to the ruled home.
 */
const isHome = (v: unknown, shell: PortalRole): v is PortalView =>
  typeof v === "string" &&
  (shell === "admin" ? NAV_ADMIN : NAV_LECTURER).some((n) => n.view === v)

/**
 * /auth/me's `portal` key, narrowed.
 *
 * Absent, null or a shape this build does not recognise reads as "one shell":
 * the pill is a door, and a door drawn on a guess is worse than no door. The
 * roles are NOT consulted as a second opinion — that is the rule this key
 * exists to stop the portal keeping its own copy of.
 */
export function toPortalShells(payload: unknown): PortalShells {
  if (!isRecord(payload)) return NO_SHELLS

  const shells = Array.isArray(payload.shells) ? payload.shells : []
  const dual = SHELL_KEYS.every((shell) => shells.includes(shell))

  const wire = isRecord(payload.home) ? payload.home : {}
  const home = {
    lect: isHome(wire.lect, "lect") ? wire.lect : SHELL_HOME.lect,
    admin: isHome(wire.admin, "admin") ? wire.admin : SHELL_HOME.admin,
  }

  return { dual, home }
}

/** The shell the pill switches to — there are two, so it is the other one. */
export function otherShell(role: PortalRole): PortalRole {
  return role === "admin" ? "lect" : "admin"
}

/** IP39:2252, read off the shell you are in now. */
export function roleSwitchLabel(role: PortalRole): string {
  return role === "admin" ? TEACHING_VIEW : ADMIN_VIEW
}

/**
 * IP39:2254, also read off the shell you are LEAVING — the canvas evaluates
 * `isAdmin` before the switch, and the sentence is about where you have just
 * arrived.
 */
export function roleSwitchNotice(role: PortalRole): string {
  return role === "admin" ? NOTICE_LEAVING_ADMIN : NOTICE_LEAVING_LECTURER
}

/** Where a switch into `role` lands (D14c: the view's home). */
export function shellHome(shells: PortalShells, role: PortalRole): PortalView {
  return shells.home[role]
}

/**
 * The shell and view a successful sign-in opens.
 *
 * `singleShell` is portalRoleFor's answer from the session's roles, and it is
 * still the portal-access gate: null means no portal at all, whatever else
 * the response says. A dual-role account opens the ADMIN shell on its home
 * (D14 (c), README39:883-887). Every other account keeps its one shell on
 * "overview", the view the canvas's sign-in sets (IP39:2001).
 */
export function signInLanding(
  shells: PortalShells,
  singleShell: PortalRole | null
): { role: PortalRole; view: PortalView } | null {
  if (singleShell === null) return null

  if (shells.dual) return { role: "admin", view: shellHome(shells, "admin") }

  return { role: singleShell, view: "overview" }
}
