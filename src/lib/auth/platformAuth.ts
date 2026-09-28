import { errorMessage } from "@/lib/api-error"
import apiClient from "@/lib/clients/apiClient"
import {
  readSessionEnd,
  sessionEndReasonFromRefusal,
  writeSessionEnd,
} from "@/lib/session/store"
import {
  clearStoredAuthTokens,
  getStoredRefreshToken,
  isLoginThrottled,
  loginRequestOptions,
  storeAccessToken,
  storeRefreshToken,
} from "@/lib/auth/backendAuth"
// Type only, so nothing of the browser's enrolment walk (next-auth/react,
// the QR) reaches the server-side sign-in in lib/auth/options.ts.
import type { PlatformEnrolmentStart } from "@/lib/auth/platformSetPassword"

/**
 * Sign-in for platform staff, against the central database.
 *
 * Separate from backendAuth.ts because a platform account is not an
 * institution's user: it has no roles, no permissions, and no tenant. Its token
 * is signed under a different key and is rejected by every institution's API.
 */

export type PlatformAuthUser = {
  id: string
  email: string
  username: string
  firstName: string | null
  lastName: string | null
  accessToken: string
  refreshToken: string
  /** What this account may do. Drives what the console renders, never what it allows. */
  permissions: string[]
  roles: string[]
}

type PlatformLoginResponse = {
  accessToken?: string
  refreshToken?: string
  /** Present with 202 when the password was right and the code is still owed. */
  mfaRequired?: boolean
  /**
   * Present with 202 when the password was right and the account has no
   * authenticator yet (D15a): no session, a ten-minute enrolment token
   * instead.
   */
  mfaEnrolmentRequired?: boolean
  enrolmentToken?: string
  message?: string
  user?: {
    id: number | string
    email: string
    username: string
    firstName?: string | null
    lastName?: string | null
    permissions?: string[]
    roles?: string[]
  }
}

/**
 * Why a sign-in did not produce a session.
 *
 * Three outcomes, deliberately distinguished, because the console says
 * something different for each and saying the wrong one wastes the person's
 * time. In particular an invited account that has never set a password is NOT
 * a wrong password — telling somebody to check their typing when the real
 * answer is "use the link in your invitation" sends them round in circles.
 *
 * TOO_MANY_ATTEMPTS is the API's login throttle. The console draws no state
 * for it and shows its plain refusal, as it did when a 429 read as
 * INVALID_CREDENTIALS; the reason is kept distinct so it is not a wrong
 * password anywhere it is read.
 *
 * MFA_ENROLMENT_REQUIRED is a right password on an account with no
 * authenticator (D15a). Not a refusal either: the card walks into enrolment.
 */
export type PlatformLoginFailure =
  | "MFA_REQUIRED"
  | "MFA_ENROLMENT_REQUIRED"
  | "PASSWORD_NOT_SET"
  | "ACCOUNT_INACTIVE"
  | "TOO_MANY_ATTEMPTS"
  | "INVALID_CREDENTIALS"

export class PlatformLoginError extends Error {
  constructor(
    public readonly reason: PlatformLoginFailure,
    message: string
  ) {
    super(message)
    this.name = "PlatformLoginError"
  }
}

/**
 * The API answers a correct password on an MFA account with 202 and
 * `mfaRequired`, expecting the same credentials again with the code. Axios
 * treats 202 as success, so this is read off the body rather than caught.
 */
const isMfaChallenge = (response: PlatformLoginResponse): boolean =>
  response.mfaRequired === true

/**
 * The API answers a right password on an account with no authenticator with
 * 202 and `mfaEnrolmentRequired` (D15a). Read off the body like the code
 * challenge, and never mistaken for a session: no pair comes with it.
 */
const isEnrolmentChallenge = (response: PlatformLoginResponse): boolean =>
  response.mfaEnrolmentRequired === true

