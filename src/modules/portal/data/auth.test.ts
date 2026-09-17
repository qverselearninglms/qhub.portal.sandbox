import { readFileSync } from "node:fs"
import path from "node:path"

import { beforeEach, describe, expect, it, vi } from "vitest"

const { post } = vi.hoisted(() => ({ post: vi.fn() }))

// backendAuth registers its refresh handler on the client when it loads.
vi.mock("@/lib/clients/apiClient", () => ({
  default: { post, setRefreshHandler: vi.fn() },
}))

import { requestInvitationRenewal } from "@/lib/auth/backendAuth"
import { RECOVERY_LINES } from "@/lib/auth/recovery"
import { SCHOOL_NOT_FOUND, staffEmailPlaceholder } from "@/lib/tenant/chrome"
import {
  ASK_SENT,
  askForFreshInvitation,
  FORGOT_INVALID_EMAIL,
  forgotCardFace,
  FRESH_INVITATION,
  freshInvitationLabel,
  looksLikeEmail,
  NO_REFUSAL,
  plainRefusal,
  portalSignInOutcome,
  portalSignInRefusal,
  renewalRefusal,
  renewalSlot,
  renewalStillApplies,
  type SignInRefusal,
  SIGN_IN_INACTIVE,
  SIGN_IN_INVITATION_EXPIRED,
  SIGN_IN_MISMATCH,
  SIGN_IN_NOT_SET_UP,
  SIGN_IN_TOO_MANY,
  SIGNED_OUT,
  signedOutCards,
} from "@/modules/portal/data/auth"

const codePoints = (s: string) => [...s].map((c) => c.codePointAt(0))

