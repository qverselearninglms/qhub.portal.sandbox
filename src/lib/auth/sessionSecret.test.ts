import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

// backendAuth registers its refresh handler on the client when it loads.
vi.mock("@/lib/clients/apiClient", () => ({
  default: { post: vi.fn(), get: vi.fn(), setRefreshHandler: vi.fn() },
}))

/**
 * The key sessions are signed with. The module reads it once, when it loads,
 * so each case loads a fresh copy under its own environment.
 */
describe("the session secret", () => {
  const DEV_SECRET = "qhub-portal-dev-secret-change-me"
  const REAL_SECRET = "a-configured-secret-for-this-test-only"

  const loadOptions = async () => {
    vi.resetModules()
    const options = await import("@/lib/auth/options")
    return options.authOptions
  }

  beforeEach(() => {
    vi.stubEnv("NEXT_PHASE", "")
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  describe("in production", () => {
    beforeEach(() => {
      vi.stubEnv("NODE_ENV", "production")
    })

    it("signs with NEXTAUTH_SECRET when it is set", async () => {
      vi.stubEnv("NEXTAUTH_SECRET", REAL_SECRET)

      expect((await loadOptions()).secret).toBe(REAL_SECRET)
    })

    it.each([
      ["unset", undefined],
      ["empty", ""],
      ["blank", "   "],
      ["the development value", DEV_SECRET],
    ])("refuses to load when NEXTAUTH_SECRET is %s", async (_case, value) => {
      vi.stubEnv("NEXTAUTH_SECRET", value)

      await expect(loadOptions()).rejects.toThrow(/^NEXTAUTH_SECRET is missing/)
    })

    it("lets `next build` through with no secret, and never the development one", async () => {
      vi.stubEnv("NEXTAUTH_SECRET", undefined)
      vi.stubEnv("NEXT_PHASE", "phase-production-build")

      const options = await loadOptions()

      expect(options.secret).toBeUndefined()
      expect(JSON.stringify(options)).not.toContain(DEV_SECRET)
    })

    it("still refuses in the running server's phase", async () => {
      vi.stubEnv("NEXTAUTH_SECRET", undefined)
      vi.stubEnv("NEXT_PHASE", "phase-production-server")

      await expect(loadOptions()).rejects.toThrow(/^NEXTAUTH_SECRET is missing/)
    })
  })

  describe("outside production", () => {
    it.each(["development", "test"])(
      "falls back to the development value in %s",
      async (nodeEnv) => {
        vi.stubEnv("NODE_ENV", nodeEnv)
        vi.stubEnv("NEXTAUTH_SECRET", undefined)

        expect((await loadOptions()).secret).toBe(DEV_SECRET)
      }
    )

    it("still prefers NEXTAUTH_SECRET when it is set", async () => {
      vi.stubEnv("NODE_ENV", "development")
      vi.stubEnv("NEXTAUTH_SECRET", REAL_SECRET)

      expect((await loadOptions()).secret).toBe(REAL_SECRET)
    })
  })
})