/**
 * Why a login call was refused, read off the failure apiClient threw.
 *
 * 403 covers two different refusals and the console must not merge them:
 * one is fixable by the person, the other is not.
 *
 * The words come from the one reader (errorMessage), not off `.message`: an
 * ApiClientError carries the body on `.data`, and when the body had no message
 * of its own `.message` is the HTTP status text ("Forbidden"), which says
 * nothing about which of the two 403s this is. Falling back to no words at all
 * is right here — an empty string is not an invitation, so a 403 with nothing
 * to read is the refusal the person cannot fix.
 */
const platformLoginFailure = (error: unknown): PlatformLoginFailure => {
  if (isLoginThrottled(error)) {
    return "TOO_MANY_ATTEMPTS"
  }

  const status = (error as { status?: number } | null)?.status
  const message = errorMessage(error, "")

  if (status === 403) {
    return /invitation/i.test(message) ? "PASSWORD_NOT_SET" : "ACCOUNT_INACTIVE"
  }

  return "INVALID_CREDENTIALS"
}

export const loginWithPlatformBackend = async (payload: {
  identifier: string
  password: string
  mfaCode?: string
  apiBaseUrl?: string
  /**
   * The browser's address, already validated by clientIpFromHeaders(). Sent
   * as X-Forwarded-For on both the password step and the code step, which
   * are the same request.
   */
  clientIp?: string | null
}): Promise<PlatformAuthUser> => {
  let response: PlatformLoginResponse

  try {
    response = await apiClient.post<PlatformLoginResponse>(
      "/platform/auth/login",
      {
        emailOrUsername: payload.identifier,
        password: payload.password,
        // Omitted on the first attempt. The API replies 202 asking for it.
        ...(payload.mfaCode ? { mfaCode: payload.mfaCode } : {}),
      },
      loginRequestOptions(payload)
    )
  } catch (error) {
    const status = (error as { status?: number } | null)?.status
    const message =
      (error as { message?: string } | null)?.message ?? "Sign-in failed."

    // Server-side only, and deliberately loud: every failure below collapses
    // into INVALID_CREDENTIALS for the browser, which is right for the user
    // and useless for diagnosing an outage. The real cause belongs in the
    // logs, where a wrong base URL or an unreachable API is distinguishable
    // from a genuinely wrong password.
    if (typeof window === "undefined") {
      console.error("[platform-login] failed", {
        baseUrl: payload.apiBaseUrl,
        status,
        message,
        code: (error as { code?: string } | null)?.code,
      })
    }

    throw new PlatformLoginError(platformLoginFailure(error), message)
  }

  if (isMfaChallenge(response)) {
    throw new PlatformLoginError(
      "MFA_REQUIRED",
      response.message ?? "Enter the six-digit code from your authenticator."
    )
  }

  // No authenticator yet, so no session (D15a). The enrolment token that
  // came with this answer is dropped here on purpose: authorize() can hand
  // the browser nothing but an error string, and a token has no business in
  // one. The sign-in card asks for its own (beginPlatformSigninEnrolment),
  // and issuing that one ends this.
  if (isEnrolmentChallenge(response)) {
    throw new PlatformLoginError(
      "MFA_ENROLMENT_REQUIRED",
      "Enrol an authenticator before the console opens."
    )
  }

  if (!response.user || !response.accessToken || !response.refreshToken) {
    throw new Error("Invalid authentication response from platform API.")
  }

  return {
    id: String(response.user.id),
    email: response.user.email,
    username: response.user.username,
    firstName: response.user.firstName ?? null,
    lastName: response.user.lastName ?? null,
    accessToken: response.accessToken,
    refreshToken: response.refreshToken,
    permissions: response.user.permissions ?? [],
    roles: response.user.roles ?? [],
  }
}

/**
 * Refresh a platform session.
 *
 * Platform access tokens live 15 minutes, so without this the console breaks
 * silently a quarter of an hour after sign-in and cannot recover — every
 * request 401s with "Unauthenticated" and the operator has to sign out and back
 * in. The tenant refresh endpoint cannot serve this: /auth/refresh resolves
 * against a tenant database, and on the platform host no tenant is bound, so it
 * 500s.
 */
let platformRefreshInFlight: Promise<string | null> | null = null

