import { UserRole } from "@/config/nav.config"
import { errorCode, errorStatus } from "@/lib/api-error"
import apiClient, { type RequestOptions } from "@/lib/clients/apiClient"
import { type SessionApp } from "@/lib/session/policy"
import {
  readSessionEnd,
  sessionEndReasonFromRefusal,
  writeSessionEnd,
} from "@/lib/session/store"

const REFRESH_TOKEN_KEY = "refresh_token"

/**
 * Which app's session these bearers belong to, for the tab that is open.
 *
 * The institution portal and the student app share this module, and they share
 * its `access_token` / `refresh_token` keys — they are served from the same
 * institution host, so localStorage does not tell them apart. But the ruling
 * gives them different session keys (`qv-sx-portal` against `qv-sx-student`),
 * so when the server refuses to rotate a refresh token, the banner has to be
 * written under the key of the app that was actually being used.
 *
 * Only one of the two route groups is ever mounted in a tab, so the shell that
 * mounted registers itself here (`useSessionTimeout`'s app, set beside it) and
 * clears it on unmount. Null means no session surface is mounted — the legacy
 * dashboard, say — and then nothing is written down: a banner belongs to a
 * sign-in screen that draws one.
 */
let tabSessionApp: SessionApp | null = null

export const setTabSessionApp = (app: SessionApp | null): void => {
  tabSessionApp = app
}
let refreshInFlight: Promise<string | null> | null = null
const isDev = process.env.NODE_ENV === "development"

const logRefreshDebug = (event: string, details?: Record<string, unknown>) => {
  if (!isDev) return
  if (details) {
    console.debug("[auth:refresh]", event, details)
    return
  }
  console.debug("[auth:refresh]", event)
}

type BackendRoleValue = string | null | undefined

export type BackendAuthTokens = {
  accessToken?: string | null
  access_token?: string | null
  refreshToken?: string | null
  refresh_token?: string | null
}

export type BackendAuthUser = {
  id: string | number
  email?: string | null
  username?: string | null
  name?: string | null
  firstName?: string | null
  lastName?: string | null
  role?: BackendRoleValue
  roles?: BackendRoleValue[]
  permissions?: string[]
  avatar?: string | null
}

export type BackendAuthResponse = BackendAuthTokens & {
  user?: BackendAuthUser
  message?: string
}

export type BackendLoginPayload = {
  identifier: string
  password: string
  /**
   * The institution's host, e.g. unilag.qhub.ng. Carried explicitly because
   * this runs inside NextAuth's authorize() on the SERVER, where the shared
   * apiClient has no window to derive a hostname from — and the backend picks
   * the institution purely from the host the request arrives on.
   */
  apiBaseUrl?: string
  /**
   * The browser's address when the sign-in is made by the Next.js server on
   * its behalf, already validated by clientIpFromHeaders(). Sent as
   * X-Forwarded-For so the API's login throttle counts that browser rather
   * than this server. Browser-direct sign-ins leave it out.
   */
  clientIp?: string | null
}

/** The API's typed code on a login refused by its throttle. */
export const LOGIN_TOO_MANY_ATTEMPTS = "TOO_MANY_ATTEMPTS"

/**
 * Whether a failed login request was refused by the API's throttle.
 *
 * The status is read as well as the code, because a proxy in front of the API
 * can answer 429 without the body.
 */
export const isLoginThrottled = (error: unknown): boolean =>
  errorCode(error) === LOGIN_TOO_MANY_ATTEMPTS || errorStatus(error) === 429

/**
 * Request options for a login call: the tenant's API origin, and the
 * browser's address when there is one.
 */
export const loginRequestOptions = (payload: {
  apiBaseUrl?: string
  clientIp?: string | null
}): RequestOptions => ({
  ...(payload.apiBaseUrl ? { baseURL: payload.apiBaseUrl } : {}),
  ...(payload.clientIp
    ? { headers: { "X-Forwarded-For": payload.clientIp } }
    : {}),
})

export type BackendRegisterPayload = {
  email: string
  username: string
  password: string
  firstName?: string
  middleName?: string
  lastName?: string
  phoneNumber?: string
}

export type BackendRefreshResponse = BackendAuthTokens & {
  message?: string
}

/**
 * The signed-in user's own student record, as /auth/me returns it.
 *
 * Facts, not copy: the level's number rather than "200L", a week count rather
 * than "week 6 of 13". Null throughout is meaningful — no student record, no
 * level recorded yet, or no active semester — and each null is a state the UI
 * words for itself.
 */
