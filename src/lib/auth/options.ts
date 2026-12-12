import type { NextAuthOptions } from "next-auth"
import CredentialsProvider from "next-auth/providers/credentials"
import { UserRole } from "@/config/nav.config"
import {
  isLoginThrottled,
  LOGIN_TOO_MANY_ATTEMPTS,
  loginWithBackend,
} from "@/lib/auth/backendAuth"
import { clientIpFromHeaders } from "@/lib/auth/clientIp"
import { permissionsRefreshPatch } from "@/lib/auth/permissions-refresh"
import {
  loginWithPlatformBackend,
  PlatformLoginError,
} from "@/lib/auth/platformAuth"
import { resolveApiBaseUrl } from "@/lib/tenant/api-origin"

const normalizeRoles = (roles: string[] | undefined): UserRole[] => {
  if (!roles?.length) return []

  return roles
    .map((role) => role.trim().toUpperCase())
    .filter((role): role is UserRole =>
      (Object.values(UserRole) as string[]).includes(role)
    )
}

/**
 * Hostname (port stripped) from a NextAuth request's headers.
 *
 * `x-forwarded-host` wins when present: behind a proxy or load balancer the
 * `host` header is the internal one, and the institution's real subdomain is
 * the forwarded value.
 */
const hostFromHeaders = (
  headers: Record<string, unknown> | undefined
): string | null => {
  if (!headers) return null

  const raw =
    (headers["x-forwarded-host"] as string | undefined) ??
    (headers["host"] as string | undefined)

  if (!raw) return null

  return raw.split(",")[0].trim().split(":")[0].toLowerCase() || null
}

/**
 * What sessions were signed with before a secret was required. It is in this
 * file, so it is public, and production refuses it as it refuses no secret.
 */
const DEV_SECRET = "qhub-portal-dev-secret-change-me"

/** Next sets NEXT_PHASE to this while `next build` loads modules. */
const PRODUCTION_BUILD_PHASE = "phase-production-build"

/**
 * The key every session JWT is signed with.
 *
 * Whoever knows it can mint any session: a staff account's, or a platform
 * console one — isPlatform is just a claim in the token. So production takes
 * it from NEXTAUTH_SECRET only, and a missing, empty or development value
 * stops this module loading instead of signing with a string anyone can read.
 * Sign-in then fails closed, with this message in the server log.
 *
 * `next build` also runs with NODE_ENV=production and loads this module while
 * it collects page data, but the web image is built without its runtime env
 * (deploy/web.Dockerfile: web.env reaches only the running container). The
 * build is let through with no secret at all — never the development one —
 * and the running server checks again when it first loads this module.
 *
 * Outside production the development string remains the fallback, so a local
 * checkout signs in without any setup.
 */
function sessionSecret(): string | undefined {
  const secret = process.env.NEXTAUTH_SECRET
  const configured = secret?.trim() ? secret : undefined

  if (process.env.NODE_ENV !== "production") {
    return configured ?? DEV_SECRET
  }

  if (configured && configured.trim() !== DEV_SECRET) {
    return configured
  }

  if (process.env.NEXT_PHASE === PRODUCTION_BUILD_PHASE) {
    return undefined
  }

  throw new Error(
    "NEXTAUTH_SECRET is missing, empty or the development value. In " +
      "production it must be set to a long random string, e.g. " +
      "`openssl rand -base64 32`, or anyone could forge a signed-in session."
  )
}