describe("portalSignInRefusal", () => {
  it("names a deactivated account", () => {
    expect(
      portalSignInRefusal({
        status: 403,
        data: {
          message: "User account is inactive.",
          error: { code: "ACCOUNT_INACTIVE" },
        },
      })
    ).toBe(SIGN_IN_INACTIVE)
  })

  it("names an account whose password is not set yet (Q8)", () => {
    expect(
      portalSignInRefusal({
        status: 403,
        data: {
          message:
            "This account hasn't been set up yet — set your password using the link in your invitation. Nothing is wrong with the password you typed.",
          error: { code: "ACCOUNT_NOT_SET_UP" },
        },
      })
    ).toBe(SIGN_IN_NOT_SET_UP)
  })

  it("names an expired invitation, and a revoked one the same way", () => {
    // The API answers INVITATION_EXPIRED for a revoked invitation too
    // (bundle 60 REVOKED), so there is one line for both.
    expect(
      portalSignInRefusal({
        status: 403,
        data: {
          message:
            "Your invitation has expired before you set a password — the link in it no longer works.",
          error: { code: "INVITATION_EXPIRED" },
        },
      })
    ).toBe(SIGN_IN_INVITATION_EXPIRED)
  })

  it("maps the two invitation refusals by code, never by the wire message", () => {
    // Whatever the API says in `message` — a future rewording, a proxy's own
    // words, nothing at all — the card shows its copy of the drawn sentence.
    expect(
      portalSignInRefusal({
        status: 403,
        data: {
          message: "Some other wording entirely.",
          error: { code: "ACCOUNT_NOT_SET_UP" },
        },
      })
    ).toBe(SIGN_IN_NOT_SET_UP)
    expect(
      portalSignInRefusal({
        status: 403,
        data: { error: { code: "INVITATION_EXPIRED" } },
      })
    ).toBe(SIGN_IN_INVITATION_EXPIRED)
  })

  it("does not send either invitation refusal to the mismatch line", () => {
    // The refusal Q8 rules against: a person with no password to type being
    // told to check the password they typed.
    expect(
      portalSignInRefusal({
        status: 403,
        data: { error: { code: "ACCOUNT_NOT_SET_UP" } },
      })
    ).not.toBe(SIGN_IN_MISMATCH)
    expect(
      portalSignInRefusal({
        status: 403,
        data: { error: { code: "INVITATION_EXPIRED" } },
      })
    ).not.toBe(SIGN_IN_MISMATCH)
  })

  it("says the limiter refused, and that the account is not locked", () => {
    // The API's envelope (contract A), a bare 429 from a proxy, and the code
    // on its own all read as the limiter.
    expect(
      portalSignInRefusal({
        status: 429,
        data: {
          message:
            "Too many tries \u2014 wait 10 minutes. Your account is not locked.",
          error: { code: "TOO_MANY_ATTEMPTS", retryAfter: 600 },
        },
      })
    ).toBe(SIGN_IN_TOO_MANY)
    expect(portalSignInRefusal({ status: 429, data: {} })).toBe(
      SIGN_IN_TOO_MANY
    )
    expect(
      portalSignInRefusal({ data: { error: { code: "TOO_MANY_ATTEMPTS" } } })
    ).toBe(SIGN_IN_TOO_MANY)
  })

  it("says the address belongs to no school when the API finds none", () => {
    expect(
      portalSignInRefusal({
        status: 404,
        data: { message: "Unknown host [nowhere.qhub.localhost]." },
      })
    ).toBe(SCHOOL_NOT_FOUND)
  })

  it("keeps a wrong password and an unknown address generic", () => {
    expect(
      portalSignInRefusal({
        status: 401,
        data: { message: "Invalid credentials." },
      })
    ).toBe("Those details do not match. Check and try again.")
    expect(portalSignInRefusal(null)).toBe(SIGN_IN_MISMATCH)
    expect(portalSignInRefusal(new Error("Network Error"))).toBe(
      SIGN_IN_MISMATCH
    )
    expect(
      portalSignInRefusal({ status: 403, data: { error: { code: "OTHER" } } })
    ).toBe(SIGN_IN_MISMATCH)
  })

  // Code points extracted from README38:1346-1347 (bundle 62 ruling 9) by
  // script; IP38:175 and SA38:1475 extract to the same.
  it("is the ruled too-many line, code point for code point", () => {
    expect(codePoints(SIGN_IN_TOO_MANY)).toEqual([
      84, 111, 111, 32, 109, 97, 110, 121, 32, 116, 114, 105, 101, 115, 32,
      8212, 32, 119, 97, 105, 116, 32, 49, 48, 32, 109, 105, 110, 117, 116, 101,
      115, 46, 32, 89, 111, 117, 114, 32, 97, 99, 99, 111, 117, 110, 116, 32,
      105, 115, 32, 110, 111, 116, 32, 108, 111, 99, 107, 101, 100, 46,
    ])
  })

  // Code points extracted from IP39:2226 by script (the sentence the canvas's
  // lgDemoNotSetup chip pushes into lgErr).
  it("is the drawn not-set-up line, code point for code point", () => {
    expect(codePoints(SIGN_IN_NOT_SET_UP)).toEqual([
      84, 104, 105, 115, 32, 97, 99, 99, 111, 117, 110, 116, 32, 104, 97, 115,
      110, 39, 116, 32, 98, 101, 101, 110, 32, 115, 101, 116, 32, 117, 112, 32,
      121, 101, 116, 32, 8212, 32, 115, 101, 116, 32, 121, 111, 117, 114, 32,
      112, 97, 115, 115, 119, 111, 114, 100, 32, 117, 115, 105, 110, 103, 32,
      116, 104, 101, 32, 108, 105, 110, 107, 32, 105, 110, 32, 121, 111, 117,
      114, 32, 105, 110, 118, 105, 116, 97, 116, 105, 111, 110, 46, 32, 78, 111,
      116, 104, 105, 110, 103, 32, 105, 115, 32, 119, 114, 111, 110, 103, 32,
      119, 105, 116, 104, 32, 116, 104, 101, 32, 112, 97, 115, 115, 119, 111,
      114, 100, 32, 121, 111, 117, 32, 116, 121, 112, 101, 100, 46,
    ])
  })

  // Code points extracted from IP40:2231 by script (lgDemoExpired, bundle 64;
  // scratchpad/b64fe/extract.py). README40 Bundle 64 quotes its clause "the
  // link in it no longer works".
  it("is the drawn expired-invitation line, code point for code point", () => {
    expect(codePoints(SIGN_IN_INVITATION_EXPIRED)).toEqual([
      89, 111, 117, 114, 32, 105, 110, 118, 105, 116, 97, 116, 105, 111, 110,
      32, 104, 97, 115, 32, 101, 120, 112, 105, 114, 101, 100, 32, 98, 101, 102,
      111, 114, 101, 32, 121, 111, 117, 32, 115, 101, 116, 32, 97, 32, 112, 97,
      115, 115, 119, 111, 114, 100, 32, 8212, 32, 116, 104, 101, 32, 108, 105,
      110, 107, 32, 105, 110, 32, 105, 116, 32, 110, 111, 32, 108, 111, 110,
      103, 101, 114, 32, 119, 111, 114, 107, 115, 46,
    ])
  })

  it("no longer reads like the not-set-up line (bundle 64)", () => {
    expect(SIGN_IN_INVITATION_EXPIRED).not.toBe(SIGN_IN_NOT_SET_UP)
    expect(SIGN_IN_INVITATION_EXPIRED).toContain(
      "the link in it no longer works"
    )
  })

  // Code points extracted from IP37:2222 by script.
  it("is the drawn inactive line, code point for code point", () => {
    expect(codePoints(SIGN_IN_INACTIVE)).toEqual([
      84, 104, 105, 115, 32, 97, 99, 99, 111, 117, 110, 116, 32, 104, 97, 115,
      32, 98, 101, 101, 110, 32, 100, 101, 97, 99, 116, 105, 118, 97, 116, 101,
      100, 46, 32, 73, 102, 32, 116, 104, 97, 116, 39, 115, 32, 117, 110, 101,
      120, 112, 101, 99, 116, 101, 100, 44, 32, 99, 111, 110, 116, 97, 99, 116,
      32, 121, 111, 117, 114, 32, 105, 110, 115, 116, 105, 116, 117, 116, 105,
      111, 110, 32, 97, 100, 109, 105, 110, 46,
    ])
  })
})

describe("looksLikeEmail", () => {
  it("accepts an @ with something before it", () => {
    expect(looksLikeEmail("a@b")).toBe(true)
  })

  it("refuses an address with nothing before the @, or no @", () => {
    expect(looksLikeEmail("@b")).toBe(false)
    expect(looksLikeEmail("ab")).toBe(false)
    expect(looksLikeEmail("")).toBe(false)
  })

  // Code points extracted from IP37:164 by script.
  it("pairs with the drawn error line, code point for code point", () => {
    expect(codePoints(FORGOT_INVALID_EMAIL)).toEqual([
      84, 104, 97, 116, 32, 100, 111, 101, 115, 110, 39, 116, 32, 108, 111, 111,
      107, 32, 108, 105, 107, 101, 32, 97, 110, 32, 101, 109, 97, 105, 108, 32,
      97, 100, 100, 114, 101, 115, 115, 46,
    ])
  })
})