export const refreshWithPlatformBackend = async (): Promise<string | null> => {
  // Single-flight. Refresh tokens are single-use — rotating one revokes it — so
  // two requests 401ing at the same moment would fire two refreshes, and the
  // second would present a token the first had just revoked. That is not
  // theoretical: it took out the institutions list while the dashboard beside
  // it loaded fine, because they raced.
  if (platformRefreshInFlight) {
    return platformRefreshInFlight
  }

  platformRefreshInFlight = performPlatformRefresh().finally(() => {
    platformRefreshInFlight = null
  })

  return platformRefreshInFlight
}

const performPlatformRefresh = async (): Promise<string | null> => {
  const refreshToken = getStoredRefreshToken()

  if (!refreshToken) {
    return null
  }

  try {
    const response = await apiClient.post<{
      accessToken?: string
      refreshToken?: string
    }>(
      "/platform/auth/refresh",
      { refreshToken },
      // Without this the 401 that triggered the refresh would trigger another
      // refresh, recursively.
      { skipAuthRefresh: true }
    )

    if (!response.accessToken) {
      clearStoredAuthTokens()
      return null
    }

    storeAccessToken(response.accessToken)
    storeRefreshToken(response.refreshToken ?? refreshToken)

    return response.accessToken
  } catch (error) {
    // Why the refresh was refused, before the tokens go. The server is the
    // authority on the absolute cap — it carries the sign-in instant on the
    // refresh token itself and refuses 401 SESSION_EXPIRED with reason `cap`
    // (B73) — and without reading that reason here the refusal reaches the
    // sign-in card as nothing at all, which is a blank screen where the ruling
    // draws an explanation.
    //
    // Only when nothing has been recorded already: the shell's own ticker
    // usually gets there first, and it knows the screen and the drafts, which
    // this path does not.
    if (!readSessionEnd("console")) {
      writeSessionEnd("console", {
        view: null,
        drafts: {},
        at: Date.now(),
        reason: sessionEndReasonFromRefusal(error),
        where: null,
      })
    }

    clearStoredAuthTokens()
    return null
  }
}

/** True when this browser is on the platform console's host. */
export const isPlatformHost = (): boolean => {
  if (typeof window === "undefined") return false

  const platformHost =
    process.env.NEXT_PUBLIC_PLATFORM_HOST?.trim().toLowerCase()

  return (
    !!platformHost && window.location.hostname.toLowerCase() === platformHost
  )
}

/**
 * Ask for a reset or invitation link.
 *
 * The API answers identically whether or not the address is registered, and
 * this screen must not undo that by behaving differently on failure — so the
 * caller reports "sent" either way.
 */
export const requestPlatformPasswordReset = async (
  email: string
): Promise<void> => {
  await apiClient.post("/platform/auth/forgot-password", { email })
}

// --- The sign-in card's next step ------------------------------------------
//
// The card only applies these. Where a sign-in goes — the console, the code,
// the invitation refusal, or into enrolment — is decided here, where it can
// be tested without a DOM.

/**
 * Where the console sign-in card goes next.
 *
 * - `console` — a session opened.
 * - `mfa` — the password was right; the code is owed.
 * - `enrol` — the password was right and the account has no authenticator
 *   (D15a): the card walks into "Enrol your authenticator" on this token.
 * - `unset` — invited but never set up. Not a wrong password.
 * - `plain` — the plain refusal: wrong credentials, a wrong code, a switched
 *   off account, or the throttle.
 * - `again` — the enrolment requirement was switched off between the two
 *   calls below; the sign-in will now open a session, so run it once more.
 */
export type PlatformSigninNext =
  | { next: "console" }
  | { next: "mfa" }
  | ({ next: "enrol"; enrolmentToken: string } & PlatformEnrolmentStart)
  | { next: "unset" }
  | { next: "plain" }
  | { next: "again" }

