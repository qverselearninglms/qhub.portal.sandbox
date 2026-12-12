import { DefaultSession } from "next-auth"
import { UserRole } from "@/config/nav.config"

declare module "next-auth" {
  interface Session {
    user: DefaultSession["user"] & {
      id: string
      username: string
      role: UserRole
      availableRoles: UserRole[]
      roles: UserRole[]
      accessToken: string
      refreshToken: string
      firstName: string | null
      lastName: string | null
      avatar?: string | null
      permissions: string[]
      /**
       * True for platform staff, who administer institutions and belong to
       * none of them. Their session carries no roles or permissions — those
       * are per-institution concepts.
       */
      isPlatform?: boolean
      /**
       * The platform-side role name ("owner", …) for platform staff, null for
       * everyone else. Separate from `roles` because UserRole is the tenant
       * enum and cannot hold a central-database role. Display only.
       */
      platformRole?: string | null
    }
    error?: string
  }

  interface User {
    id: string
    username: string
    role: UserRole
    availableRoles: UserRole[]
    roles: UserRole[]
    accessToken: string
    refreshToken: string
    firstName: string | null
    lastName: string | null
    permissions: string[]
    avatar?: string | null
    isPlatform?: boolean
    platformRole?: string | null
    /**
     * Which institution's API answered this sign-in. Carried to the token so
     * the permissions refresh in `jwt()` — which gets no request, and so no
     * Host header — can re-read the same tenant's endpoint. Never put on the
     * session: the client has no use for it.
     */
    apiBaseUrl?: string
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string
    username?: string
    role?: UserRole
    availableRoles?: UserRole[]
    roles?: UserRole[]
    accessToken?: string
    refreshToken?: string
    firstName?: string | null
    lastName?: string | null
    avatar?: string | null
    permissions?: string[]
    isPlatform?: boolean
    platformRole?: string | null
    /** @see User.apiBaseUrl */
    apiBaseUrl?: string
    /**
     * When `permissions` was last read from the API, as epoch milliseconds.
     * Absent on any session signed in before the refresh shipped, which
     * `permissionsRefreshIsDue` treats as due.
     */
    permissionsCheckedAt?: number
  }
}