describe("the forgot card's placeholder", () => {
  it("is on the institution's domain rule when one is set", () => {
    expect(staffEmailPlaceholder("unilag.edu.ng")).toBe("you@unilag.edu.ng")
  })

  // Code points extracted from README37 D12 FALLBACK by script.
  it("names no school when no rule is set", () => {
    const fallback = [
      121, 111, 117, 64, 121, 111, 117, 114, 32, 115, 99, 104, 111, 111, 108,
      39, 115, 32, 100, 111, 109, 97, 105, 110,
    ]

    expect(codePoints(staffEmailPlaceholder(null))).toEqual(fallback)
    expect(codePoints(staffEmailPlaceholder(undefined))).toEqual(fallback)
    expect(codePoints(staffEmailPlaceholder(""))).toEqual(fallback)
    expect(codePoints(staffEmailPlaceholder("   "))).toEqual(fallback)
  })
})

describe("signedOutCards", () => {
  it("opens on an empty sign-in card", () => {
    expect(SIGNED_OUT).toEqual({
      view: "login",
      fpwEmail: "",
      expSent: false,
      signInEmail: "",
    })
  })

  it("carries the typed address to the forgot card and back (IP37:2218-2219)", () => {
    const forgot = signedOutCards(SIGNED_OUT, {
      type: "forgot",
      email: "a.bello@unilag.edu.ng",
    })
    expect(forgot).toEqual({
      view: "fpw",
      fpwEmail: "a.bello@unilag.edu.ng",
      expSent: false,
      signInEmail: "a.bello@unilag.edu.ng",
    })

    expect(signedOutCards(forgot, { type: "back" })).toEqual({
      view: "login",
      fpwEmail: "",
      expSent: false,
      signInEmail: "a.bello@unilag.edu.ng",
    })
  })

  it("opens the forgot card empty from /portal?view=forgot", () => {
    expect(signedOutCards(SIGNED_OUT, { type: "openForgot" })).toEqual({
      view: "fpw",
      fpwEmail: "",
      expSent: false,
      signInEmail: "",
    })
  })

  it("forgets the address typed before a forgot trip on sign-out", () => {
    // Forgot trip, back, signed in (the cards' state is kept meanwhile), then
    // signed out: the next sign-in card must not show that address.
    const back = signedOutCards(
      signedOutCards(SIGNED_OUT, {
        type: "forgot",
        email: "a.bello@unilag.edu.ng",
      }),
      { type: "back" }
    )

    expect(signedOutCards(back, { type: "signOut" })).toEqual(SIGNED_OUT)
    // And from the forgot card itself.
    expect(
      signedOutCards(
        signedOutCards(SIGNED_OUT, { type: "forgot", email: "x@y.z" }),
        { type: "signOut" }
      )
    ).toEqual(SIGNED_OUT)
  })
})

describe("the fresh-invitation action (bundle 64)", () => {
  const expired = {
    status: 403,
    data: {
      message:
        "Your invitation has expired before you set a password — the link in it no longer works.",
      error: { code: "INVITATION_EXPIRED" },
    },
  }
  const email = "a.bello@unilag.edu.ng"

  it("shows under the expired invitation, for the address that was refused", () => {
    expect(portalSignInOutcome(expired, email)).toEqual({
      line: SIGN_IN_INVITATION_EXPIRED,
      renewFor: email,
      askFailed: false,
    })
    expect(renewalSlot(portalSignInOutcome(expired, email))).toBe("action")
  })

  it("shows under nothing else", () => {
    const others: unknown[] = [
      { status: 403, data: { error: { code: "ACCOUNT_NOT_SET_UP" } } },
      { status: 403, data: { error: { code: "ACCOUNT_INACTIVE" } } },
      { status: 401, data: { message: "Invalid credentials." } },
      { status: 404, data: {} },
      { status: 429, data: {} },
      // The limiter wins over any code, and takes the action with it.
      { status: 429, data: { error: { code: "INVITATION_EXPIRED" } } },
      new Error("Network Error"),
      null,
    ]

    for (const error of others) {
      expect(portalSignInOutcome(error, email).renewFor).toBeNull()
      expect(renewalSlot(portalSignInOutcome(error, email))).toBeNull()
      expect(portalSignInOutcome(error, email).line).toBe(
        portalSignInRefusal(error)
      )
    }
  })

  it("is gone with the card's own checks and when the slot is cleared", () => {
    expect(plainRefusal("Enter your work email.")).toEqual({
      line: "Enter your work email.",
      renewFor: null,
      askFailed: false,
    })
    expect(NO_REFUSAL).toEqual({ line: "", renewFor: null, askFailed: false })
    expect(renewalSlot(plainRefusal("Enter your work email."))).toBeNull()
    expect(renewalSlot(NO_REFUSAL)).toBeNull()
  })

  // Code points extracted from IP42:2246 (lgExpBtnLabel's idle label) and
  // IP42:90 by script (scratchpad/b65fe/extract.py) — unchanged from
  // IP40:85-86.
  it("is the drawn label and sub-line, code point for code point", () => {
    expect(codePoints(FRESH_INVITATION.action)).toEqual([
      65, 115, 107, 32, 102, 111, 114, 32, 97, 32, 102, 114, 101, 115, 104, 32,
      105, 110, 118, 105, 116, 97, 116, 105, 111, 110,
    ])
    expect(codePoints(FRESH_INVITATION.sub)).toEqual([
      89, 111, 117, 114, 32, 97, 100, 109, 105, 110, 32, 105, 115, 32, 110, 111,
      116, 105, 102, 105, 101, 100, 32, 8212, 32, 116, 104, 101, 32, 110, 101,
      119, 32, 108, 105, 110, 107, 32, 119, 111, 114, 107, 115, 32, 102, 111,
      114, 32, 55, 32, 100, 97, 121, 115, 46,
    ])
  })
})

