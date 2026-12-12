import apiClient from "@/lib/clients/apiClient"

/**
 * REFRESHING THE PERMISSIONS SNAPSHOT — a grant that never arrives.
 *
 * Permissions enter this app exactly once. `authorize()` signs in, reads
 * GET /auth/me, and hands the flat `"resource.action"` list to next-auth as
 * `user.permissions`; `jwt()` copies it onto the token on the sign-in branch
 * and `session()` re-serves `token.permissions` verbatim from then on. The
 * zustand store and `usePermissions()` are downstream mirrors of that value,
 * not separate sources — so an administrator who grants `fees.read` changes
 * the database and nothing else. The holder keeps the old list.
 *
 * It does not heal on its own. The session is a signed JWT with no `maxAge`
 * set, so next-auth applies its 30-day default AND re-encodes the cookie with
 * a fresh 30-day expiry on every session read — a rolling window from last
 * use, not a cap from sign-in. An account in daily use never ages out, so
 * "it fixes itself at the next login" is only true for someone who signs out
 * on purpose.
 *
 * WHAT THIS IS AND IS NOT. The API re-derives permissions from the tenant
 * database on every request — the jwt guard loads the user and
 * `hasPermission()` does `loadMissing('roles.permissions')` — and the access
 * token's `roles` claim is read by nothing. So a stale snapshot shows or hides
 * controls; it never grants access. A revoked permission still 403s at the
 * server. This is a correctness problem in what the console OFFERS, and the
 * expensive direction is the quiet one: a grant the user cannot see, so the
 * feature they were just given appears not to exist.
 *
 * WHY THE READ HAPPENS HERE, SERVER-SIDE, AND NOT OVER THE `update()` SEAM.
 * `jwt()` already has an `update` branch, and pushing a fresh list through it
 * from the client looks cheaper. It is not sound. next-auth delivers that
 * argument as `req.body.data` — whatever the browser posted — so trusting it
 * would let a page name its own permissions. The branch's existing two lines
 * copy `accessToken`/`refreshToken`, which are bearer tokens the API checks
 * for itself; a permission list is checked by nobody on the way in. So the
 * refresh re-reads the endpoint from the server with the token's own bearer,
 * and the client gets no say in the answer.
 *
 * It also needs no client plumbing at all. `SessionProvider` is mounted with
 * no props, so next-auth's `refetchOnWindowFocus` default of `true` applies:
 * /api/auth/session is already re-read every time a tab regains visibility,
 * and that re-runs this callback server-side. The trigger exists and already
 * fires — only the re-read was missing.
 *
 * WHY THE BASE URL RIDES ON THE TOKEN. The backend resolves the institution
 * from the Host header, so the API base URL has to carry the tenant's own
 * hostname. `jwt()` receives no request, and `resolveApiBaseUrl()` with no
 * host returns the relative `/api/v1`, which is unresolvable server-side.
 * `NEXT_PUBLIC_API_BASE_URL` cannot stand in for it either — it is unset in
 * production ON PURPOSE, because pinning one origin would point every
 * institution at one tenant's API. So `authorize()` stamps the base URL it
 * already resolved onto the token. That is the same value the sign-in request
 * went to, which means the refresh sends the access token to exactly the host
 * that issued it, and introduces no trust boundary that login did not already
 * cross.
 *
 * WHY NOT `fetchMe()`. The sibling reader in `backendAuth.ts` swallows every
 * failure into `permissions: []`, which is right for login — a sign-in should
 * not fail because a follow-up read did — but is the worst possible answer
 * here. Writing `[]` on a network blip would strip a working console down to
 * nothing until the next interval. So the reader below returns `null` for "no
 * answer" and keeps `[]` meaning what the server actually said. Anything that
 * later collapses the two, by reusing `fetchMe` here or by making this one
 * swallow, reintroduces exactly that.
 *
 * WHAT THIS DELIBERATELY DOES NOT TOUCH. Only `permissions` moves. The role
 * stays as signed in, for a specific reason: `appStore`'s `normalizeRole`
 * does not uppercase what it is given while the login path's does, and
 * /auth/me answers roles as lowercase objects — so feeding a freshly-read role
 * into `setUser` lands on its unknown-role branch, which CLEARS THE SESSION.
 * A refresh that signs people out is worse than a stale menu. The
 * consequence, recorded rather than fixed: `usePermissions()` bypasses every
 * check for SUPER_ADMIN on the persisted `activeRole`, so refreshing
 * permissions alone will not narrow a demoted super admin's console. Closing
 * that means making the role safe to refresh first.
 */