export type BackendStudentHomeStats = {
  attendance: { percent: number; attended: number; of: number } | null
  semesterAverage: { percent: number; graded: number; of: number } | null
  unread: number | null
}

export type BackendStudentProfile = {
  id: number
  matricNumber: string
  status: string
  level: { name: string; numericValue: number } | null
  programme: { name: string; code: string } | null
  academicWeek: { current: number; total: number } | null
  homeStats: BackendStudentHomeStats
}

/**
 * Which institution-portal shells the account holds, as GET /auth/me answers
 * it (D14c). Left as the wire sends it — the portal narrows it itself, in
 * modules/portal/data/shells, which is where the switch is drawn.
 *
 * `shells` puts the lecturer first when it is held, which is exactly
 * portalRoleFor's tutor-wins answer, so this key says which shells exist and
 * NOT where anybody lands on sign-in.
 */
export type BackendPortalShells = {
  shells?: unknown
  defaultShell?: unknown
  dual?: unknown
  lecturerId?: unknown
  home?: unknown
}

export type NormalizedBackendAuthUser = {
  id: string
  email: string
  username: string
  name: string
  firstName: string | null
  lastName: string | null
  /**
   * Null when no role could be established.
   *
   * It used to fall back to STUDENT, which turned "we do not know what this
   * account is" into "this account is a student" — and the student app's own
   * gate reads this list, so an account whose role nobody recognised was
   * admitted to it. Not knowing is not the same as being a student.
   */
  role: UserRole | null
  availableRoles: UserRole[]
  roles: UserRole[]
  permissions: string[]
  avatar: string | null
}

const normalizeRole = (value: BackendRoleValue): UserRole | null => {
  if (!value) return null

  const normalized = value.trim().toUpperCase()
  return (Object.values(UserRole) as string[]).includes(normalized)
    ? (normalized as UserRole)
    : null
}

const normalizeRoleList = (
  values: BackendRoleValue[] | undefined
): UserRole[] => {
  if (!values?.length) return []

  return values
    .map((value) => normalizeRole(value))
    .filter((value): value is UserRole => Boolean(value))
}

const pickToken = (payload: BackendAuthTokens): string | null => {
  if (typeof payload.accessToken === "string" && payload.accessToken)
    return payload.accessToken
  if (typeof payload.access_token === "string" && payload.access_token)
    return payload.access_token
  return null
}

const pickRefreshToken = (payload: BackendAuthTokens): string | null => {
  if (typeof payload.refreshToken === "string" && payload.refreshToken)
    return payload.refreshToken
  if (typeof payload.refresh_token === "string" && payload.refresh_token)
    return payload.refresh_token
  return null
}

export const getStoredRefreshToken = (): string | null => {
  if (typeof window === "undefined") return null

  try {
    return localStorage.getItem(REFRESH_TOKEN_KEY)
  } catch {
    return null
  }
}

export const storeRefreshToken = (token: string | null): void => {
  if (typeof window === "undefined") return

  try {
    if (token) {
      localStorage.setItem(REFRESH_TOKEN_KEY, token)
    } else {
      localStorage.removeItem(REFRESH_TOKEN_KEY)
    }
  } catch {
    // Ignore storage failures.
  }
}

export const storeAccessToken = (token: string | null): void => {
  apiClient.setAccessToken(token, "local")
}

export const storeAuthTokens = (payload: BackendAuthTokens): void => {
  const accessToken = pickToken(payload)
  const refreshToken = pickRefreshToken(payload)

  storeAccessToken(accessToken)
  storeRefreshToken(refreshToken)
}

export const clearStoredAuthTokens = (): void => {
  apiClient.clearAccessToken()

  if (typeof window === "undefined") return

  try {
    localStorage.removeItem(REFRESH_TOKEN_KEY)
  } catch {
    // Ignore storage failures.
  }
}

