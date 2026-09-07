import type { BackendStudentProfile } from "@/lib/auth/backendAuth"

/**
 * Rebuilding the signed-in student from a bearer that outlived the page.
 *
 * The session lived only in component state, so every refresh threw the
 * student back to the sign-in screen while a perfectly good access token sat
 * in localStorage — the app was signed out and the API was not.
 *
 * This is the decision half of that, kept pure so it can be tested: given what
 * GET /auth/me answers, is this a student session or not one? The gate it
 * re-applies is the same one the sign-in form applies, because a refresh must
 * not be a way past it — the two apps share an origin and a token store, so
 * the bearer in localStorage may well belong to a LECTURER who signed into the
 * staff portal in another tab.
 */

/**
 * GET /auth/me, in the shape it actually answers.
 *
 * Declared here rather than imported so the node-environment test does not
 * pull in apiClient — importing it executes `setRefreshHandler` at module
 * load and drags axios in with it.
 *
 * Note this is NOT the shape POST /auth/login answers. Login sends
 * `roles: string[]`; /auth/me sends `roles: [{ id, name }]` — objects. The
 * old gate did `String(r).toUpperCase()` over the list, which for an object
 * yields "[OBJECT OBJECT]", so reusing it here would fail every student.
 * There is also no `name` on this payload, only firstName/lastName.
 */
export type BackendMe = {
  id?: number | string
  email?: string | null
  username?: string | null
  firstName?: string | null
  lastName?: string | null
  isActive?: boolean
  roles?: Array<{ id?: number; name?: string | null }> | null
  student?: BackendStudentProfile | null
}

export type LearnSession = {
  name: string
  matric: string
  profile: BackendStudentProfile | null
}

/**
 * The session this payload describes, or null if it describes no student.
 *
 * Null covers three different noes, deliberately collapsed into one because
 * the screen behind them is the same drawn sign-in: not a student, an account
 * the registry has deactivated, and a payload carrying no roles at all.
 */
export function toLearnSession(me: BackendMe): LearnSession | null {
  // Deactivation is checked at login (`abort_if(! $user->is_active, 403)`) and
  // NOT on /auth/me, which only asks for a valid token. Without this clause a
  // student suspended mid-session keeps their app until the token expires.
  if (me.isActive === false) return null

  const names = Array.isArray(me.roles)
    ? me.roles.map((r) => String(r?.name ?? "").toUpperCase())
    : []

  // The roles table stores them lowercase — 'student', not 'STUDENT'.
  if (!names.includes("STUDENT")) return null

  const first = me.firstName?.trim() ?? ""
  const last = me.lastName?.trim() ?? ""
  const matric = me.student?.matricNumber?.trim() ?? ""

  return {
    // Empty rather than a stand-in. The login path falls back to a literal
    // "Portal User" when it knows nothing; on a student's own home screen
    // that reads as somebody else's name, so this degrades to empty instead.
    name:
      [first, last].filter((p) => p !== "").join(" ") ||
      me.username?.trim() ||
      me.email?.trim() ||
      matric ||
      "",
    // The record's matric, not the string somebody typed into the sign-in box.
    matric,
    profile: me.student ?? null,
  }
}