describe("the action while the ask is out (bundle 65 ruling 3)", () => {
  // Code points extracted from IP42:2246 by script; README42 ruling 3 quotes
  // the same. The last is U+2026, not three full stops.
  it("reads the drawn busy label, code point for code point", () => {
    expect(codePoints(FRESH_INVITATION.asking)).toEqual([
      65, 115, 107, 105, 110, 103, 8230,
    ])
  })

  it("reads Asking… only while the ask is out", () => {
    expect(freshInvitationLabel(true)).toBe(FRESH_INVITATION.asking)
    expect(freshInvitationLabel(false)).toBe(FRESH_INVITATION.action)
  })
})

describe("renewalSlot (bundle 65 ruling 2)", () => {
  const email = "a.bello@unilag.edu.ng"

  it("is the action while the refusal carries an address and no failed ask", () => {
    expect(
      renewalSlot({
        line: SIGN_IN_INVITATION_EXPIRED,
        renewFor: email,
        askFailed: false,
      })
    ).toBe("action")
  })

  it("is the failed line INSTEAD of the action once the ask failed", () => {
    expect(
      renewalSlot({
        line: SIGN_IN_INVITATION_EXPIRED,
        renewFor: email,
        askFailed: true,
      })
    ).toBe("failed")
  })

  it("is nothing without an address to renew for", () => {
    expect(
      renewalSlot({ line: SIGN_IN_TOO_MANY, renewFor: null, askFailed: false })
    ).toBeNull()
    expect(
      renewalSlot({ line: SIGN_IN_TOO_MANY, renewFor: null, askFailed: true })
    ).toBeNull()
  })
})

describe("renewalRefusal", () => {
  const email = "a.bello@unilag.edu.ng"

  it("is the sign-in card's too-many line, with no action, on the limiter", () => {
    const envelope = {
      status: 429,
      data: {
        message:
          "Too many tries \u2014 wait 10 minutes. Your account is not locked.",
        error: { code: "TOO_MANY_ATTEMPTS" },
      },
    }

    const tooMany = { line: SIGN_IN_TOO_MANY, renewFor: null, askFailed: false }

    expect(renewalRefusal(envelope, email)).toEqual(tooMany)
    expect(renewalRefusal({ status: 429 }, email)).toEqual(tooMany)
    expect(
      renewalRefusal({ data: { error: { code: "TOO_MANY_ATTEMPTS" } } }, email)
    ).toEqual(tooMany)
  })

  it("hides the action and its sub-line while the too-many line shows (ruling 3)", () => {
    for (const error of [
      { status: 429, data: {} },
      { data: { error: { code: "TOO_MANY_ATTEMPTS" } } },
    ]) {
      const refusal = renewalRefusal(error, email)

      expect(refusal.line).toBe(RECOVERY_LINES.TOO_MANY)
      // Neither the action nor the failed line: the slot is the too-many line.
      expect(renewalSlot(refusal)).toBeNull()
    }
  })

  it("keeps the expired sentence and puts the failed line in place of the action on anything else (ruling 2)", () => {
    for (const error of [
      { status: 500, data: {} },
      { status: 503 },
      { status: 404, data: {} },
      { status: 422, data: { message: "The email field is required." } },
      new Error("Network Error"),
      null,
    ]) {
      const refusal = renewalRefusal(error, email)

      expect(refusal).toEqual({
        line: SIGN_IN_INVITATION_EXPIRED,
        renewFor: email,
        askFailed: true,
      })
      expect(renewalSlot(refusal)).toBe("failed")
    }
  })

  it("no longer shows the reset card's failed line in the refusal slot", () => {
    // Bundle 64's stand-in: IP40:176's line in the slot, the action kept.
    expect(renewalRefusal(null, email).line).not.toBe(RECOVERY_LINES.FAILED)
    expect(FRESH_INVITATION.failed).not.toBe(RECOVERY_LINES.FAILED)
  })

  // Code points extracted from IP42:85 by script; README42 ruling 2 quotes
  // the same. "nothing was sent", where the reset card's says "nothing
  // changed".
  it("is the drawn failed line, code point for code point", () => {
    expect(codePoints(FRESH_INVITATION.failed)).toEqual([
      83, 111, 109, 101, 116, 104, 105, 110, 103, 32, 119, 101, 110, 116, 32,
      119, 114, 111, 110, 103, 32, 111, 110, 32, 111, 117, 114, 32, 115, 105,
      100, 101, 32, 8212, 32, 110, 111, 116, 104, 105, 110, 103, 32, 119, 97,
      115, 32, 115, 101, 110, 116, 46, 32, 84, 114, 121, 32, 97, 103, 97, 105,
      110, 46,
    ])
  })
})

describe("the renew request", () => {
  beforeEach(() => {
    post.mockReset()
  })

  it("posts the address to /auth/invitation/renew with no bearer", async () => {
    post.mockResolvedValue({
      message: "Password reset link sent if the email exists.",
    })

    await expect(
      requestInvitationRenewal("a.bello@unilag.edu.ng")
    ).resolves.toBeUndefined()

    // Exactly the path and body — and no third argument: the client adds an
    // Authorization header only when a call passes { access_token: true }.
    expect(post).toHaveBeenCalledTimes(1)
    expect(post.mock.calls[0]).toEqual([
      "/auth/invitation/renew",
      { email: "a.bello@unilag.edu.ng" },
    ])
  })

  it("is what the action sends when nothing else is given", async () => {
    post.mockResolvedValue({})

    await askForFreshInvitation("x@y.z", {
      inFlight: { current: false },
      busy: () => {},
      stillShowing: () => true,
    })

    expect(post.mock.calls).toEqual([
      ["/auth/invitation/renew", { email: "x@y.z" }],
    ])
  })
})

