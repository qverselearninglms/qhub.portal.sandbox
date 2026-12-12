import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { post, get } = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn() }))

// backendAuth registers its refresh handler on the client when it loads.
vi.mock("@/lib/clients/apiClient", () => ({
  default: { post, get, setRefreshHandler: vi.fn() },
}))

import { authOptions } from "@/lib/auth/options"
import { UserRole } from "@/config/nav.config"

/**
 * The server-side sign-ins: which address the API is told about, and what a
 * throttled attempt turns into.
 *
 * Both authorize() functions run on the Next.js server, so the API sees this
 * server's address unless the request says otherwise. The browser's address
 * comes from the X-Real-IP header nginx sets, and goes to the API as
 * X-Forwarded-For only when it is exactly one valid IP.
 */

type Authorize = (
  credentials: Record<string, string>,
  req: { headers?: Record<string, unknown> }
) => Promise<unknown>

const authorizeOf = (id: string): Authorize => {
  const provider = authOptions.providers.find((p) => {
    const options = (p as { options?: { id?: string } }).options
    return (options?.id ?? p.id) === id
  }) as { options: { authorize: Authorize } } | undefined

  if (!provider) throw new Error(`no provider ${id}`)

  return provider.options.authorize
}

const tenantAuthorize = authorizeOf("credentials")
const platformAuthorize = authorizeOf("platform-credentials")

const HOST = "unilag.qhub.localhost"

const tenantSignIn = (headers: Record<string, unknown>) =>
  tenantAuthorize(
    { identifier: "adaeze.okafor@unilag.edu.ng", password: "Password@123" },
    { headers: { host: HOST, ...headers } }
  )

const platformSignIn = (headers: Record<string, unknown>) =>
  platformAuthorize(
    {
      identifier: "ops@qhub.io",
      password: "Password@123",
      mfaCode: "",
    },
    { headers: { host: HOST, ...headers } }
  )

/** The request options the login call was sent with. */
const loginOptions = (path: string) => {
  const call = post.mock.calls.find(([url]) => url === path)
  if (!call) throw new Error(`${path} was not called`)

  return call[2] as { baseURL?: string; headers?: Record<string, string> }
}

/** The shape apiClient throws: the status, and the response body on data. */
const refusal = (status: number, body: unknown = {}) =>
  Object.assign(new Error("refused"), { status, data: body })

const THROTTLED_BODY = {
  message: "Too many tries — wait 10 minutes. Your account is not locked.",
  error: { code: "TOO_MANY_ATTEMPTS", retryAfter: 600 },
}

const tenantLoginResponse = {
  accessToken: "access",
  refreshToken: "refresh",
  user: {
    id: 7,
    email: "adaeze.okafor@unilag.edu.ng",
    username: "aokafor",
    roles: ["tutor"],
  },
}

const platformLoginResponse = {
  accessToken: "access",
  refreshToken: "refresh",
  user: { id: 3, email: "ops@qhub.io", username: "ops" },
}

