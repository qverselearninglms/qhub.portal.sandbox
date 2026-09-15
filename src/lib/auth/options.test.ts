import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { post, get } = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn() }))

// backendAuth registers its refresh handler on the client when it loads.
vi.mock("@/lib/clients/apiClient", () => ({
  default: { post, get, setRefreshHandler: vi.fn() },
}))

import { authOptions } from "@/lib/auth/options"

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