describe("askForFreshInvitation", () => {
  const email = "a.bello@unilag.edu.ng"

  it("lands on the sent card with the address once the API takes it", async () => {
    const busy: boolean[] = []
    const send = vi.fn().mockResolvedValue(undefined)

    await expect(
      askForFreshInvitation(email, {
        inFlight: { current: false },
        busy: (b) => busy.push(b),
        stillShowing: () => true,
        send,
      })
    ).resolves.toEqual({ type: "sent", email })
    expect(send).toHaveBeenCalledWith(email)
    expect(busy).toEqual([true, false])
  })

  it("ignores presses while one is out, and sends once", async () => {
    let release: () => void = () => {}
    const send = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          release = resolve
        })
    )
    const inFlight = { current: false }
    const deps = {
      inFlight,
      busy: () => {},
      stillShowing: () => true,
      send,
    }

    const first = askForFreshInvitation(email, deps)
    // Same tick, and again while it is out.
    await expect(askForFreshInvitation(email, deps)).resolves.toEqual({
      type: "ignored",
    })
    await expect(askForFreshInvitation(email, deps)).resolves.toEqual({
      type: "ignored",
    })
    expect(send).toHaveBeenCalledTimes(1)
    expect(inFlight.current).toBe(true)

    release()
    await expect(first).resolves.toEqual({ type: "sent", email })
    expect(inFlight.current).toBe(false)

    // Settled: the next press goes out.
    const again = askForFreshInvitation(email, deps)
    release()
    await expect(again).resolves.toEqual({ type: "sent", email })
    expect(send).toHaveBeenCalledTimes(2)
  })

  it("says what refused it, and frees the control", async () => {
    const inFlight = { current: false }
    const busy: boolean[] = []

    await expect(
      askForFreshInvitation(email, {
        inFlight,
        busy: (b) => busy.push(b),
        stillShowing: () => true,
        send: () => Promise.reject({ status: 429, data: {} }),
      })
    ).resolves.toEqual({
      type: "refused",
      refusal: { line: SIGN_IN_TOO_MANY, renewFor: null, askFailed: false },
    })
    expect(inFlight.current).toBe(false)
    expect(busy).toEqual([true, false])

    await expect(
      askForFreshInvitation(email, {
        inFlight,
        busy: () => {},
        stillShowing: () => true,
        send: () => Promise.reject(new Error("Network Error")),
      })
    ).resolves.toEqual({
      type: "refused",
      refusal: {
        line: SIGN_IN_INVITATION_EXPIRED,
        renewFor: email,
        askFailed: true,
      },
    })
  })

  it("tells the control it is busy for exactly as long as the ask is out", async () => {
    let release: () => void = () => {}
    const busy: boolean[] = []
    const pressed = askForFreshInvitation(email, {
      inFlight: { current: false },
      busy: (b) => busy.push(b),
      stillShowing: () => true,
      send: () =>
        new Promise<void>((resolve) => {
          release = resolve
        }),
    })

    // Out: the label reads Asking… and the control is disabled.
    expect(busy).toEqual([true])
    expect(freshInvitationLabel(busy[busy.length - 1])).toBe("Asking…")

    release()
    await pressed
    expect(busy).toEqual([true, false])
    expect(freshInvitationLabel(busy[busy.length - 1])).toBe(
      FRESH_INVITATION.action
    )
  })

  it("does not move a card that has moved on", async () => {
    const inFlight = { current: false }

    await expect(
      askForFreshInvitation(email, {
        inFlight,
        busy: () => {},
        stillShowing: () => false,
        send: () => Promise.resolve(),
      })
    ).resolves.toEqual({ type: "stale" })
    await expect(
      askForFreshInvitation(email, {
        inFlight,
        busy: () => {},
        stillShowing: () => false,
        send: () => Promise.reject({ status: 500 }),
      })
    ).resolves.toEqual({ type: "stale" })
    expect(inFlight.current).toBe(false)
  })
})