export const normalizeBackendAuthUser = (
  payload: BackendAuthResponse
): NormalizedBackendAuthUser | null => {
  const user = payload.user
  if (!user) return null

  const roles = normalizeRoleList(user.roles)
  // POST /auth/login sends no `role` key at all — the user object is
  // {id, email, username, firstName, lastName, roles} — so `roles[0]` is the
  // real source and the first term is here for the endpoints that do send one.
  //
  // Null when neither says anything we recognise. `normalizeRoleList` DROPS a
  // name that is not in the UserRole enum, so a legitimate role the backend
  // grows before the frontend learns it arrives here as an empty list: it must
  // read as unknown, never as a default.
  const primaryRole = normalizeRole(user.role) ?? roles[0] ?? null
  const availableRoles = roles
  const email = String(user.email ?? "").trim()
  const username = String(user.username ?? "").trim()
  const firstName = user.firstName?.trim() ?? null
  const lastName = user.lastName?.trim() ?? null
  const name =
    user.name?.trim() ||
    [firstName, lastName].filter(Boolean).join(" ").trim() ||
    username ||
    email ||
    "Portal User"

  return {
    id: String(user.id),
    email,
    username,
    name,
    firstName,
    lastName,
    role: primaryRole,
    availableRoles,
    // Not seeded with `primaryRole`: a fabricated value laundered into both
    // lists is seen twice by every `[user.role, ...user.roles]` union check.
    roles,
    permissions: user.permissions ?? [],
    avatar: user.avatar ?? null,
  }
}

// Real API: GET /auth/me — Bruno: auth/Me.bru. /auth/login's response only
// carries `roles: string[]`, not permissions (see auth_README.md), so the
// real, backend-granted permission list has to be fetched separately right
// after login. Called with an explicit bearer header (not apiClient's shared
// token state) since this runs inside NextAuth's authorize() before the
// token has been persisted anywhere. Best-effort: a failed lookup here
// degrades to zero permissions rather than failing the whole login.
//
// This is one flat list for the whole account, same as the real backend
// returns — it does not vary by which of the account's roles is currently
// active, so a multi-role user (e.g. TUTOR + HOD) sees the union of both
// regardless of which role they're switched to. That's a backend modeling
// choice, not something the frontend works around.
const fetchMe = async (
  accessToken: string,
  apiBaseUrl?: string
): Promise<{
  permissions: string[]
  student: BackendStudentProfile | null
  portal: BackendPortalShells | null
}> => {
  try {
    const me = await apiClient.get<{
      permissions?: string[]
      student?: BackendStudentProfile | null
      portal?: BackendPortalShells | null
    }>("/auth/me", {
      headers: { Authorization: `Bearer ${accessToken}` },
      ...(apiBaseUrl ? { baseURL: apiBaseUrl } : {}),
    })

    return {
      permissions: me.permissions ?? [],
      student: me.student ?? null,
      // Null, not {}: "this lookup did not answer" and "this account holds
      // one shell" have to stay different facts, and the switch is a door.
      portal: me.portal ?? null,
    }
  } catch {
    return { permissions: [], student: null, portal: null }
  }
}

export const loginWithBackend = async (
  payload: BackendLoginPayload
): Promise<
  NormalizedBackendAuthUser & {
    accessToken: string
    refreshToken: string
    student: BackendStudentProfile | null
    portal: BackendPortalShells | null
  }
> => {
  const response = await apiClient.post<BackendAuthResponse>(
    "/auth/login",
    {
      emailOrUsername: payload.identifier,
      password: payload.password,
    },
    loginRequestOptions(payload)
  )

  const normalizedUser = normalizeBackendAuthUser(response)
  const accessToken = pickToken(response)
  const refreshToken = pickRefreshToken(response)

  if (!normalizedUser || !accessToken || !refreshToken) {
    throw new Error("Invalid authentication response from backend.")
  }

  const { permissions, student, portal } = await fetchMe(
    accessToken,
    payload.apiBaseUrl
  )

  return {
    ...normalizedUser,
    permissions,
    student,
    portal,
    accessToken,
    refreshToken,
  }
}

export const registerWithBackend = async (
  payload: BackendRegisterPayload
): Promise<BackendAuthResponse> => {
  return apiClient.post<BackendAuthResponse>("/auth/register", payload)
}

/**
 * Why the server refused to rotate, written down before the bearers go.
 *
 * The server is the authority on the absolute cap: it stamps the sign-in
 * instant on the refresh token itself and carries it across every rotation, so
 * a session over its twelve hours is refused here even if this tab's own ticker
 * never noticed. Without reading the reason it sent, that refusal reached the
 * sign-in card as nothing at all — a blank form where the ruling draws an
 * explanation — because this catch discarded the error and only logged it.
 *
 * `sessionEndReasonFromRefusal` reads `error.reason` off the 401
 * `SESSION_EXPIRED` envelope (B73) and falls back to the code for an API that
 * has not shipped the reason yet — the two repos deploy separately.
 *
 * Only when nothing has been recorded already. The shell's own ticker usually
 * gets there first, and it knows the screen and the open drafts, which this
 * path cannot see: a request failing in the background has no view.
 */