beforeEach(() => {
  post.mockReset()
  get.mockReset()
  get.mockResolvedValue({ permissions: [] })
  vi.spyOn(console, "error").mockImplementation(() => undefined)
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe.each([
  ["tenant", "/auth/login", tenantSignIn, tenantLoginResponse],
  ["platform", "/platform/auth/login", platformSignIn, platformLoginResponse],
] as const)("%s authorize()", (_label, path, signIn, response) => {
  beforeEach(() => {
    post.mockResolvedValue(response)
  })

  it.each(["203.0.113.9", "2001:db8::1"])(
    "sends X-Forwarded-For %j when X-Real-IP is a valid address",
    async (ip) => {
      await signIn({ "x-real-ip": ip })

      expect(loginOptions(path).headers).toEqual({ "X-Forwarded-For": ip })
    }
  )

  it.each([
    ["missing", {}],
    ["empty", { "x-real-ip": "" }],
    ["not an address", { "x-real-ip": "unknown" }],
    ["a list", { "x-real-ip": "203.0.113.9, 198.51.100.7" }],
    ["several values", { "x-real-ip": ["203.0.113.9", "198.51.100.7"] }],
    // The browser's own forwarded-for is never passed on.
    ["only in the browser's X-Forwarded-For", { "x-forwarded-for": "6.6.6.6" }],
  ])(
    "sends no X-Forwarded-For when X-Real-IP is %s",
    async (_case, headers) => {
      await signIn(headers)

      const options = loginOptions(path)
      expect(options.headers).toBeUndefined()
      expect(JSON.stringify(options).toLowerCase()).not.toContain("forwarded")
      expect(JSON.stringify(options)).not.toContain("6.6.6.6")
    }
  )
})

describe("a throttled sign-in", () => {
  it("surfaces TOO_MANY_ATTEMPTS from the tenant provider, not a silent null", async () => {
    post.mockRejectedValue(refusal(429, THROTTLED_BODY))

    await expect(tenantSignIn({})).rejects.toThrow(/^TOO_MANY_ATTEMPTS$/)
  })

  it("reads a bare 429 on the tenant provider as the throttle too", async () => {
    post.mockRejectedValue(refusal(429))

    await expect(tenantSignIn({})).rejects.toThrow(/^TOO_MANY_ATTEMPTS$/)
  })

  it("still refuses a wrong tenant password with null", async () => {
    post.mockRejectedValue(
      refusal(401, { message: "Invalid email/username or password" })
    )

    await expect(tenantSignIn({})).resolves.toBeNull()
  })

  it("surfaces TOO_MANY_ATTEMPTS from the platform provider", async () => {
    post.mockRejectedValue(refusal(429, THROTTLED_BODY))

    await expect(platformSignIn({})).rejects.toThrow(/^TOO_MANY_ATTEMPTS$/)
  })

  it("still reads a wrong platform password as INVALID_CREDENTIALS", async () => {
    post.mockRejectedValue(refusal(401, { message: "Invalid credentials" }))

    await expect(platformSignIn({})).rejects.toThrow(/^INVALID_CREDENTIALS$/)
  })
})

/**
 * The platform role on the wire, and where it lands.
 *
 * The API names the role ("owner"), and the console prints it under the email
 * in the avatar menu (canvas MI:317). It cannot ride `roles`, which is typed
 * as the tenant-side UserRole enum, so it travels as its own field all the way
 * to the session. Dropping it here is what left the drawn sub-line rendering
 * the email alone.
 */
describe("the platform role carried into the session", () => {
  const jwt = authOptions.callbacks!.jwt!
  const session = authOptions.callbacks!.session!

  type Callbacks = {
    jwt: (a: { token: Record<string, unknown>; user?: unknown }) => unknown
    session: (a: {
      session: { user: Record<string, unknown> }
      token: Record<string, unknown>
    }) => unknown
  }

  const runJwt = (user: unknown) =>
    (jwt as unknown as Callbacks["jwt"])({ token: {}, user }) as Promise<
      Record<string, unknown>
    >

  const runSession = (token: Record<string, unknown>) =>
    (session as unknown as Callbacks["session"])({
      session: { user: {} },
      token,
    }) as Promise<{ user: Record<string, unknown> }>

  it("names the role the API returned on the platform authorize", async () => {
    post.mockResolvedValue({
      ...platformLoginResponse,
      user: { ...platformLoginResponse.user, roles: ["owner"] },
    })

    const user = (await platformSignIn({})) as { platformRole?: unknown }

    expect(user.platformRole).toBe("owner")
  })

  it("is null when the API named no role", async () => {
    post.mockResolvedValue(platformLoginResponse)

    const user = (await platformSignIn({})) as { platformRole?: unknown }

    expect(user.platformRole).toBeNull()
  })

  it("survives the jwt and session callbacks", async () => {
    const token = await runJwt({
      id: "3",
      role: UserRole.GUEST,
      availableRoles: [],
      roles: [],
      username: "ops",
      accessToken: "a",
      refreshToken: "r",
      firstName: null,
      lastName: null,
      avatar: null,
      permissions: [],
      isPlatform: true,
      platformRole: "owner",
    })

    expect(token.platformRole).toBe("owner")

    const result = await runSession(token)

    expect(result.user.platformRole).toBe("owner")
  })

  it("is null on a session whose token carries no platform role", async () => {
    const result = await runSession({ isPlatform: false })

    expect(result.user.platformRole).toBeNull()
  })
})

/**
 * The permissions snapshot, after sign-in.
 *
 * Permissions enter once, in authorize(). Everything downstream — the session,
 * the zustand store, every gate — mirrors `token.permissions`, so if this
 * callback does not move it, nothing does. These cover the three things that
 * must hold: the sign-in branch records enough to ask again, a later read
 * actually asks, and nothing the browser sends can decide the answer.
 */
describe("jwt() refreshing the permissions snapshot", () => {
  type JwtArgs = Parameters<
    NonNullable<NonNullable<typeof authOptions.callbacks>["jwt"]>
  >[0]

  const jwt = (args: Partial<JwtArgs>) =>
    authOptions.callbacks!.jwt!(args as JwtArgs)

  const NOW = 1_765_000_000_000
  const STALE = NOW - 6 * 60 * 1000

  /** A signed-in token, as the sign-in branch would have left it. */
  const signedIn = (over: Record<string, unknown> = {}) => ({
    id: "7",
    role: UserRole.TUTOR,
    accessToken: "access",
    refreshToken: "refresh",
    permissions: ["fees.read", "fees.manage"],
    apiBaseUrl: "https://unilag.qhub.ng/api/v1",
    permissionsCheckedAt: NOW,
    ...over,
  })

  beforeEach(() => {
    vi.spyOn(Date, "now").mockReturnValue(NOW)
  })

  it("records the base URL and the read time when signing in", async () => {
    const token = await jwt({
      token: {},
      user: {
        id: "7",
        role: UserRole.TUTOR,
        permissions: ["fees.read"],
        apiBaseUrl: "https://unilag.qhub.ng/api/v1",
      } as JwtArgs["user"],
    })

    // Without both of these a later invocation has nothing to ask with, and
    // the snapshot stays frozen for the life of the session.
    expect(token.apiBaseUrl).toBe("https://unilag.qhub.ng/api/v1")
    expect(token.permissionsCheckedAt).toBe(NOW)
    // authorize() has just read the list, so the first re-read is an interval
    // away rather than on the very next session read.
    expect(get).not.toHaveBeenCalled()
  })

  it("asks nothing while the snapshot is fresh", async () => {
    const token = await jwt({ token: signedIn() })

    expect(get).not.toHaveBeenCalled()
    expect(token.permissions).toEqual(["fees.read", "fees.manage"])
  })

  it("re-reads once the snapshot is stale and takes the new list", async () => {
    get.mockReset()
    get.mockResolvedValue({ permissions: ["fees.read", "results.manage"] })

    const token = await jwt({
      token: signedIn({ permissionsCheckedAt: STALE }),
    })

    expect(get).toHaveBeenCalledWith("/auth/me", {
      headers: { Authorization: "Bearer access" },
      baseURL: "https://unilag.qhub.ng/api/v1",
    })
    expect(token.permissions).toEqual(["fees.read", "results.manage"])
    expect(token.permissionsCheckedAt).toBe(NOW)
  })

  it("asks the platform endpoint for a platform session", async () => {
    get.mockReset()
    get.mockResolvedValue({ permissions: ["institutions.read"] })

    const token = await jwt({
      token: signedIn({ permissionsCheckedAt: STALE, isPlatform: true }),
    })

    expect(get.mock.calls.map(([url]) => url)).toEqual(["/platform/auth/me"])
    expect(token.permissions).toEqual(["institutions.read"])
  })

  it("keeps the old list when the re-read fails", async () => {
    get.mockReset()
    get.mockRejectedValue(refusal(500))

    const token = await jwt({
      token: signedIn({ permissionsCheckedAt: STALE }),
    })

    // One bad response must not empty a working console.
    expect(token.permissions).toEqual(["fees.read", "fees.manage"])
    expect(token.permissionsCheckedAt).toBe(NOW)
  })

  it("never lets the role move, even on a fresh read", async () => {
    get.mockReset()
    get.mockResolvedValue({
      permissions: ["fees.read"],
      // What /auth/me really answers: lowercase role objects. appStore's
      // normalizeRole does not uppercase, so a role taken from here reaches
      // setUser's unknown-role branch and CLEARS THE SESSION.
      roles: [{ name: "tutor" }],
    })

    const token = await jwt({
      token: signedIn({ permissionsCheckedAt: STALE }),
    })

    expect(token.role).toBe(UserRole.TUTOR)
    expect(token.roles).toBeUndefined()
  })

  // next-auth hands this callback `req.body.data` — whatever the page posted
  // to /api/auth/session. A session that could name its own grants would be a
  // page granting itself menus, so the pushed payload must reach only the two
  // bearer tokens the API checks for itself.
  //
  // The FRESH case is the one that discriminates. With a stale token the
  // re-read runs in the same invocation and overwrites an injected list by
  // luck, so asserting only that version passes even against a callback that
  // copies `session.permissions` straight onto the token. Inside the refresh
  // interval there is no re-read to cover for it, and an injected list would
  // simply stick — which is also precisely when a caller would push one.
  it.each([
    ["inside the refresh interval", NOW],
    ["with the snapshot already stale", STALE],
  ])(
    "ignores a permission list pushed from the browser %s",
    async (_case, checkedAt) => {
      get.mockReset()
      get.mockResolvedValue({ permissions: ["fees.read"] })

      const token = await jwt({
        token: signedIn({ permissionsCheckedAt: checkedAt }),
        trigger: "update",
        session: {
          accessToken: "rotated",
          permissions: ["platform.superuser", "fees.manage"],
        },
      })

      // The rotated bearer is the whole point of the update push and still lands.
      expect(token.accessToken).toBe("rotated")
      expect(token.permissions).not.toContain("platform.superuser")
      expect(token.permissions).toEqual(
        checkedAt === NOW ? ["fees.read", "fees.manage"] : ["fees.read"]
      )
    }
  )
})