describe("an answer that comes back after the card changed", () => {
  const email = "a.bello@unilag.edu.ng"
  const expired = {
    status: 403,
    data: { error: { code: "INVITATION_EXPIRED" } },
  }

  it("still applies while the card offers the action for the same address", () => {
    const asked = portalSignInOutcome(expired, email)

    // Sign in answered expired again: a new object, the same person.
    const again = portalSignInOutcome(expired, email)
    expect(again).not.toBe(asked)
    expect(renewalStillApplies(again, asked)).toBe(true)
    // A failed ask stays pinned to that address.
    expect(renewalStillApplies(renewalRefusal(null, email), asked)).toBe(true)
  })

  it("does not apply once the action is gone or is for somebody else", () => {
    const asked = portalSignInOutcome(expired, email)

    for (const showing of [
      NO_REFUSAL,
      plainRefusal("Enter your password to continue."),
      plainRefusal(SIGN_IN_TOO_MANY),
      portalSignInOutcome({ status: 401, data: {} }, email),
      portalSignInOutcome(
        { status: 403, data: { error: { code: "ACCOUNT_NOT_SET_UP" } } },
        email
      ),
      portalSignInOutcome(expired, "o.adeyemi@unilag.edu.ng"),
    ]) {
      expect(renewalStillApplies(showing, asked)).toBe(false)
    }
    // A press with no address behind it never applies.
    expect(renewalStillApplies(NO_REFUSAL, NO_REFUSAL)).toBe(false)
  })

  /**
   * The card's wiring, as PortalSignIn does it: one writer keeping `shown`,
   * one in-flight ref, and the answer checked against what is up when it
   * comes back.
   */
  function card(send: (email: string) => Promise<void>) {
    const shown = { current: NO_REFUSAL }
    const inFlight = { current: false }

    return {
      show: (next: SignInRefusal) => {
        shown.current = next
      },
      press: (asked: SignInRefusal) =>
        askForFreshInvitation(asked.renewFor ?? "", {
          inFlight,
          busy: () => {},
          stillShowing: () => renewalStillApplies(shown.current, asked),
          send,
        }),
    }
  }

  function heldSend() {
    const held: { release: () => void; fail: (e: unknown) => void } = {
      release: () => {},
      fail: () => {},
    }
    const send = vi.fn(
      () =>
        new Promise<void>((resolve, reject) => {
          held.release = resolve
          held.fail = reject
        })
    )
    return { held, send }
  }

  it("action pressed, Sign in answers expired again, action pressed again, first answer comes back: the card lands", async () => {
    const { held, send } = heldSend()
    const c = card(send)

    const first = portalSignInOutcome(expired, email)
    c.show(first)
    const pressed = c.press(first)

    // Sign in again: the slot clears, and the same refusal comes back.
    c.show(NO_REFUSAL)
    const second = portalSignInOutcome(expired, email)
    c.show(second)

    // The press on the new refusal is ignored — the first request is out.
    await expect(c.press(second)).resolves.toEqual({ type: "ignored" })
    expect(send).toHaveBeenCalledTimes(1)

    held.release()
    await expect(pressed).resolves.toEqual({ type: "sent", email })
  })

  it("the same sequence with a failed first answer shows the failure", async () => {
    const { held, send } = heldSend()
    const c = card(send)

    const first = portalSignInOutcome(expired, email)
    c.show(first)
    const pressed = c.press(first)

    c.show(NO_REFUSAL)
    c.show(portalSignInOutcome(expired, email))

    held.fail({ status: 500, data: {} })
    await expect(pressed).resolves.toEqual({
      type: "refused",
      refusal: {
        line: SIGN_IN_INVITATION_EXPIRED,
        renewFor: email,
        askFailed: true,
      },
    })
  })

  it("is dropped after Not you?, while a new attempt is still out, or when the refusal is somebody else's", async () => {
    const other = "o.adeyemi@unilag.edu.ng"
    const moves: SignInRefusal[][] = [
      // Not you?, or a new attempt still out: both clear the slot.
      [NO_REFUSAL],
      // A new attempt for another address, refused as expired.
      [NO_REFUSAL, portalSignInOutcome(expired, other)],
      // A new attempt answered with a line that has no action.
      [NO_REFUSAL, portalSignInOutcome({ status: 401, data: {} }, email)],
    ]

    for (const after of moves) {
      const { held, send } = heldSend()
      const c = card(send)

      const first = portalSignInOutcome(expired, email)
      c.show(first)
      const pressed = c.press(first)
      for (const next of after) c.show(next)

      held.release()
      await expect(pressed).resolves.toEqual({ type: "stale" })
    }
  })
})

describe("landing on the Ask sent card (bundle 65 ruling 1; IP42:2250)", () => {
  const email = "a.bello@unilag.edu.ng"

  it("lands on expSent with the refused address, not on the reset sent state", () => {
    const renewed = signedOutCards(SIGNED_OUT, { type: "renewed", email })

    expect(renewed).toEqual({
      view: "fpw",
      fpwEmail: email,
      expSent: true,
      signInEmail: email,
    })
    // The forgot card opens its reducer fresh, so its own sent state is off:
    // the face is the Ask sent card.
    expect(forgotCardFace(renewed.expSent, false)).toBe("askSent")
  })

  it("lands every accepted ask there, a revoked invitee's included (ruling 6)", async () => {
    // The API answers a revoked invitee's ask exactly as any other (bundle 60
    // REVOKED): 200, nothing sent. The card cannot tell, and does not try.
    for (const answer of [
      { message: "Password reset link sent if the email exists." },
      {},
      undefined,
    ]) {
      const result = await askForFreshInvitation(email, {
        inFlight: { current: false },
        busy: () => {},
        stillShowing: () => true,
        send: () => Promise.resolve(answer).then(() => undefined),
      })

      expect(result).toEqual({ type: "sent", email })
      if (result.type !== "sent") throw new Error("unreachable")
      expect(
        signedOutCards(SIGNED_OUT, { type: "renewed", email: result.email })
          .expSent
      ).toBe(true)
    }
  })

  it("Back to sign in clears expSent, returns the address, and the next forgot trip opens on the form (IP42:2239)", () => {
    const renewed = signedOutCards(SIGNED_OUT, { type: "renewed", email })
    const back = signedOutCards(renewed, { type: "back" })

    expect(back).toEqual({
      view: "login",
      fpwEmail: "",
      expSent: false,
      signInEmail: email,
    })
    const forgot = signedOutCards(back, { type: "forgot", email })
    expect(forgot.expSent).toBe(false)
    expect(forgotCardFace(forgot.expSent, false)).toBe("form")
    expect(signedOutCards(renewed, { type: "openForgot" }).expSent).toBe(false)
    expect(signedOutCards(renewed, { type: "signOut" })).toEqual(SIGNED_OUT)
  })
})