export const authOptions: NextAuthOptions = {
  session: {
    strategy: "jwt",
  },
  pages: {
    signIn: "/auth/signin",
  },
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        identifier: { label: "Email or Username", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, req) {
        const password = String(credentials?.password ?? "")
        const identifier = String(credentials?.identifier ?? "").trim()
        if (!identifier || !password) {
          return null
        }

        // Which institution is being signed in to. This runs on the server, so
        // the host has to come from the request rather than window.location —
        // the backend resolves the tenant from it, and getting it wrong would
        // mean authenticating against the wrong institution's user table.
        const host = hostFromHeaders(req?.headers)

        if (!host) {
          return null
        }

        // Used for the sign-in request and then stamped onto the token: the
        // permissions refresh in jwt() gets no request to read a host from,
        // and the API base URL has to stay the one this institution's own
        // sign-in was answered by.
        const apiBaseUrl = resolveApiBaseUrl(host)

        try {
          const user = await loginWithBackend({
            identifier,
            password,
            apiBaseUrl,
            // This server makes the request, so without the browser's address
            // the API's login throttle counts every sign-in here as one.
            clientIp: clientIpFromHeaders(req?.headers),
          })
          //  console.log("user", user)
          //  const updatedUser = elevateToSuperAdmin(user)
          //  console.log(updatedUser)

          // An account whose role could not be established is not signed in.
          // Returning null here is the same refusal as a wrong password —
          // deliberately, because the alternative is admitting somebody whose
          // permissions nothing downstream can reason about.
          if (user.role === null) return null

          return {
            id: user.id,
            name: user.name,
            email: user.email,
            username: user.username,
            role: user.role,
            availableRoles: user.availableRoles,
            roles: user.roles,
            accessToken: user.accessToken,
            refreshToken: user.refreshToken,
            firstName: user.firstName,
            lastName: user.lastName,
            avatar: user.avatar,
            permissions: user.permissions,
            apiBaseUrl,
          }
        } catch (error) {
          // A throttled sign-in is not a wrong password. next-auth surfaces
          // the thrown message as `result.error`, so the code reaches the
          // sign-in screen; returning null would read as CredentialsSignin.
          // /auth/signin draws no state for it and keeps its one refusal.
          if (isLoginThrottled(error)) {
            throw new Error(LOGIN_TOO_MANY_ATTEMPTS)
          }

          return null
        }
      },
    }),

    // Platform staff. A distinct provider rather than a branch inside the one
    // above: these accounts live in the central database, carry no roles or
    // permissions, and authenticate against a different API surface. Keeping
    // them separate means a tenant sign-in can never accidentally return a
    // platform account, or the reverse.
    CredentialsProvider({
      id: "platform-credentials",
      name: "Platform",
      credentials: {
        identifier: { label: "Email or Username", type: "text" },
        password: { label: "Password", type: "password" },
        mfaCode: { label: "Authenticator code", type: "text" },
      },
      async authorize(credentials, req) {
        const password = String(credentials?.password ?? "")
        const identifier = String(credentials?.identifier ?? "").trim()
        const mfaCode = String(credentials?.mfaCode ?? "").trim()
        if (!identifier || !password) {
          return null
        }

        const host = hostFromHeaders(req?.headers)

        if (!host) {
          return null
        }

        // As on the tenant provider: the refresh in jwt() cannot re-derive
        // this, so the value that answered this sign-in rides on the token.
        const apiBaseUrl = resolveApiBaseUrl(host)

        try {
          const user = await loginWithPlatformBackend({
            identifier,
            password,
            mfaCode: mfaCode || undefined,
            apiBaseUrl,
            clientIp: clientIpFromHeaders(req?.headers),
          })

          return {
            id: user.id,
            name:
              [user.firstName, user.lastName].filter(Boolean).join(" ") ||
              user.username,
            email: user.email,
            username: user.username,
            // Platform accounts have no institution role. GUEST is the inert
            // value of the tenant-side enum; isPlatform is what actually
            // distinguishes them, and the proxy gates on that.
            role: UserRole.GUEST,
            availableRoles: [],
            roles: [],
            // The platform role ("owner", "operator", …) is a central-database
            // concept and does not fit UserRole, which is the tenant enum —
            // hence its own field rather than a cast into `roles`. The console
            // only prints it (avatar menu sub-line); permissions are what
            // actually gate anything.
            platformRole: user.roles[0] ?? null,
            accessToken: user.accessToken,
            refreshToken: user.refreshToken,
            firstName: user.firstName,
            lastName: user.lastName,
            avatar: null,
            // Carried through from the API so the console can hide what this
            // account cannot do. Hardcoding [] here left every platform
            // account looking unprivileged to its own UI.
            permissions: user.permissions,
            isPlatform: true,
            apiBaseUrl,
          }
        } catch (error) {
          // Rethrown so the sign-in screen can tell the refusals apart: a code
          // is owed, the account was invited but never set up, the throttle
          // refused the attempt, or the credentials are simply wrong. The
          // console draws no state for the throttle and shows its plain
          // refusal for it. next-auth surfaces the thrown message as
          // `result.error`, and returning null would flatten them all into
          // one unhelpful sentence.
          if (error instanceof PlatformLoginError) {
            throw new Error(error.reason)
          }

          return null
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.id = user.id
        token.role = user.role
        token.availableRoles = user.availableRoles
        token.username = user.username
        token.accessToken = user.accessToken
        token.refreshToken = user.refreshToken
        token.roles = normalizeRoles(user.roles ?? [user.role])
        token.firstName = user.firstName
        token.lastName = user.lastName
        token.avatar = user.avatar
        token.permissions = user.permissions
        token.isPlatform = user.isPlatform ?? false
        token.platformRole = user.platformRole ?? null
        // Which institution's API answered this sign-in, and when the list
        // above was read. authorize() has just read it, so the first re-read
        // is a full interval away rather than on the very next session read.
        token.apiBaseUrl = user.apiBaseUrl
        token.permissionsCheckedAt = Date.now()
        return token
      }

      // pushed from client after apiClient silently refreshed
      if (trigger === "update" && session) {
        if (session.accessToken) token.accessToken = session.accessToken
        if (session.refreshToken) token.refreshToken = session.refreshToken
      }

      // Permissions were read once, at sign-in, and nothing else ever moves
      // them — so a grant an administrator makes today reaches its holder only
      // when they next sign out and in. Re-read them here, on an interval,
      // with the token's own bearer. permissions-refresh.ts carries why the
      // read is server-side instead of being pushed through the `update`
      // payload above, and why only `permissions` is allowed to change.
      const refreshed = await permissionsRefreshPatch(token, Date.now())

      if (refreshed) {
        if (refreshed.permissions) {
          token.permissions = refreshed.permissions
        }
        token.permissionsCheckedAt = refreshed.permissionsCheckedAt
      }

      return token
    },

    async session({ session, token }) {
      if (session.user) {
        session.user.id = (token.id as string | undefined) ?? ""
        session.user.role =
          (token.role as UserRole | undefined) ?? UserRole.STUDENT
        session.user.availableRoles = (token.availableRoles as
          | UserRole[]
          | undefined) ?? [session.user.role]
        session.user.username = (token.username as string | undefined) ?? ""
        session.user.accessToken =
          (token.accessToken as string | undefined) ?? ""
        session.user.refreshToken =
          (token.refreshToken as string | undefined) ?? ""
        session.user.roles = (token.roles as UserRole[] | undefined)?.length
          ? (token.roles as UserRole[])
          : [session.user.role]
        session.user.firstName =
          (token.firstName as string | null | undefined) ?? null
        session.user.lastName =
          (token.lastName as string | null | undefined) ?? null
        session.user.avatar =
          (token.avatar as string | null | undefined) ?? null
        session.user.permissions =
          (token.permissions as string[] | undefined) ?? []
        session.user.isPlatform =
          (token.isPlatform as boolean | undefined) ?? false
        session.user.platformRole =
          (token.platformRole as string | null | undefined) ?? null
      }

      return session
    },
  },
  secret: sessionSecret(),
}