/**
 * How long a snapshot is trusted before the next session read re-reads it.
 *
 * The endpoint is throttled at 300 requests/minute keyed on tenant + user, and
 * that budget is SHARED with every other authenticated call the console makes,
 * so this cannot run on every session read: a focused tab re-reads the session
 * often, and each read reaches this callback. Five minutes keeps a grant's
 * worst-case invisibility inside a coffee break while costing at most one
 * extra API call per five minutes per active session.
 */
export const PERMISSIONS_REFRESH_INTERVAL_MS = 5 * 60 * 1000

/** The token fields this refresh reads. A subset of the JWT, so it is testable. */
export type PermissionsRefreshToken = {
  accessToken?: string
  apiBaseUrl?: string
  isPlatform?: boolean
  permissions?: string[]
  permissionsCheckedAt?: number
}

/** What to merge onto the token. Absent `permissions` means "keep what is there". */
export type PermissionsRefreshPatch = {
  permissions?: string[]
  permissionsCheckedAt: number
}

/**
 * Whether the snapshot is old enough to re-read.
 *
 * A missing or non-numeric stamp counts as due — that is the state every
 * session signed in before this shipped is in, so those refresh once on their
 * next session read rather than staying frozen until they sign out.
 *
 * A stamp in the future also counts as due. It means the clock moved
 * backwards, and the alternative is a session that never refreshes again until
 * real time catches up with the bad stamp.
 */
export function permissionsRefreshIsDue(
  checkedAt: unknown,
  now: number
): boolean {
  if (typeof checkedAt !== "number" || !Number.isFinite(checkedAt)) {
    return true
  }

  if (checkedAt > now) {
    return true
  }

  return now - checkedAt >= PERMISSIONS_REFRESH_INTERVAL_MS
}

/**
 * Re-reads the account's permission list, or `null` if the question could not
 * be answered.
 *
 * Both consoles answer the same shape — the tenant's AuthController::me() and
 * the platform's PlatformAuthController::me() each carry `permissions` as a
 * flat string list — so the only difference is which path to ask. The bearer
 * goes on as an explicit header rather than through apiClient's shared token
 * state, which is both what `authorize()`'s own read does and what keeps the
 * client's 401 -> refresh interceptor from firing for a server-side call.
 *
 * A response whose `permissions` is not an array is treated as no answer, not
 * as an empty list. If the endpoint's shape ever changes, the cost of being
 * wrong here is every console in the estate emptying its own menus.
 */
export async function readPermissions(
  token: PermissionsRefreshToken
): Promise<string[] | null> {
  const { accessToken, apiBaseUrl, isPlatform } = token

  if (!accessToken || !apiBaseUrl) {
    return null
  }

  try {
    const me = await apiClient.get<{ permissions?: unknown }>(
      isPlatform ? "/platform/auth/me" : "/auth/me",
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        baseURL: apiBaseUrl,
      }
    )

    if (!Array.isArray(me?.permissions)) {
      return null
    }

    return me.permissions.filter(
      (name): name is string => typeof name === "string"
    )
  } catch {
    // A 401, a timeout, a 500 — none of them is evidence that this account
    // holds nothing, and the caller keeps its existing list.
    return null
  }
}

/**
 * The token patch for one `jwt()` invocation, or `null` to leave it alone.
 *
 * Returns `null` while the snapshot is still fresh and when the token carries
 * nothing to ask with, so the overwhelming majority of session reads cost
 * nothing and write nothing.
 *
 * On a failed read it still advances the stamp. Without that, an API outage
 * turns every session read into another attempt — and with focus refetching
 * that is a retry storm against the one endpoint already known to be
 * unreachable. Advancing costs a stale list for one more interval, which is
 * the state the session was already in.
 */
export async function permissionsRefreshPatch(
  token: PermissionsRefreshToken,
  now: number
): Promise<PermissionsRefreshPatch | null> {
  if (!permissionsRefreshIsDue(token.permissionsCheckedAt, now)) {
    return null
  }

  if (!token.accessToken || !token.apiBaseUrl) {
    return null
  }

  const permissions = await readPermissions(token)

  if (permissions === null) {
    return { permissionsCheckedAt: now }
  }

  return { permissions, permissionsCheckedAt: now }
}