describe("forgotCardFace (IP42:2224)", () => {
  it("is the Ask sent card whenever an ask landed — never the form or the reset sent card", () => {
    expect(forgotCardFace(true, false)).toBe("askSent")
    expect(forgotCardFace(true, true)).toBe("askSent")
  })

  it("is the reset card's own form or sent state otherwise", () => {
    expect(forgotCardFace(false, false)).toBe("form")
    expect(forgotCardFace(false, true)).toBe("resetSent")
  })
})

describe("the Ask sent card's copy (bundle 65 ruling 1)", () => {
  // Code points extracted from IP42:188 and IP42:189 by script; README42
  // ruling 1 quotes both the same (line wraps collapsed to one space).
  it("is the drawn title and body, code point for code point", () => {
    expect(codePoints(ASK_SENT.title)).toEqual([
      65, 115, 107, 32, 115, 101, 110, 116,
    ])
    expect(codePoints(ASK_SENT.body)).toEqual([
      73, 102, 32, 116, 104, 97, 116, 32, 97, 99, 99, 111, 117, 110, 116, 32,
      104, 111, 108, 100, 115, 32, 97, 110, 32, 101, 120, 112, 105, 114, 101,
      100, 32, 105, 110, 118, 105, 116, 97, 116, 105, 111, 110, 44, 32, 121,
      111, 117, 114, 32, 97, 100, 109, 105, 110, 32, 104, 97, 115, 32, 98, 101,
      101, 110, 32, 97, 115, 107, 101, 100, 32, 102, 111, 114, 32, 97, 32, 102,
      114, 101, 115, 104, 32, 111, 110, 101, 46, 32, 84, 104, 101, 32, 110, 101,
      119, 32, 108, 105, 110, 107, 32, 119, 111, 114, 107, 115, 32, 102, 111,
      114, 32, 55, 32, 100, 97, 121, 115, 32, 97, 110, 100, 32, 97, 114, 114,
      105, 118, 101, 115, 32, 102, 114, 111, 109, 32, 121, 111, 117, 114, 32,
      105, 110, 115, 116, 105, 116, 117, 116, 105, 111, 110, 46,
    ])
  })

  it("makes no 60-minute or single-use claim", () => {
    for (const text of [ASK_SENT.title, ASK_SENT.body]) {
      expect(text).not.toMatch(/60|minute|once|single-use|reset/i)
    }
  })
})

/**
 * The card, the page and the forgot card are JSX, which this suite cannot
 * render (vitest.config.ts is pure logic). What it can pin is that they reach
 * for the pieces above, where and how IP42:82-91 and IP42:187-191 draw them.
 * Scanned as source, comments stripped.
 */
const SRC = path.resolve(process.cwd(), "src")

function code(rel: string): string {
  return readFileSync(path.join(SRC, rel), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")
}

describe("the sign-in card draws the action as IP42:82-91 does", () => {
  const card = code("modules/portal/components/PortalSignIn.tsx")

  it("gives the refusal line IP42:82's line-height", () => {
    expect(card).toMatch(
      /fontSize: 12,\s*color: "var\(--neg\)",\s*marginTop: 10,\s*lineHeight: 1\.55,\s*\}\}\s*>\s*\{errorLine\}/
    )
  })

  it("decides what shows under the line from renewalSlot alone", () => {
    expect(card).toMatch(/const slot = renewalSlot\(refusal\)/)
    expect(card).not.toMatch(/refusal\.renewFor !== null &&/)
  })

  it("renders a real button, only in the action slot: disabled and Asking… while the ask is out (ruling 3)", () => {
    expect(card).toMatch(
      /\{slot === "action" && \(\s*<>\s*<button\s+type="button"\s+className="portal-focus-ring"\s+aria-busy=\{renewBusy\}\s+disabled=\{renewBusy\}\s+onClick=\{\(\) => void askAgain\(refusal\)\}/
    )
    expect(card).toMatch(
      /\}\}\s*>\s*\{freshInvitationLabel\(renewBusy\)\}\s*<\/button>/
    )
    // No spinner, and the label is never the bare idle constant any more.
    expect(card).not.toMatch(/\{FRESH_INVITATION\.action\}/)
    expect(card).not.toMatch(/spinner|Spinner|Loader/)
  })

  it("paints the button as IP42:89 does, UA chrome reset", () => {
    expect(card).toMatch(
      /display: "inline-block",\s*fontSize: 12,\s*fontWeight: 500,\s*color: "var\(--accent\)",\s*border: "1px solid var\(--accent-brd\)",\s*borderRadius: 9,\s*padding: "7px 13px",\s*marginTop: 8,\s*cursor: "pointer",\s*background: "transparent",\s*fontFamily: "inherit",\s*textAlign: "start",\s*\}\}/
    )
  })

  it("draws IP42:90's sub-line under the button, inside the action slot only", () => {
    expect(card).toMatch(
      /<\/button>\s*<div\s*style=\{\{\s*fontSize: 11,\s*color: "var\(--txt4\)",\s*marginTop: 6,\s*\}\}\s*>\s*\{FRESH_INVITATION\.sub\}\s*<\/div>\s*<\/>\s*\)\}/
    )
    expect(card.match(/\{FRESH_INVITATION\.sub\}/g)).toHaveLength(1)
  })

  it("draws IP42:85's failed line in the failed slot, in IP42:85's styles (ruling 2)", () => {
    expect(card).toMatch(
      /\{slot === "failed" && \(\s*<div\s*style=\{\{\s*fontSize: 12,\s*color: "var\(--neg\)",\s*marginTop: 8,\s*lineHeight: 1\.55,\s*\}\}\s*>\s*\{FRESH_INVITATION\.failed\}\s*<\/div>\s*\)\}/
    )
    expect(card.match(/\{FRESH_INVITATION\.failed\}/g)).toHaveLength(1)
    // Bundle 64's stand-in line is gone from the card.
    expect(card).not.toMatch(/RECOVERY_LINES/)
  })

  it("renews for the refused address, and moves the card only if it still shows", () => {
    expect(card).toMatch(
      /askForFreshInvitation\(asked\.renewFor, \{\s*inFlight: renewing,\s*busy: setRenewBusy,\s*stillShowing: \(\) => renewalStillApplies\(shown\.current, asked\),\s*\}\)/
    )
    expect(card).toMatch(
      /if \(answer\.type === "sent"\) onRenewed\(answer\.email\)/
    )
    expect(card).toMatch(
      /if \(answer\.type === "refused"\) show\(answer\.refusal\)/
    )
  })

  it("clears it on Not you? and on every new attempt, through one writer", () => {
    // Every write goes through show(), which keeps the ref the answer is
    // checked against beside the state.
    expect(card.match(/setRefusal\(/g)).toHaveLength(1)
    expect(card).toMatch(
      /setStep\("email"\)\s*setPassword\(""\)\s*show\(NO_REFUSAL\)/
    )
    expect(card).toMatch(
      /setBusy\(true\)\s*show\(NO_REFUSAL\)\s*const answer = await onSignIn/
    )
  })
})

