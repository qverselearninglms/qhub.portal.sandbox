import { beforeEach, describe, expect, it, vi } from "vitest"

const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))

// backendAuth registers its refresh handler on the client when it loads.
vi.mock("@/lib/clients/apiClient", () => ({
  default: { get, post, setRefreshHandler: vi.fn() },
}))

import {
  PERMISSIONS_REFRESH_INTERVAL_MS,
  permissionsRefreshIsDue,
  permissionsRefreshPatch,
  readPermissions,
} from "@/lib/auth/permissions-refresh"

/**
 * Re-reading the permission list a session was signed in with.
 *
 * The whole point of this module is that "the API did not answer" and "this
 * account holds nothing" are different facts. Its sibling `fetchMe` collapses
 * them into `[]` on purpose, because a sign-in should not fail over a
 * follow-up read; doing the same here would empty a working console on a
 * network blip. Most of what follows is about keeping those two apart.
 */

const NOW = 1_765_000_000_000

/** A token with everything the refresh needs, overridable per test. */
const tokenFor = (over: Record<string, unknown> = {}) => ({
  accessToken: "access-token-abc",
  apiBaseUrl: "https://unilag.qhub.ng/api/v1",
  permissions: ["fees.read", "fees.manage"],
  permissionsCheckedAt: NOW - PERMISSIONS_REFRESH_INTERVAL_MS,
  ...over,
})

/** The shape apiClient throws: the status, and the response body on data. */
const refusal = (status: number, body: unknown = {}) =>
  Object.assign(new Error("refused"), { status, data: body })

/** The request options /auth/me (or the platform twin) was asked with. */
const meCall = (path: string) => {
  const call = get.mock.calls.find(([url]) => url === path)
  if (!call) throw new Error(`${path} was not called`)

  return call[1] as { baseURL?: string; headers?: Record<string, string> }
}

beforeEach(() => {
  get.mockReset()
  post.mockReset()
})

describe("whether the snapshot is due a re-read", () => {
  it("is due when the token has never been stamped", () => {
    // Every session signed in before this shipped is in exactly this state.
    // Treating it as fresh would leave those frozen until they sign out.
    expect(permissionsRefreshIsDue(undefined, NOW)).toBe(true)
  })

  it("is due when the stamp is not a usable number", () => {
    for (const bad of [null, "", "1765000000000", NaN, Infinity, {}, []]) {
      expect(permissionsRefreshIsDue(bad, NOW)).toBe(true)
    }
  })

  it("is due when the stamp is in the future", () => {
    // A clock that moved backwards. Without this arm the session would never
    // refresh again until real time caught up with the bad stamp.
    expect(permissionsRefreshIsDue(NOW + 60_000, NOW)).toBe(true)
  })

  it("is not due immediately after a read", () => {
    expect(permissionsRefreshIsDue(NOW, NOW)).toBe(false)
  })

  it("turns due exactly at the interval, not a tick before", () => {
    const due = NOW - PERMISSIONS_REFRESH_INTERVAL_MS
    expect(permissionsRefreshIsDue(due + 1, NOW)).toBe(false)
    expect(permissionsRefreshIsDue(due, NOW)).toBe(true)
  })
})