const noteRefusedRefresh = (error: unknown): void => {
  const app = tabSessionApp
  if (app === null || readSessionEnd(app)) return

  writeSessionEnd(app, {
    view: null,
    drafts: {},
    at: Date.now(),
    reason: sessionEndReasonFromRefusal(error),
    where: null,
  })
}

/**
 * A SESSION THAT CANNOT BE RENEWED, WHERE THE SERVER NEVER SAID SO.
 *
 * `noteRefusedRefresh` covers the case where /auth/refresh answered with a
 * refusal to read. Two other paths end a session just as finally and recorded
 * nothing at all:
 *
 *  - there is no refresh token to send, so the request is never made;
 *  - the response came back without an access token in it.
 *
 * Both left the shell signed-in with a bearer it could not renew. Nothing
 * consumed a record because none was written, so the session never ended, the
 * banner never appeared, and every polling read — the bell is one, on a timer
 * from every screen — answered 401 for as long as the tab stayed open.
 *
 * GUARDED ON AN ACCESS TOKEN HAVING EXISTED, which is what makes this a
 * SESSION ending rather than a request failing. Someone who was never signed
 * in has no access token, so a 401 on their behalf writes nothing and they are
 * shown no banner — the same distinction `noteRefusedRefresh`'s caller relies
 * on, and the reason a mistyped password at sign-in must not sign anybody out.
 *
 * "refresh" is the existing reason for exactly this: the session could not be
 * renewed. No new vocabulary.
 */
const noteUnrenewableSession = (): void => {
  const app = tabSessionApp
  if (app === null || !apiClient.hasAuthToken() || readSessionEnd(app)) return

  writeSessionEnd(app, {
    view: null,
    drafts: {},
    at: Date.now(),
    reason: "refresh",
    where: null,
  })
}

const refreshWithBackend = async (): Promise<string | null> => {
  if (refreshInFlight) {
    logRefreshDebug("join-in-flight")
    return refreshInFlight
  }

  logRefreshDebug("start")
  refreshInFlight = (async () => {
    const refreshToken = getStoredRefreshToken()
    if (!refreshToken) {
      logRefreshDebug("missing-refresh-token")
      // A bearer with nothing to renew it is a dead session, not a passing
      // failure — and leaving the access token in place meant it was sent
      // again on the next poll, and the next, each one answering 401.
      noteUnrenewableSession()
      clearStoredAuthTokens()
      return null
    }

    try {
      const response = await apiClient.post<BackendRefreshResponse>(
        "/auth/refresh",
        { refreshToken },
        { skipAuthRefresh: true }
      )

      const nextAccessToken = pickToken(response)
      const nextRefreshToken = pickRefreshToken(response) ?? refreshToken

      if (!nextAccessToken) {
        logRefreshDebug("empty-access-token-in-response")
        // A 200 with no token in it refuses the session as surely as a 401
        // does; it just does not throw, which is why this path recorded
        // nothing and the shell stayed signed-in.
        noteUnrenewableSession()
        clearStoredAuthTokens()
        return null
      }

      storeAccessToken(nextAccessToken)
      storeRefreshToken(nextRefreshToken)
      logRefreshDebug("success", {
        accessTokenLength: nextAccessToken.length,
        rotatedRefreshToken: nextRefreshToken !== refreshToken,
      })

      return nextAccessToken
    } catch (error) {
      logRefreshDebug("failed", {
        error: error instanceof Error ? error.message : "unknown",
      })
      noteRefusedRefresh(error)
      clearStoredAuthTokens()
      return null
    }
  })()

  try {
    return await refreshInFlight
  } finally {
    logRefreshDebug("settled-clear-in-flight")
    refreshInFlight = null
  }
}

// Real API: POST /auth/forgot-password — Bruno: auth/Forgot Password.bru.
// Public. Always resolves with the same generic message whether or not the
// email exists (the backend enforces this to prevent account enumeration).
export const requestPasswordReset = async (email: string): Promise<void> => {
  await apiClient.post("/auth/forgot-password", { email })
}

// Real API: POST /auth/invitation/renew (bundle 64). Public, on the
// institution's host, through the same client the forgot-password form uses —
// and, like it, with no bearer: the person asking has no session. The API
// answers 200 with the forgot-password body whatever happened (renewed, held
// back by its one-a-minute cooldown, revoked, accepted, still valid, no such
// account), so a resolved call says only that the request was taken; 422 is
// the address and 429 the limiter it shares with forgot-password.
export const requestInvitationRenewal = async (
  email: string
): Promise<void> => {
  await apiClient.post("/auth/invitation/renew", { email })
}