/**
 * Runs a sign-in unless one is already running.
 *
 * The card disables its button while a sign-in runs, but Enter on a field
 * reaches the same call. A second sign-in in flight is not harmless: on an
 * account with no authenticator each one fetches an enrolment token, and each
 * new token ends the last, so whichever answer landed last could put a QR on
 * screen for a token already ended — and every extra one counts twice against
 * the login throttle. A call made while one runs is dropped, not queued. The
 * gate reopens when the running one settles, however it settles, so a sign-in
 * that failed outright never leaves the card unable to try again.
 */
export type PlatformSigninGate = (run: () => Promise<void>) => Promise<void>

/** One gate per sign-in card, held for as long as the card is. */
export function createPlatformSigninGate(): PlatformSigninGate {
  let running = false

  return async (run) => {
    if (running) return
    running = true

    try {
      await run()
    } finally {
      running = false
    }
  }
}

/** Begins enrolment on a token: startPlatformEnrolment, in the browser. */
export type PlatformEnrolmentStarter = (
  enrolmentToken: string
) => Promise<PlatformEnrolmentStart>

/**
 * What the card does with the answer signIn("platform-credentials") gave.
 *
 * `error` is the reason authorize() threw (lib/auth/options.ts rethrows a
 * PlatformLoginError's reason as the message, and next-auth hands the
 * message back). An enrolment answer walks on into enrolment here.
 */
export async function platformSigninNext(
  result: { ok?: boolean; error?: string | null } | undefined,
  credentials: { identifier: string; password: string },
  start: PlatformEnrolmentStarter
): Promise<PlatformSigninNext> {
  if (result?.ok) {
    return { next: "console" }
  }

  switch (result?.error) {
    case "MFA_REQUIRED":
      return { next: "mfa" }
    case "PASSWORD_NOT_SET":
      return { next: "unset" }
    case "MFA_ENROLMENT_REQUIRED":
      return beginPlatformSigninEnrolment(credentials, start)
    default:
      return { next: "plain" }
  }
}

/**
 * Fetch an enrolment token for this browser, then begin enrolment on it.
 *
 * The token the server-side sign-in received never reaches the browser (see
 * loginWithPlatformBackend), so the card makes the same login call itself,
 * straight to the API. It carries no bearer and sets off no refresh: nothing
 * this browser holds is sent or touched. A new enrolment token ends the one
 * the server-side call was given, so only this one stays open.
 *
 * The answer can differ from the first call's if something changed between
 * them, and each is taken as it now stands: an authenticator enrolled since
 * asks for the code; a session issued because the requirement was switched
 * off is ended at once, never held here, and the sign-in runs again.
 */
export async function beginPlatformSigninEnrolment(
  credentials: { identifier: string; password: string },
  start: PlatformEnrolmentStarter
): Promise<PlatformSigninNext> {
  let response: PlatformLoginResponse

  try {
    response = await apiClient.post<PlatformLoginResponse>(
      "/platform/auth/login",
      {
        emailOrUsername: credentials.identifier.trim(),
        password: credentials.password,
      },
      { skipAuthRefresh: true }
    )
  } catch (error) {
    return platformLoginFailure(error) === "PASSWORD_NOT_SET"
      ? { next: "unset" }
      : { next: "plain" }
  }

  const enrolmentToken =
    response?.mfaEnrolmentRequired === true &&
    typeof response.enrolmentToken === "string" &&
    response.enrolmentToken !== ""
      ? response.enrolmentToken
      : null

  if (enrolmentToken !== null) {
    return { next: "enrol", enrolmentToken, ...(await start(enrolmentToken)) }
  }

  if (response && isMfaChallenge(response)) {
    return { next: "mfa" }
  }

  if (typeof response?.accessToken === "string" && response.accessToken) {
    await endUnheldSession(response.accessToken)
    return { next: "again" }
  }

  return { next: "plain" }
}

/**
 * End a session this browser was handed but will not hold: a console session
 * is a NextAuth one, and this pair can never become it.
 */
const endUnheldSession = async (accessToken: string): Promise<void> => {
  try {
    await apiClient.post(
      "/platform/auth/logout",
      {},
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        skipAuthRefresh: true,
      }
    )
  } catch {
    // It expires on its own. Not a reason to keep the person out.
  }
}
