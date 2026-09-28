// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The server's refusal, from the wire to the sentence on the sign-in card.
 *
 * Design of record: bundle 47 README §"Bundle 73" — the API must "return 401
 * `SESSION_EXPIRED` with reason `cap|idle|refresh` so the client banner can
 * name it." `sessionEndReasonFromRefusal` is unit-tested in ./store.test.ts;
 * this file is the wiring, which a unit test cannot reach: the two refresh
 * paths each catch their own 401, and a reason read correctly and then dropped
 * on the way into the record is a green unit test and a blank banner.
 *
 * So both real paths run here — the console's own `refreshWithPlatformBackend`
 * and the institution/student handler `backendAuth` registers on the client —
 * against a mocked 401 in the shape `apiClient` really throws, and what is
 * asserted at the end is the sentence, not the intermediate reason. The cap's
 * sentence is the whole point of the contract: it is the only ending the ruling
 * words differently, and the only one with no warning before it.
 */

const { post, get, client, handler } = vi.hoisted(() => {
  const handler = {
    current: null as null | (() => Promise<string | null>),
  }
  const post = vi.fn()
  const get = vi.fn()

  // Every method these two modules reach for, and nothing else: the mock has to
  // answer `clearAccessToken` as well as `post`, because the refusal path clears
  // the bearers right after writing the record and a missing method there would
  // throw past the very write under test.
  return {
    post,
    get,
    handler,
    client: {
      post,
      get,
      setAccessToken: vi.fn(),
      clearAccessToken: vi.fn(),
      hasAuthToken: vi.fn(() => true),
      setRefreshHandler: vi.fn((next: () => Promise<string | null>) => {
        handler.current = next
      }),
    },
  }
})

vi.mock("@/lib/clients/apiClient", () => ({ default: client }))

import { setTabSessionApp, storeRefreshToken } from "@/lib/auth/backendAuth"
import { refreshWithPlatformBackend } from "@/lib/auth/platformAuth"
import {
  sessionExpiredTitle,
  sessionPolicy,
  type SessionApp,
} from "@/lib/session/policy"
import { readSessionEnd } from "@/lib/session/store"

/** The shape apiClient throws: the status, and the response body on `.data`. */
const refusal = (body: { message?: string; error?: Record<string, unknown> }) =>
  Object.assign(new Error(body.message ?? "Unauthorized"), {
    status: 401,
    data: body,
  })

/** What the API sends now: one code, and the reason beside it. */
const B73 = (reason: string, message: string) =>
  refusal({ message, error: { code: "SESSION_EXPIRED", reason } })

/** What an API that has not shipped the reason yet still sends. */
const BEFORE_B73 = (code: string, message: string) =>
  refusal({ message, error: { code } })

const CAP_WORDS = "Session has reached its maximum length."
const GONE_WORDS = "Refresh token is invalid or has been revoked."

/**
 * The console path: its own module-level single-flight, so each case gets a
 * fresh refusal rather than joining the previous one's promise.
 */
const consoleRefresh = async (error: unknown): Promise<void> => {
  post.mockRejectedValueOnce(error)
  await refreshWithPlatformBackend()
}

/**
 * The institution/student path, reached the way the client reaches it — through
 * the handler `backendAuth` registers at module load. `refreshWithBackend` is
 * not exported, and calling an exported copy of it would be testing a function
 * nothing calls.
 */
const tenantRefresh = async (
  app: SessionApp,
  error: unknown
): Promise<void> => {
  setTabSessionApp(app)
  post.mockRejectedValueOnce(error)

  if (!handler.current) throw new Error("no refresh handler was registered")

  await handler.current()
}

/** The sentence the sign-in banner shows for what the refusal left behind. */
const bannerTitle = (app: SessionApp): string =>
  sessionExpiredTitle(sessionPolicy(app), readSessionEnd(app)?.reason ?? null)