describe("reading the list back", () => {
  it("asks the tenant endpoint with the token's own bearer and base URL", async () => {
    get.mockResolvedValueOnce({ permissions: ["fees.read"] })

    await readPermissions(tokenFor())

    expect(meCall("/auth/me")).toEqual({
      headers: { Authorization: "Bearer access-token-abc" },
      baseURL: "https://unilag.qhub.ng/api/v1",
    })
  })

  it("asks the platform endpoint for a platform account", async () => {
    get.mockResolvedValueOnce({ permissions: ["institutions.read"] })

    const held = await readPermissions(tokenFor({ isPlatform: true }))

    expect(held).toEqual(["institutions.read"])
    expect(get.mock.calls.map(([url]) => url)).toEqual(["/platform/auth/me"])
  })

  it("keeps only the strings the API answered with", async () => {
    get.mockResolvedValueOnce({
      permissions: ["fees.read", 7, null, "results.manage", undefined],
    })

    expect(await readPermissions(tokenFor())).toEqual([
      "fees.read",
      "results.manage",
    ])
  })

  it("answers an empty list when that is genuinely what the API said", async () => {
    get.mockResolvedValueOnce({ permissions: [] })

    // Not null: the account really does hold nothing, and the console should
    // narrow to match.
    expect(await readPermissions(tokenFor())).toEqual([])
  })

  it("answers null — not an empty list — when the field is missing", async () => {
    get.mockResolvedValueOnce({ id: "42", email: "ada@unilag.edu.ng" })

    // A response-shape change must not read as "holds nothing", or every
    // console in the estate empties its own menus at once.
    expect(await readPermissions(tokenFor())).toBeNull()
  })

  it("answers null when the field is present but not an array", async () => {
    get.mockResolvedValueOnce({ permissions: "fees.read,fees.manage" })

    expect(await readPermissions(tokenFor())).toBeNull()
  })

  it("answers null for a refusal, whatever the status", async () => {
    for (const status of [401, 403, 429, 500]) {
      get.mockRejectedValueOnce(refusal(status))
      expect(await readPermissions(tokenFor())).toBeNull()
    }
  })

  it("does not call the API at all without a bearer or a base URL", async () => {
    expect(
      await readPermissions(tokenFor({ accessToken: undefined }))
    ).toBeNull()
    expect(await readPermissions(tokenFor({ accessToken: "" }))).toBeNull()
    expect(
      await readPermissions(tokenFor({ apiBaseUrl: undefined }))
    ).toBeNull()

    // A relative base would be unresolvable server-side, but the guard above
    // is on absence; what matters here is that nothing was attempted.
    expect(get).not.toHaveBeenCalled()
  })
})

describe("the patch handed back to the jwt callback", () => {
  it("is null, and costs no request, while the snapshot is still fresh", async () => {
    const patch = await permissionsRefreshPatch(
      tokenFor({ permissionsCheckedAt: NOW }),
      NOW
    )

    expect(patch).toBeNull()
    expect(get).not.toHaveBeenCalled()
  })

  it("carries the new list and the new stamp on a good read", async () => {
    get.mockResolvedValueOnce({ permissions: ["fees.read", "results.manage"] })

    expect(await permissionsRefreshPatch(tokenFor(), NOW)).toEqual({
      permissions: ["fees.read", "results.manage"],
      permissionsCheckedAt: NOW,
    })
  })

  it("carries an emptied list when the API says the account holds nothing", async () => {
    get.mockResolvedValueOnce({ permissions: [] })

    expect(await permissionsRefreshPatch(tokenFor(), NOW)).toEqual({
      permissions: [],
      permissionsCheckedAt: NOW,
    })
  })

  it("stamps but sends no list when the read failed, so the old one survives", async () => {
    get.mockRejectedValueOnce(refusal(500))

    const patch = await permissionsRefreshPatch(tokenFor(), NOW)

    // The discriminating assertion of this suite. A patch carrying
    // `permissions: []` here would strip a working console on one bad
    // response, so the key must be absent rather than empty — `toEqual` alone
    // would pass against `{permissions: undefined, ...}`, hence the explicit
    // key check.
    expect(patch).toEqual({ permissionsCheckedAt: NOW })
    expect(patch && "permissions" in patch).toBe(false)
  })

  it("advances the stamp on a failed read, so an outage is not retried every read", async () => {
    get.mockRejectedValueOnce(refusal(503))

    const patch = await permissionsRefreshPatch(tokenFor(), NOW)

    // Without this the next session read — and a focused tab makes many —
    // would attack the one endpoint already known to be unreachable.
    expect(patch?.permissionsCheckedAt).toBe(NOW)
    expect(permissionsRefreshIsDue(patch?.permissionsCheckedAt, NOW)).toBe(
      false
    )
  })

  it("is null, and costs no request, when the token cannot ask", async () => {
    // Due, but unusable. Returning a stamp here would be harmless; returning
    // null keeps the token untouched, which is cheaper and easier to reason
    // about when the cookie is re-encoded on every session read.
    expect(
      await permissionsRefreshPatch(
        tokenFor({ accessToken: undefined, permissionsCheckedAt: undefined }),
        NOW
      )
    ).toBeNull()
    expect(
      await permissionsRefreshPatch(
        tokenFor({ apiBaseUrl: undefined, permissionsCheckedAt: undefined }),
        NOW
      )
    ).toBeNull()
    expect(get).not.toHaveBeenCalled()
  })
})
