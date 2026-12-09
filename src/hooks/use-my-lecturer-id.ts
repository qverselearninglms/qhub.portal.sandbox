"use client"

/**
 * A tutor's own Lecturer.id — WHICH THIS HOOK NO LONGER ASKS THE API FOR.
 *
 * It called `GET /users/lecturers/me` against a "proposed contract", on the
 * stated expectation that the request would 404 "until the backend adds it".
 * The backend did not add it and decided not to: AuthController puts
 * `lecturerId` on /auth/me instead, and reading your own row through
 * `/users/lecturers/{id}` needs the permission that reads EVERYBODY's, so
 * repointing there would trade a 404 for a 403. The route has never been
 * registered — it is absent from all 1008 the API prints.
 *
 * So the request was a 404 on every tutor session that reached this hook,
 * with `retry: false` keeping it to one. Nothing drawn suffers: every surface
 * downstream of here lives under app/(dashboard)/tutor/, and routeMap marks
 * both /tutor and /tutor/courses PORTAL, so proxy.ts redirects them to
 * /portal before render. The drawn portal resolves lecturerId from /auth/me.
 *
 * Kept as a hook rather than deleted with its consumers, because those
 * consumers are unreachable rather than wrong, and rewiring a surface nobody
 * can open is work with no reader. It answers what it always effectively
 * answered — null — without the round trip. Whoever draws a tutor surface
 * again should read /auth/me's `portal.lecturerId` (see
 * lib/auth/backendAuth.ts), not revive this path.
 *
 * The file it used to cite, MISSING_BACKEND_APIS.md, is not in this repo and
 * is in no commit of it; the pointer was dead as written.
 */
export function useMyLecturerId(): {
  lecturerId: number | null
  isLoading: boolean
} {
  return { lecturerId: null, isLoading: false }
}