describe("the focus ring (bundle 65 ruling 8; IP42:89 style-focus)", () => {
  const css = readFileSync(
    path.join(SRC, "modules/portal/components/portal-tokens.css"),
    "utf8"
  ).replace(/\/\*[\s\S]*?\*\//g, "")

  it("is a 2px accent outline at a 2px offset, on keyboard focus only", () => {
    expect(css).toMatch(
      /\.qhub-portal \.portal-focus-ring:focus-visible \{\s*outline: 2px solid var\(--accent\);\s*outline-offset: 2px;\s*\}/
    )
    expect(css).not.toMatch(/\.portal-focus-ring:focus[^-]/)
  })
})

describe("the page lands an ask on the Ask sent card", () => {
  const page = code("app/(portal)/portal/page.tsx")
  const forgot = code("modules/portal/components/PortalForgotPassword.tsx")

  it("hands the refused address to the card and lands the ask on expSent", () => {
    expect(page).toMatch(/return portalSignInOutcome\(e, email\)/)
    expect(page).toMatch(
      /onRenewed=\{\(email\) => \{\s*cardsDispatch\(\{ type: "renewed", email \}\)/
    )
    expect(page).toMatch(/askSent=\{cards\.expSent\}/)
    expect(page).not.toMatch(/fpwSent|initialSent/)
  })

  it("Back to sign in leaves through the page's back action", () => {
    expect(page).toMatch(
      /onBack=\{\(\) => \{\s*cardsDispatch\(\{ type: "back" \}\)/
    )
    expect(forgot).toMatch(
      /<button\s+type="button"\s+onClick=\{onBack\}[\s\S]*?\{COPY\.back\}\s*<\/button>/
    )
  })

  it("opens the forgot card's reducer fresh, and picks its face from forgotCardFace", () => {
    expect(forgot).toMatch(/useReducer\(forgotCard, FORGOT_CARD_OPEN\)/)
    expect(forgot).toMatch(/const face = forgotCardFace\(askSent, card\.sent\)/)
    expect(forgot).toMatch(/\{face !== "form" \? \(/)
  })

  it("shows IP42:188-190 on the Ask sent face, in the drawn styles", () => {
    expect(forgot).toMatch(
      /<div style=\{TITLE\}>\s*\{face === "askSent" \? ASK_SENT\.title : COPY\.sentTitle\}\s*<\/div>\s*<div\s*style=\{\{\s*fontSize: 12\.5,\s*color: "var\(--txt3\)",\s*margin: "5px 0 18px",\s*lineHeight: 1\.6,\s*\}\}\s*>\s*\{face === "askSent" \? ASK_SENT\.body : COPY\.sentBody\}\s*<\/div>\s*<button/
    )
    expect(forgot).toMatch(
      /background: "var\(--panel\)",\s*border: "1px solid var\(--line-strong\)",\s*color: "var\(--txt2\)",\s*textAlign: "center",\s*fontSize: 13\.5,\s*fontWeight: 500,\s*padding: "12px 0",\s*borderRadius: 11,\s*cursor: "pointer",/
    )
    expect(forgot).toMatch(
      /const TITLE: React\.CSSProperties = \{\s*fontSize: 19,\s*fontWeight: 600,\s*letterSpacing: "-0\.015em",\s*color: "var\(--txt\)",\s*\}/
    )
  })

  // Code points extracted from IP42:190 by script — the same label as the
  // reset sent card's (IP42:195).
  it("labels the way back as IP42:190 does, code point for code point", () => {
    const back = /back: "([^"]*)"/.exec(forgot)?.[1] ?? ""

    expect(codePoints(back)).toEqual([
      66, 97, 99, 107, 32, 116, 111, 32, 115, 105, 103, 110, 32, 105, 110,
    ])
  })
})