export type SetPasswordTokenState = "VALID" | "EXPIRED" | "USED" | "INVALID"

/** Whose sign-in a set-password link leads back to; null when unknown. */
export type SetPasswordAudience = "STAFF" | "STUDENT" | null

/**
 * Why the link exists. A reset the account holder asked for, an invitation an
 * admin sent, or null when the endpoint could not say — the check answers for
 * both token families off one page (bundle 58 Q5), and phase 4's API added
 * "INVITE" to the two values it used to return.
 */
export type SetPasswordPurpose = "RESET" | "INVITE" | null

export type SetPasswordCheck = {
  state: SetPasswordTokenState
  audience: SetPasswordAudience
  purpose: SetPasswordPurpose
}

// Real API: POST /auth/set-password/check. Public. Always 200 with a state,
// for any body; it never consumes the token and never says whose it is. The
// token travels in the body, which keeps it out of this request's URL only:
// the page's own address still carries it.
export const checkSetPasswordToken = async (
  token: string
): Promise<SetPasswordCheck> => {
  return apiClient.post<SetPasswordCheck>("/auth/set-password/check", {
    token,
  })
}

// Real API: POST /auth/reset-password — Bruno: auth/Reset Password.bru.
// Public. Revokes all of the user's refresh tokens server-side on success —
// they must sign in again afterward. The 200 names the audience of the account
// whose password was set, so "Go to sign in" routes right even when the
// page-load check never answered.
export const resetPasswordWithToken = async (
  token: string,
  newPassword: string
): Promise<{ audience: SetPasswordAudience }> => {
  const body = await apiClient.post<{ audience?: unknown } | null | undefined>(
    "/auth/reset-password",
    { token, newPassword }
  )
  const audience = body?.audience

  return {
    audience: audience === "STAFF" || audience === "STUDENT" ? audience : null,
  }
}

export type AdminCreateUserPayload = {
  email: string
  username: string
  password: string
  firstName?: string
  middleName?: string
  lastName?: string
  phoneNumber?: string
  roleIds: number[]
}

// Real API: POST /auth/users — Bruno: auth/Users - Create (Admin).bru.
// Admin only. Lets an admin create an account and assign role(s) in one
// call — the account is `isVerified: true` immediately (admin-vouched),
// unlike public Register. Needed for onboarding staff who don't
// self-register (bursary, registrar, HOD, etc.).
export const adminCreateUser = async (
  payload: AdminCreateUserPayload
): Promise<{ data: { id: number } }> => {
  return apiClient.post("/auth/users", payload, { access_token: true })
}

// Real API: POST /auth/logout — Bruno: auth/Logout.bru. Revokes the refresh
// token server-side and audit-logs the logout. Best-effort: a failed call
// here (expired token, network error) must never block the client-side
// sign-out that follows it at every call site.
/**
 * GET /auth/me for the rehydrate path, with errors left to propagate.
 *
 * Deliberately not `fetchMe` below, which swallows every failure into an empty
 * result: that makes a 401 indistinguishable from "authenticated, but not a
 * student", and those two have to end in different places. It also sends the
 * bearer as an explicit header rather than `access_token: true`, so the
 * 401 -> refresh interceptor never fires for it — an expired access token
 * would read as "signed out" while a usable refresh token sat beside it.
 */
export const fetchCurrentUser = async <T>(): Promise<T> =>
  apiClient.get<T>("/auth/me", { access_token: true })

/** Whether a bearer survived the page — i.e. whether rehydrating is worth a request. */
export const hasStoredAccessToken = (): boolean => apiClient.hasAuthToken()

export const logoutFromBackend = async (): Promise<void> => {
  const refreshToken = getStoredRefreshToken()
  try {
    await apiClient.post(
      "/auth/logout",
      refreshToken ? { refreshToken } : undefined,
      { access_token: true }
    )
  } catch {
    // Ignore — proceed with client-side logout regardless.
  } finally {
    clearStoredAuthTokens()
  }
}

/**
 * Which refresh endpoint to use is decided per call, from the host — not from
 * React state.
 *
 * A platform session and a tenant session refresh against different endpoints,
 * and this handler is registered at module load, long before any session
 * resolves. Deciding here means the choice cannot depend on an effect having
 * already run, which is exactly the kind of ordering bug that only shows up
 * once a token expires.
 */
apiClient.setRefreshHandler(async () => {
  const { isPlatformHost, refreshWithPlatformBackend } =
    await import("@/lib/auth/platformAuth")

  return isPlatformHost() ? refreshWithPlatformBackend() : refreshWithBackend()
})