beforeEach(() => {
  post.mockReset()
  get.mockReset()
  localStorage.clear()
  // Both paths read the stored refresh token first and return early without it.
  storeRefreshToken("a-refresh-token")
  vi.spyOn(console, "error").mockImplementation(() => undefined)
  vi.spyOn(console, "warn").mockImplementation(() => undefined)
  vi.spyOn(console, "log").mockImplementation(() => undefined)
})

afterEach(() => {
  setTabSessionApp(null)
  localStorage.clear()
  vi.restoreAllMocks()
})

describe("a console refresh the server refuses", () => {
  it("names the eight-hour cap from the reason it carried", async () => {
    await consoleRefresh(B73("cap", CAP_WORDS))

    expect(readSessionEnd("console")?.reason).toBe("cap")
    expect(bannerTitle("console")).toBe("Your session reached its 8-hour limit")
  })

  it("names an ordinary ending for the ordinary reason", async () => {
    await consoleRefresh(B73("refresh", GONE_WORDS))

    expect(readSessionEnd("console")?.reason).toBe("refresh")
    expect(bannerTitle("console")).toBe(
      "Your session ended — please sign in again"
    )
  })

  /**
   * The mismatched pair in the direction that happens: this app deployed, the
   * API not yet. The cap sentence has to survive it, or shipping the two repos
   * in the safe order would visibly regress the banner in between.
   */
  it("still names the cap when the API sent only the old code", async () => {
    await consoleRefresh(BEFORE_B73("SESSION_CAP_REACHED", CAP_WORDS))

    expect(bannerTitle("console")).toBe("Your session reached its 8-hour limit")
  })

  /**
   * And the other direction: the API deployed first, this app not yet. Nothing
   * in THIS file can fix that pair — a portal that does not read `reason` sees
   * `SESSION_EXPIRED`, which is not the cap's old code — so what is pinned here
   * is that the ending is still named, and named honestly, rather than leaving
   * the card blank. The summary states the shipping order for the rest.
   */
  it("still ends the session when only the code is one it has never seen", async () => {
    await consoleRefresh(BEFORE_B73("SOMETHING_ADDED_LATER", GONE_WORDS))

    expect(readSessionEnd("console")?.reason).toBe("refresh")
    expect(bannerTitle("console")).toBe(
      "Your session ended — please sign in again"
    )
  })
})

describe("an institution refresh the server refuses", () => {
  it("names the twelve-hour cap from the reason it carried", async () => {
    await tenantRefresh("portal", B73("cap", CAP_WORDS))

    expect(readSessionEnd("portal")?.reason).toBe("cap")
    // The portal's own number, not the console's — one reason, two sentences.
    expect(bannerTitle("portal")).toBe("Your session reached its 12-hour limit")
    // And nothing written under another app's key: the tab says which it is.
    expect(readSessionEnd("console")).toBeNull()
    expect(readSessionEnd("student")).toBeNull()
  })

  it("names an ordinary ending for the ordinary reason", async () => {
    await tenantRefresh("portal", B73("refresh", GONE_WORDS))

    expect(bannerTitle("portal")).toBe(
      "Your session ended — please sign in again"
    )
  })
})

/**
 * The student app has no idle timeout and no cap of its own, so a refused
 * rotation is the whole of its expiry story — and the 30-day refresh window is
 * exactly the ending the server names `refresh`.
 */
describe("a student refresh the server refuses", () => {
  it("names the ruled sentence for the thirty-day window running out", async () => {
    await tenantRefresh("student", B73("refresh", GONE_WORDS))

    expect(readSessionEnd("student")?.reason).toBe("refresh")
    expect(bannerTitle("student")).toBe(
      "Your session ended — please sign in again"
    )
  })

  /**
   * A phone loses its network constantly, and that failure never reaches a
   * server: no envelope, no reason. It must not read as an expiry the app can
   * name a limit for — the student app has no cap at all, so "cap" here would
   * be a sentence about a rule this app does not have.
   */
  it("names an ordinary ending when the refusal never reached a server", async () => {
    await tenantRefresh("student", new Error("Network Error"))

    expect(readSessionEnd("student")?.reason).toBe("refresh")
    expect(bannerTitle("student")).toBe(
      "Your session ended — please sign in again"
    )
  })
})
