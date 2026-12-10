// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * A SESSION THAT CANNOT BE RENEWED, WHERE THE SERVER NEVER SAID SO.
 *
 * `refused-refresh-reason.test.ts` covers the path where /auth/refresh answers
 * with a refusal — and its own `beforeEach` says why this file exists: "Both
 * paths read the stored refresh token first and return early without it." That
 * early return, and the one for a response that carries no access token, each
 * ended a session just as finally and recorded nothing.
 *
 * What that cost in production: the shell stayed signed-in holding a bearer it
 * could not renew, so every polling read answered 401 — the bell polls from
 * every screen — with no banner and no sign-in card, for as long as the tab
 * stayed open.
 */

const { post, client, handler, hasAuthToken, clearAccessToken } = vi.hoisted(
  () => {
    const handler = { current: null as null | (() => Promise<string | null>) }
    const post = vi.fn()
    const hasAuthToken = vi.fn(() => true)
    const clearAccessToken = vi.fn()

    return {
      post,
      handler,
      hasAuthToken,
      clearAccessToken,
      client: {
        post,
        get: vi.fn(),
        setAccessToken: vi.fn(),
        clearAccessToken,
        hasAuthToken,
        setRefreshHandler: vi.fn((next: () => Promise<string | null>) => {
          handler.current = next
        }),
      },
    }
  }
)

vi.mock("@/lib/clients/apiClient", () => ({ default: client }))

import {
  setTabSessionApp,
  storeAccessToken,
  storeRefreshToken,
} from "@/lib/auth/backendAuth"
import { readSessionEnd } from "@/lib/session/store"

/** Run the real registered handler, the way the client reaches it. */
const refresh = async (): Promise<string | null> => {
  if (!handler.current) throw new Error("no refresh handler was registered")
  return handler.current()
}

beforeEach(() => {
  post.mockReset()
  clearAccessToken.mockReset()
  hasAuthToken.mockReturnValue(true)
  localStorage.clear()
  setTabSessionApp("portal")
})

describe("there is no refresh token to send", () => {
  it("records the ending, so something can end the session", async () => {
    storeAccessToken("a-bearer-that-cannot-be-renewed")
    storeRefreshToken(null)

    await refresh()

    const record = readSessionEnd("portal")
    expect(record).not.toBeNull()
    // "refresh" is the existing reason for a session that could not be
    // renewed — the banner already words it.
    expect(record?.reason).toBe("refresh")
  })

  it("never asks the server, so this is not a refusal it sent", async () => {
    storeAccessToken("a-bearer")
    storeRefreshToken(null)

    await refresh()

    expect(post).not.toHaveBeenCalled()
  })

  it("drops the bearer it cannot renew", async () => {
    storeAccessToken("a-bearer")
    storeRefreshToken(null)
    // Asserted on the client, which is where the bearer lives — storage is not
    // the observable here, because storeAccessToken delegates to apiClient.
    // Asserting the REFRESH token had gone would have been vacuous: this case
    // sets it to null itself, so it passed whether the code cleared it or not.
    expect(clearAccessToken).not.toHaveBeenCalled()

    await refresh()

    // Left in place it was sent again on the next poll, and the next, each one
    // answering 401.
    expect(clearAccessToken).toHaveBeenCalled()
  })

  it("says nothing when nobody was signed in", async () => {
    // THE CONTROL, and the reason this is guarded at all: a 401 on behalf of
    // someone with no bearer is a request failing, not a session ending. A
    // mistyped password at sign-in must not raise an expiry banner.
    hasAuthToken.mockReturnValue(false)
    storeRefreshToken(null)

    await refresh()

    expect(readSessionEnd("portal")).toBeNull()
  })
})

describe("the refresh answers without a token in it", () => {
  it("records the ending even though nothing threw", async () => {
    storeAccessToken("a-bearer")
    storeRefreshToken("a-refresh-token")
    post.mockResolvedValueOnce({})

    await refresh()

    expect(readSessionEnd("portal")).not.toBeNull()
    expect(readSessionEnd("portal")?.reason).toBe("refresh")
  })
})

describe("the record is per tab-session-app", () => {
  it("writes nothing when this tab claims no app", async () => {
    // Control: without an app there is no key to write under, and guessing one
    // would raise a banner in the wrong shell.
    setTabSessionApp(null)
    storeAccessToken("a-bearer")
    storeRefreshToken(null)

    await refresh()

    expect(readSessionEnd("portal")).toBeNull()
  })
})
