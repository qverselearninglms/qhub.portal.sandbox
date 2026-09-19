import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { post, get } = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn() }))

// backendAuth registers its refresh handler on the client when it loads.
vi.mock("@/lib/clients/apiClient", () => ({
  default: { post, get, setRefreshHandler: vi.fn() },
}))

import { authOptions } from "@/lib/auth/options"
import {
  beginPlatformSigninEnrolment,
  createPlatformSigninGate,
  loginWithPlatformBackend,
  PlatformLoginError,
  platformSigninNext,
} from "@/lib/auth/platformAuth"
import { startPlatformEnrolment } from "@/lib/auth/platformSetPassword"

/**
 * A console sign-in answered 202 `mfaEnrolmentRequired` walks into
 * enrolment (D15a).
 *
 * The server-side sign-in cannot hand its enrolment token to the browser —
 * next-auth passes back nothing but an error string — so it reports the
 * reason, and the card fetches a token of its own and begins enrolment on
 * it. Everything the card does with a sign-in's answer is decided by
 * platformSigninNext; the card only applies it.
 */

const CREDENTIALS = { identifier: "a.staff@qhub.io", password: "Password@123" }

const ENROLMENT_ANSWER = {
  mfaEnrolmentRequired: true,
  enrolmentToken: "enrol-token-from-the-api",
}

const BEGUN = {
  secret: "JBSWY3DPEHPK3PXP",
  manualEntry: "JBSW Y3DP EHPK 3PXP",
  uri: "otpauth://totp/QHub:a.staff%40qhub.io?secret=JBSWY3DPEHPK3PXP&issuer=QHub",
}

/** The shape apiClient throws: the status, and the response body on data. */
const refusal = (
  status: number,
  body: { message?: string; error?: Record<string, unknown> } = {}
) => Object.assign(new Error(body.message ?? "refused"), { status, data: body })

const THROTTLED = refusal(429, {
  message: "Too many tries — wait 10 minutes. Your account is not locked.",
  error: { code: "TOO_MANY_ATTEMPTS", retryAfter: 600 },
})

const NOT_SET_UP = refusal(403, {
  message:
    "Set your password using the link in your invitation before signing in.",
})

const platformAuthorize = (() => {
  const provider = authOptions.providers.find(
    (p) =>
      ((p as { options?: { id?: string } }).options?.id ?? p.id) ===
      "platform-credentials"
  ) as
    | {
        options: {
          authorize: (
            credentials: Record<string, string>,
            req: { headers?: Record<string, unknown> }
          ) => Promise<unknown>
        }
      }
    | undefined

  if (!provider) throw new Error("no platform-credentials provider")

  return provider.options.authorize
})()

const starter = () =>
  vi.fn(async () => ({ enrolment: BEGUN, error: null as string | null }))

/** Every call made to one path, in order. */
const callsTo = (path: string) =>
  post.mock.calls.filter(([url]) => url === path)

beforeEach(() => {
  post.mockReset()
  get.mockReset()
  vi.spyOn(console, "error").mockImplementation(() => undefined)
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe("the server-side sign-in", () => {
  it("reports MFA_ENROLMENT_REQUIRED for a 202 enrolment answer, never a session", async () => {
    post.mockResolvedValue(ENROLMENT_ANSWER)

    const failure = await loginWithPlatformBackend(CREDENTIALS).catch(
      (e: unknown) => e
    )

    expect(failure).toBeInstanceOf(PlatformLoginError)
    expect((failure as PlatformLoginError).reason).toBe(
      "MFA_ENROLMENT_REQUIRED"
    )
    // The token stays on the server: it has no business in an error string.
    expect(JSON.stringify(failure)).not.toContain(
      ENROLMENT_ANSWER.enrolmentToken
    )
    expect((failure as Error).message).not.toContain(
      ENROLMENT_ANSWER.enrolmentToken
    )
  })

  it("reaches the browser through authorize() as exactly MFA_ENROLMENT_REQUIRED", async () => {
    post.mockResolvedValue(ENROLMENT_ANSWER)

    await expect(
      platformAuthorize(
        { ...CREDENTIALS, mfaCode: "" },
        { headers: { host: "console.qhub.localhost" } }
      )
    ).rejects.toThrow(/^MFA_ENROLMENT_REQUIRED$/)
  })

  it("still tells the other answers apart", async () => {
    post.mockResolvedValueOnce({ mfaRequired: true })
    await expect(loginWithPlatformBackend(CREDENTIALS)).rejects.toMatchObject({
      reason: "MFA_REQUIRED",
    })

    post.mockRejectedValueOnce(NOT_SET_UP)
    await expect(loginWithPlatformBackend(CREDENTIALS)).rejects.toMatchObject({
      reason: "PASSWORD_NOT_SET",
    })

    post.mockRejectedValueOnce(
      refusal(403, { message: "Account is inactive." })
    )
    await expect(loginWithPlatformBackend(CREDENTIALS)).rejects.toMatchObject({
      reason: "ACCOUNT_INACTIVE",
    })

    post.mockRejectedValueOnce(THROTTLED)
    await expect(loginWithPlatformBackend(CREDENTIALS)).rejects.toMatchObject({
      reason: "TOO_MANY_ATTEMPTS",
    })

    post.mockRejectedValueOnce(
      refusal(401, { message: "Invalid credentials." })
    )
    await expect(loginWithPlatformBackend(CREDENTIALS)).rejects.toMatchObject({
      reason: "INVALID_CREDENTIALS",
    })
  })
})

describe("platformSigninNext", () => {
  it.each([
    [{ ok: true, error: null }, "console"],
    [{ ok: false, error: "MFA_REQUIRED" }, "mfa"],
    [{ ok: false, error: "PASSWORD_NOT_SET" }, "unset"],
    [{ ok: false, error: "INVALID_CREDENTIALS" }, "plain"],
    [{ ok: false, error: "TOO_MANY_ATTEMPTS" }, "plain"],
    [{ ok: false, error: "ACCOUNT_INACTIVE" }, "plain"],
    [{ ok: false, error: "CredentialsSignin" }, "plain"],
    [undefined, "plain"],
  ] as const)(
    "reads %o as %s, with no call of its own",
    async (result, next) => {
      const start = starter()

      await expect(
        platformSigninNext(result, CREDENTIALS, start)
      ).resolves.toEqual({ next })
      expect(post).not.toHaveBeenCalled()
      expect(start).not.toHaveBeenCalled()
    }
  )

  it("walks MFA_ENROLMENT_REQUIRED into enrolment on a token of the browser's own", async () => {
    post.mockResolvedValueOnce(ENROLMENT_ANSWER)
    const start = starter()

    const step = await platformSigninNext(
      { ok: false, error: "MFA_ENROLMENT_REQUIRED" },
      { ...CREDENTIALS, identifier: `  ${CREDENTIALS.identifier} ` },
      start
    )

    expect(step).toEqual({
      next: "enrol",
      enrolmentToken: ENROLMENT_ANSWER.enrolmentToken,
      enrolment: BEGUN,
      error: null,
    })
    expect(start).toHaveBeenCalledExactlyOnceWith(
      ENROLMENT_ANSWER.enrolmentToken
    )

    // The same login the server made, straight from the browser: the
    // credentials only, no code, no bearer, no refresh, the browser's API.
    expect(post).toHaveBeenCalledExactlyOnceWith(
      "/platform/auth/login",
      {
        emailOrUsername: CREDENTIALS.identifier,
        password: CREDENTIALS.password,
      },
      { skipAuthRefresh: true }
    )
  })

  it("begins enrolment on /platform/mfa/enrol/begin with that token", async () => {
    post
      .mockResolvedValueOnce(ENROLMENT_ANSWER)
      .mockResolvedValueOnce({ data: BEGUN })

    const step = await platformSigninNext(
      { ok: false, error: "MFA_ENROLMENT_REQUIRED" },
      CREDENTIALS,
      startPlatformEnrolment
    )

    expect(step).toEqual({
      next: "enrol",
      enrolmentToken: ENROLMENT_ANSWER.enrolmentToken,
      enrolment: BEGUN,
      error: null,
    })
    expect(callsTo("/platform/mfa/enrol/begin")).toEqual([
      [
        "/platform/mfa/enrol/begin",
        { enrolmentToken: ENROLMENT_ANSWER.enrolmentToken },
        { skipAuthRefresh: true },
      ],
    ])
  })

  it("keeps a refused begin on the enrolment step, ended, with the API's words", async () => {
    post.mockResolvedValueOnce(ENROLMENT_ANSWER).mockRejectedValueOnce(
      refusal(401, {
        message:
          "That enrolment is no longer valid. Sign in again to start it.",
      })
    )

    const step = await platformSigninNext(
      { ok: false, error: "MFA_ENROLMENT_REQUIRED" },
      CREDENTIALS,
      startPlatformEnrolment
    )

    expect(step).toEqual({
      next: "enrol",
      enrolmentToken: ENROLMENT_ANSWER.enrolmentToken,
      enrolment: null,
      error: "That enrolment is no longer valid. Sign in again to start it.",
    })
  })
})

describe("the sign-in card's gate", () => {
  /** A sign-in that runs until the test lets it finish. */
  const held = () => {
    let finish: () => void = () => undefined
    let fail: (e: Error) => void = () => undefined
    const settled = new Promise<void>((resolve, reject) => {
      finish = resolve
      fail = reject
    })
    return { run: vi.fn(() => settled), finish: () => finish(), fail }
  }

  it("drops a second sign-in while the first still runs", async () => {
    const gate = createPlatformSigninGate()
    const first = held()
    const second = vi.fn(async () => undefined)

    const running = gate(first.run)
    // Enter on a field while the button is disabled: the same call again.
    await gate(second)

    expect(first.run).toHaveBeenCalledOnce()
    expect(second).not.toHaveBeenCalled()

    first.finish()
    await running
    expect(second).not.toHaveBeenCalled()
  })

  it("lets the next sign-in through once the first has finished", async () => {
    const gate = createPlatformSigninGate()
    const first = held()
    const next = vi.fn(async () => undefined)

    const running = gate(first.run)
    first.finish()
    await running
    await gate(next)

    expect(next).toHaveBeenCalledOnce()
  })

  it("reopens after a sign-in that failed outright, and still reports the failure", async () => {
    const gate = createPlatformSigninGate()
    const first = held()
    const next = vi.fn(async () => undefined)

    const running = gate(first.run)
    first.fail(new Error("network down"))
    await expect(running).rejects.toThrow("network down")
    await gate(next)

    expect(next).toHaveBeenCalledOnce()
  })

  it("keeps each card's gate its own", async () => {
    const first = held()
    const elsewhere = vi.fn(async () => undefined)

    void createPlatformSigninGate()(first.run)
    await createPlatformSigninGate()(elsewhere)

    expect(elsewhere).toHaveBeenCalledOnce()
    first.finish()
  })
})

describe("beginPlatformSigninEnrolment, when the second answer differs", () => {
  it("asks for the code when an authenticator was enrolled in between", async () => {
    post.mockResolvedValueOnce({ mfaRequired: true })
    const start = starter()

    await expect(
      beginPlatformSigninEnrolment(CREDENTIALS, start)
    ).resolves.toEqual({ next: "mfa" })
    expect(start).not.toHaveBeenCalled()
  })

  it("ends a session it was handed rather than holding it, and signs in again", async () => {
    post
      .mockResolvedValueOnce({
        accessToken: "access-nobody-holds",
        refreshToken: "refresh-nobody-holds",
        user: { id: 7, email: CREDENTIALS.identifier, username: "astaff" },
      })
      .mockResolvedValueOnce({ message: "Logged out." })
    const start = starter()

    const step = await beginPlatformSigninEnrolment(CREDENTIALS, start)

    expect(step).toEqual({ next: "again" })
    expect(JSON.stringify(step)).not.toContain("nobody-holds")
    expect(start).not.toHaveBeenCalled()
    expect(callsTo("/platform/auth/logout")).toEqual([
      [
        "/platform/auth/logout",
        {},
        {
          headers: { Authorization: "Bearer access-nobody-holds" },
          skipAuthRefresh: true,
        },
      ],
    ])
  })

  it("still says 'again' when ending that session fails", async () => {
    post
      .mockResolvedValueOnce({ accessToken: "a", refreshToken: "r" })
      .mockRejectedValueOnce(refusal(500))

    await expect(
      beginPlatformSigninEnrolment(CREDENTIALS, starter())
    ).resolves.toEqual({ next: "again" })
  })

  it.each([
    ["no token", { mfaEnrolmentRequired: true }],
    ["an empty token", { mfaEnrolmentRequired: true, enrolmentToken: "" }],
    [
      "a token that is not a string",
      { mfaEnrolmentRequired: true, enrolmentToken: 7 },
    ],
    [
      "a token without the flag",
      { enrolmentToken: "enrol-token-from-the-api" },
    ],
  ])("never walks an enrolment answer with %s", async (_label, answer) => {
    post.mockResolvedValueOnce(answer)
    const start = starter()

    await expect(
      beginPlatformSigninEnrolment(CREDENTIALS, start)
    ).resolves.toEqual({ next: "plain" })
    expect(start).not.toHaveBeenCalled()
  })

  it.each([
    ["an invitation never set up", NOT_SET_UP, "unset"],
    ["the throttle", THROTTLED, "plain"],
    [
      "a switched-off account",
      refusal(403, { message: "Account is inactive." }),
      "plain",
    ],
    [
      "a changed password",
      refusal(401, { message: "Invalid credentials." }),
      "plain",
    ],
  ] as const)("takes %s as the card's refusal", async (_label, error, next) => {
    post.mockRejectedValueOnce(error)
    const start = starter()

    await expect(
      beginPlatformSigninEnrolment(CREDENTIALS, start)
    ).resolves.toEqual({ next })
    expect(start).not.toHaveBeenCalled()
  })
})
