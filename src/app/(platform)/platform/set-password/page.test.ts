import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  post: vi.fn(),
  signIn: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
  search: { params: new URLSearchParams() },
}))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { post: mocks.post },
}))

vi.mock("next-auth/react", () => ({ signIn: mocks.signIn }))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mocks.replace, refresh: mocks.refresh }),
  useSearchParams: () => mocks.search.params,
}))

import {
  EnrolAuthenticatorStep,
  PlatformEnrolment,
  RecoveryCodesStep,
} from "@/app/(platform)/platform/set-password/PlatformEnrolment"
import PlatformSetPasswordPage from "@/app/(platform)/platform/set-password/page"
import {
  acknowledgeRecoveryCodes,
  enrolmentAfterVerify,
  enrolmentCanVerify,
  enrolmentCodeComplete,
  enrolmentCodeInput,
  enrolmentStepFromStart,
  isEnrolmentHandoff,
  PLATFORM_ENROL_CODE_LABEL,
  PLATFORM_ENROL_MANUAL_LABEL,
  PLATFORM_ENROL_NEXT_LINE,
  PLATFORM_ENROL_SUBLINE,
  PLATFORM_ENROL_TITLE,
  PLATFORM_ENROL_VERIFY_BUTTON,
  PLATFORM_ENROLMENT_REFUSED,
  PLATFORM_RECOVERY_DONE_BUTTON,
  PLATFORM_RECOVERY_TITLE,
  PLATFORM_MFA_CODE_NAME,
  PLATFORM_MFA_CODE_REFUSED,
  PLATFORM_RECOVERY_WARNING,
  platformConsoleDestination,
  platformSetPasswordCopy,
  setPasswordAndStartEnrolment,
  setPasswordCardStage,
  verifyPlatformEnrolment,
} from "@/lib/auth/platformSetPassword"

/**
 * /platform/set-password walks into authenticator enrolment (D15a).
 *
 * This suite runs in node with no DOM (vitest.config.ts), so the page is
 * rendered to markup for what it draws, and the walk's requests are proved
 * on the functions the page and its steps call. So are its transitions: which
 * face the card shows (setPasswordCardStage), each step of the enrolment
 * (enrolmentStepFromStart, enrolmentAfterVerify, enrolmentCanVerify), and the
 * one way off the page (acknowledgeRecoveryCodes). The page and the step only
 * wire those up.
 *
 * The drawn strings below were extracted by script from the handoff canvas
 * (Marketing Intelligence.dc.html, bundle 43, lines named beside each), so a
 * retyped string that merely looks the same fails here.
 */
const CANVAS = {
  // MI43:114
  ENROL_TITLE: [
    0x45, 0x6e, 0x72, 0x6f, 0x6c, 0x20, 0x79, 0x6f, 0x75, 0x72, 0x20, 0x61,
    0x75, 0x74, 0x68, 0x65, 0x6e, 0x74, 0x69, 0x63, 0x61, 0x74, 0x6f, 0x72,
  ],
  // MI43:115
  ENROL_SUBLINE: [
    0x59, 0x6f, 0x75, 0x72, 0x20, 0x70, 0x61, 0x73, 0x73, 0x77, 0x6f, 0x72,
    0x64, 0x20, 0x69, 0x73, 0x20, 0x73, 0x65, 0x74, 0x2e, 0x20, 0x51, 0x48,
    0x75, 0x62, 0x20, 0x73, 0x74, 0x61, 0x66, 0x66, 0x20, 0x61, 0x63, 0x63,
    0x6f, 0x75, 0x6e, 0x74, 0x73, 0x20, 0x72, 0x65, 0x71, 0x75, 0x69, 0x72,
    0x65, 0x20, 0x61, 0x20, 0x73, 0x65, 0x63, 0x6f, 0x6e, 0x64, 0x20, 0x66,
    0x61, 0x63, 0x74, 0x6f, 0x72, 0x20, 0x2014, 0x20, 0x74, 0x68, 0x65, 0x20,
    0x63, 0x6f, 0x6e, 0x73, 0x6f, 0x6c, 0x65, 0x20, 0x64, 0x6f, 0x65, 0x73,
    0x20, 0x6e, 0x6f, 0x74, 0x20, 0x6f, 0x70, 0x65, 0x6e, 0x20, 0x77, 0x69,
    0x74, 0x68, 0x6f, 0x75, 0x74, 0x20, 0x69, 0x74, 0x2e, 0x20, 0x53, 0x63,
    0x61, 0x6e, 0x20, 0x77, 0x69, 0x74, 0x68, 0x20, 0x61, 0x6e, 0x79, 0x20,
    0x61, 0x75, 0x74, 0x68, 0x65, 0x6e, 0x74, 0x69, 0x63, 0x61, 0x74, 0x6f,
    0x72, 0x20, 0x61, 0x70, 0x70, 0x3a,
  ],
  // MI43:121
  ENROL_MANUAL_LABEL: [
    0x43, 0x61, 0x6e, 0x27, 0x74, 0x20, 0x73, 0x63, 0x61, 0x6e, 0x3f, 0x20,
    0x45, 0x6e, 0x74, 0x65, 0x72, 0x20, 0x74, 0x68, 0x69, 0x73, 0x20, 0x73,
    0x65, 0x63, 0x72, 0x65, 0x74, 0x20, 0x62, 0x79, 0x20, 0x68, 0x61, 0x6e,
    0x64, 0x3a,
  ],
  // MI144:127 — NOT MI43:125, which drew "Enter the 6-digit code it shows,
  // once:". B144 §G6 rules this slot's sentence and the bundle-144 canvas
  // draws it, so the fixture follows the canvas it was extracted from.
  ENROL_CODE_LABEL: [
    0x45, 0x6e, 0x74, 0x65, 0x72, 0x20, 0x74, 0x68, 0x65, 0x20, 0x36, 0x2d,
    0x64, 0x69, 0x67, 0x69, 0x74, 0x20, 0x63, 0x6f, 0x64, 0x65, 0x20, 0x66,
    0x72, 0x6f, 0x6d, 0x20, 0x79, 0x6f, 0x75, 0x72, 0x20, 0x61, 0x75, 0x74,
    0x68, 0x65, 0x6e, 0x74, 0x69, 0x63, 0x61, 0x74, 0x6f, 0x72, 0x20, 0x61,
    0x70, 0x70, 0x2e,
  ],
  // MI43:127
  ENROL_VERIFY_BUTTON: [
    0x56, 0x45, 0x52, 0x49, 0x46, 0x59, 0x20, 0x26, 0x20, 0x43, 0x4f, 0x4e,
    0x54, 0x49, 0x4e, 0x55, 0x45,
  ],
  // MI43:130
  RECOVERY_TITLE: [
    0x59, 0x6f, 0x75, 0x72, 0x20, 0x72, 0x65, 0x63, 0x6f, 0x76, 0x65, 0x72,
    0x79, 0x20, 0x63, 0x6f, 0x64, 0x65, 0x73,
  ],
  /*
   * MI43:131 — WITHDRAWN BY B144 §G6, and kept here as an absence.
   *
   * The codepoints stay because they are the thing that must no longer ship:
   * §G6 words the enrolled state in one sentence of its own, and a test that
   * simply stopped checking this line would pass just as well if somebody put
   * it back. The canvas still carries it, which is why it is not edited into
   * §G6's words — the fixture is what the canvas SAYS, and the ruling is what
   * production does.
   */
  WITHDRAWN_RECOVERY_WARNING: [
    0x53, 0x68, 0x6f, 0x77, 0x6e, 0x20, 0x6f, 0x6e, 0x63, 0x65, 0x20, 0x2014,
    0x20, 0x6e, 0x65, 0x76, 0x65, 0x72, 0x20, 0x61, 0x67, 0x61, 0x69, 0x6e,
    0x2c, 0x20, 0x74, 0x6f, 0x20, 0x61, 0x6e, 0x79, 0x6f, 0x6e, 0x65, 0x2c,
    0x20, 0x69, 0x6e, 0x63, 0x6c, 0x75, 0x64, 0x69, 0x6e, 0x67, 0x20, 0x75,
    0x73, 0x2e, 0x20, 0x45, 0x61, 0x63, 0x68, 0x20, 0x77, 0x6f, 0x72, 0x6b,
    0x73, 0x20, 0x6f, 0x6e, 0x65, 0x20, 0x74, 0x69, 0x6d, 0x65, 0x20, 0x69,
    0x66, 0x20, 0x79, 0x6f, 0x75, 0x20, 0x6c, 0x6f, 0x73, 0x65, 0x20, 0x74,
    0x68, 0x65, 0x20, 0x61, 0x75, 0x74, 0x68, 0x65, 0x6e, 0x74, 0x69, 0x63,
    0x61, 0x74, 0x6f, 0x72, 0x2e,
  ],
  // MI43:135
  RECOVERY_DONE_BUTTON: [
    0x49, 0x27, 0x56, 0x45, 0x20, 0x53, 0x41, 0x56, 0x45, 0x44, 0x20, 0x54,
    0x48, 0x45, 0x4d, 0x20, 0x2014, 0x20, 0x4f, 0x50, 0x45, 0x4e, 0x20, 0x54,
    0x48, 0x45, 0x20, 0x43, 0x4f, 0x4e, 0x53, 0x4f, 0x4c, 0x45,
  ],
  // MI43:142
  ENROL_NEXT_LINE: [
    0x59, 0x6f, 0x75, 0x27, 0x6c, 0x6c, 0x20, 0x65, 0x6e, 0x72, 0x6f, 0x6c,
    0x20, 0x61, 0x6e, 0x20, 0x61, 0x75, 0x74, 0x68, 0x65, 0x6e, 0x74, 0x69,
    0x63, 0x61, 0x74, 0x6f, 0x72, 0x20, 0x61, 0x70, 0x70, 0x20, 0x6e, 0x65,
    0x78, 0x74, 0x20, 0x2014, 0x20, 0x51, 0x48, 0x75, 0x62, 0x20, 0x73, 0x74,
    0x61, 0x66, 0x66, 0x20, 0x61, 0x63, 0x63, 0x6f, 0x75, 0x6e, 0x74, 0x73,
    0x20, 0x72, 0x65, 0x71, 0x75, 0x69, 0x72, 0x65, 0x20, 0x4d, 0x46, 0x41,
    0x2e,
  ],
}

const codePoints = (s: string) => Array.from(s).map((c) => c.codePointAt(0))
const canvas = (key: keyof typeof CANVAS) =>
  String.fromCodePoint(...CANVAS[key])

/** Visible text of rendered markup, entities decoded. */
const textOf = (html: string) =>
  html
    .replace(/<[^>]*>/g, "")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")

/** The shape apiClient throws: the status, and the response body on data. */
const refusal = (status: number, message: string, code?: string) => ({
  message,
  status,
  data: code ? { message, error: { code } } : { message },
})

const ENROLMENT = {
  secret: "JBSWY3DPEHPK3PXP",
  manualEntry: "JBSW Y3DP EHPK 3PXP",
  uri: "otpauth://totp/QHub:a.staff%40qhub.io?secret=JBSWY3DPEHPK3PXP&issuer=QHub",
}

const TEN_CODES = [
  "k7qp2-mxr9j",
  "ltwd4-apf3n",
  "8hcvx-r2b6k",
  "qmd5w-y1tze",
  "m8ca4-vnjt2",
  "hx9rb-lw6nf",
  "3jdqq-4vk7m",
  "pzb9s-g5cwt",
  "a1b2c-d3e4f",
  "g5h6i-j7k8l",
]

const CONFIRMATION = {
  accessToken: "access-from-confirm",
  refreshToken: "refresh-from-confirm",
  user: { id: 7, email: "a.staff@qhub.io", username: "astaff" },
  recoveryCodes: TEN_CODES,
  message: "Two-factor authentication is on.",
}

const render = (element: Parameters<typeof renderToStaticMarkup>[0]) =>
  renderToStaticMarkup(element)

const renderPage = (query: string) => {
  mocks.search.params = new URLSearchParams(query)
  return render(createElement(PlatformSetPasswordPage))
}

beforeEach(() => {
  mocks.post.mockReset()
  mocks.signIn.mockReset()
  mocks.replace.mockReset()
  mocks.refresh.mockReset()
})

describe("the drawn copy", () => {
  it("lifts the enrolment and recovery steps verbatim", () => {
    expect(codePoints(PLATFORM_ENROL_TITLE)).toEqual(CANVAS.ENROL_TITLE)
    expect(codePoints(PLATFORM_ENROL_SUBLINE)).toEqual(CANVAS.ENROL_SUBLINE)
    expect(codePoints(PLATFORM_ENROL_MANUAL_LABEL)).toEqual(
      CANVAS.ENROL_MANUAL_LABEL
    )
    expect(codePoints(PLATFORM_ENROL_CODE_LABEL)).toEqual(
      CANVAS.ENROL_CODE_LABEL
    )
    expect(codePoints(PLATFORM_ENROL_VERIFY_BUTTON)).toEqual(
      CANVAS.ENROL_VERIFY_BUTTON
    )
    expect(codePoints(PLATFORM_RECOVERY_TITLE)).toEqual(CANVAS.RECOVERY_TITLE)
    expect(codePoints(PLATFORM_RECOVERY_DONE_BUTTON)).toEqual(
      CANVAS.RECOVERY_DONE_BUTTON
    )
    expect(codePoints(PLATFORM_ENROL_NEXT_LINE)).toEqual(CANVAS.ENROL_NEXT_LINE)
  })

  /**
   * B144 §G6's enrolled sentence, which replaces MI43:131's warning.
   *
   * ASSERTED BOTH WAYS. The words themselves, because this is the only place
   * that says what they are; and the withdrawn line's codepoints, because a
   * test that merely stopped checking the old one would pass if somebody put
   * it back — the canvas still carries it, so somebody will.
   *
   * WHAT §G6 DROPS is recorded in the constant's own docblock: "to anyone,
   * including us", which "won't be shown again" covers, and "if you lose the
   * authenticator", which is what a recovery code is for.
   */
  it("replaces the canvas's recovery warning with §G6's sentence", () => {
    expect(PLATFORM_RECOVERY_WARNING).toBe(
      "Authenticator added. Save these recovery codes — each works once, and they won't be shown again."
    )
    expect(codePoints(PLATFORM_RECOVERY_WARNING)).not.toEqual(
      CANVAS.WITHDRAWN_RECOVERY_WARNING
    )
  })

  /**
   * §G6's wrong-code sentence, which replaced TWO sentences for one refusal
   * — the sign-in step's "Check your authenticator and try the next one." and
   * the Settings hook's "Try the next one." — and names the cause neither of
   * them did. A code from an authenticator whose clock has drifted is right
   * for the wrong second, and "try the next one" sends the reader round a
   * loop that cannot end.
   */
  it("words a wrong code as §G6 words it, naming the clock", () => {
    expect(PLATFORM_MFA_CODE_REFUSED).toBe(
      "That code didn't work. Check your phone's clock and try again."
    )
    expect(PLATFORM_MFA_CODE_REFUSED).toContain("clock")
    expect(PLATFORM_MFA_CODE_REFUSED).not.toContain("try the next one")
  })

  /**
   * §G6's last clause — "plus an accessible name on the code box" — and the
   * canvas's own, which is the ONLY `aria-label` in
   * `Marketing Intelligence.dc.html`.
   *
   * It replaced two spellings of one thing: "Six-digit authenticator code" on
   * the sign-in step and "Six-digit code from your authenticator" in
   * Settings. The digit count is in the visible prompt, where a sighted
   * reader has it too.
   */
  it("names the code box as the canvas names it", () => {
    expect(PLATFORM_MFA_CODE_NAME).toBe("Authenticator code")
  })

  it("promises enrolment on an invitation, never on a reset", () => {
    expect(platformSetPasswordCopy(null).enrolNext).toBe(
      canvas("ENROL_NEXT_LINE")
    )
    expect(platformSetPasswordCopy("RESET").enrolNext).toBeNull()
  })
})

describe("the set-password page", () => {
  it("wears the Qverse lockup at 56px above the card and the Qverse footer", () => {
    const html = renderPage("token=t-1")

    expect(html).toMatch(
      /<img[^>]*src="\/brand\/qverse-lockup-color-white\.gif"[^>]*height="56"/
    )
    expect(html.indexOf("qverse-lockup-color-white.gif")).toBeLessThan(
      html.indexOf("CHOOSE A PASSWORD")
    )
    expect(textOf(html)).toContain(
      "© 2026 Qverse Technologies · access is logged to the platform audit trail"
    )
  })

  it("no longer rebuilds a logo or carries the old brand", () => {
    const html = renderPage("token=t-1")

    expect(html).not.toContain("<svg")
    expect(textOf(html)).not.toContain("Institutions manager")
    expect(textOf(html)).not.toContain("© 2026 QHub")
  })

  it("shows the enrol-next line on an invitation link", () => {
    expect(textOf(renderPage("token=t-1"))).toContain(canvas("ENROL_NEXT_LINE"))
  })

  it("shows no enrol line on a reset link", () => {
    const text = textOf(renderPage("token=t-1&purpose=RESET"))

    expect(text).not.toContain(canvas("ENROL_NEXT_LINE"))
    expect(text).not.toContain("enrol an authenticator")
  })
})

describe("setting the password", () => {
  it("walks an invitation into enrolment, begun on the enrolment token", async () => {
    mocks.post
      .mockResolvedValueOnce({
        message: "Your password is set.",
        mfaEnrolmentRequired: true,
        enrolmentToken: "enrol-tok-1",
      })
      .mockResolvedValueOnce({ data: ENROLMENT })

    const result = await setPasswordAndStartEnrolment({
      token: "link-tok",
      password: "correct horse",
      passwordConfirmation: "correct horse",
    })

    expect(mocks.post).toHaveBeenNthCalledWith(
      1,
      "/platform/auth/reset-password",
      {
        token: "link-tok",
        password: "correct horse",
        password_confirmation: "correct horse",
      },
      expect.anything()
    )
    expect(mocks.post).toHaveBeenNthCalledWith(
      2,
      "/platform/mfa/enrol/begin",
      { enrolmentToken: "enrol-tok-1" },
      expect.anything()
    )
    expect(result).toEqual({
      next: "enrol",
      enrolmentToken: "enrol-tok-1",
      enrolment: ENROLMENT,
      error: null,
    })
  })

  it("renders the drawn enrolment step from that answer", async () => {
    mocks.post
      .mockResolvedValueOnce({
        mfaEnrolmentRequired: true,
        enrolmentToken: "enrol-tok-1",
      })
      .mockResolvedValueOnce({ data: ENROLMENT })

    const result = await setPasswordAndStartEnrolment({
      token: "link-tok",
      password: "correct horse",
      passwordConfirmation: "correct horse",
    })
    if (result.next !== "enrol") throw new Error("expected enrolment")

    const text = textOf(
      render(
        createElement(PlatformEnrolment, {
          enrolmentToken: result.enrolmentToken,
          start: result,
          password: "correct horse",
          onBackToSignin: () => undefined,
        })
      )
    )

    expect(text).toContain(canvas("ENROL_TITLE"))
    expect(text).toContain(canvas("ENROL_SUBLINE"))
    expect(text).toContain(canvas("ENROL_MANUAL_LABEL"))
    expect(text).toContain("JBSW Y3DP EHPK 3PXP")
    expect(text).toContain(canvas("ENROL_CODE_LABEL"))
    expect(text).toContain(canvas("ENROL_VERIFY_BUTTON"))
    // Not yet: the codes come only after the code is confirmed.
    expect(text).not.toContain(canvas("RECOVERY_TITLE"))
    expect(mocks.replace).not.toHaveBeenCalled()
  })

  it("sends a reset on an enrolled account to sign in, with no enrolment", async () => {
    mocks.post.mockResolvedValueOnce({
      message:
        "Your password is set. Every other session on this account has been signed out.",
    })

    const result = await setPasswordAndStartEnrolment({
      token: "reset-tok",
      password: "correct horse",
      passwordConfirmation: "correct horse",
    })

    expect(result).toEqual({ next: "signin" })
    expect(mocks.post).toHaveBeenCalledTimes(1)
  })

  it("does not walk into enrolment on a flag with no token", async () => {
    mocks.post.mockResolvedValueOnce({ mfaEnrolmentRequired: true })

    await expect(
      setPasswordAndStartEnrolment({
        token: "t",
        password: "correct horse",
        passwordConfirmation: "correct horse",
      })
    ).resolves.toEqual({ next: "signin" })
    expect(mocks.post).toHaveBeenCalledTimes(1)
  })

  it("keeps the API's refusal when enrolment cannot begin", async () => {
    mocks.post
      .mockResolvedValueOnce({
        mfaEnrolmentRequired: true,
        enrolmentToken: "enrol-tok-1",
      })
      .mockRejectedValueOnce(
        refusal(
          401,
          "That enrolment is no longer valid. Sign in again to start it.",
          "MFA_ENROLMENT_TOKEN_INVALID"
        )
      )

    const result = await setPasswordAndStartEnrolment({
      token: "t",
      password: "correct horse",
      passwordConfirmation: "correct horse",
    })

    expect(result).toEqual({
      next: "enrol",
      enrolmentToken: "enrol-tok-1",
      enrolment: null,
      error: "That enrolment is no longer valid. Sign in again to start it.",
    })
  })

  it("lets a link refusal reach the form's own error", async () => {
    mocks.post.mockRejectedValueOnce(refusal(422, "This link has expired."))

    await expect(
      setPasswordAndStartEnrolment({
        token: "t",
        password: "correct horse",
        passwordConfirmation: "correct horse",
      })
    ).rejects.toMatchObject({ status: 422 })
  })
})

describe("confirming the code", () => {
  it("posts the TOTP with the enrolment token, and no bearer", async () => {
    mocks.post.mockResolvedValueOnce(CONFIRMATION).mockResolvedValueOnce({})
    mocks.signIn.mockResolvedValueOnce({ ok: true, error: null })

    await verifyPlatformEnrolment({
      enrolmentToken: "enrol-tok-1",
      code: "123456",
      password: "correct horse",
    })

    const [url, body, options] = mocks.post.mock.calls[0]
    expect(url).toBe("/platform/mfa/enrol/confirm")
    expect(body).toEqual({ enrolmentToken: "enrol-tok-1", code: "123456" })
    expect(options).not.toHaveProperty("access_token")
    expect(options).toMatchObject({ skipAuthRefresh: true })
  })

  it("hands back the ten codes and signs the console in with the code just proved", async () => {
    mocks.post.mockResolvedValueOnce(CONFIRMATION).mockResolvedValueOnce({})
    mocks.signIn.mockResolvedValueOnce({ ok: true, error: null })

    const result = await verifyPlatformEnrolment({
      enrolmentToken: "enrol-tok-1",
      code: "123456",
      password: "correct horse",
    })

    expect(result).toEqual({
      ok: true,
      recoveryCodes: TEN_CODES,
      sessionOpened: true,
    })
    expect(mocks.signIn).toHaveBeenCalledWith("platform-credentials", {
      identifier: "a.staff@qhub.io",
      password: "correct horse",
      mfaCode: "123456",
      redirect: false,
    })
  })

  it("ends the confirm's own pair before signing in", async () => {
    const order: string[] = []
    mocks.post.mockImplementation(async (url: string) => {
      order.push(url)
      return url === "/platform/mfa/enrol/confirm" ? CONFIRMATION : {}
    })
    mocks.signIn.mockImplementation(async () => {
      order.push("signIn")
      return { ok: true, error: null }
    })

    await verifyPlatformEnrolment({
      enrolmentToken: "enrol-tok-1",
      code: "123456",
      password: "correct horse",
    })

    expect(order).toEqual([
      "/platform/mfa/enrol/confirm",
      "/platform/auth/logout",
      "signIn",
    ])
    expect(mocks.post).toHaveBeenCalledWith(
      "/platform/auth/logout",
      {},
      {
        headers: { Authorization: "Bearer access-from-confirm" },
        skipAuthRefresh: true,
      }
    )
  })

  it("still signs in when ending that pair fails", async () => {
    mocks.post
      .mockResolvedValueOnce(CONFIRMATION)
      .mockRejectedValueOnce(refusal(500, "Server error"))
    mocks.signIn.mockResolvedValueOnce({ ok: true, error: null })

    const result = await verifyPlatformEnrolment({
      enrolmentToken: "enrol-tok-1",
      code: "123456",
      password: "correct horse",
    })

    expect(mocks.signIn).toHaveBeenCalledTimes(1)
    expect(result).toMatchObject({ ok: true, sessionOpened: true })
  })

  it("still shows the codes when no session came of it", async () => {
    mocks.post.mockResolvedValueOnce(CONFIRMATION).mockResolvedValueOnce({})
    mocks.signIn.mockResolvedValueOnce({ ok: false, error: "MFA_REQUIRED" })

    await expect(
      verifyPlatformEnrolment({
        enrolmentToken: "enrol-tok-1",
        code: "123456",
        password: "correct horse",
      })
    ).resolves.toEqual({
      ok: true,
      recoveryCodes: TEN_CODES,
      sessionOpened: false,
    })
  })

  it("keeps the token open on a wrong code, and opens nothing", async () => {
    mocks.post.mockRejectedValueOnce(
      refusal(
        422,
        "That code is not right. Check your authenticator and try the next one."
      )
    )

    const result = await verifyPlatformEnrolment({
      enrolmentToken: "enrol-tok-1",
      code: "000000",
      password: "correct horse",
    })

    expect(result).toEqual({
      ok: false,
      retry: true,
      error:
        "That code is not right. Check your authenticator and try the next one.",
    })
    expect(mocks.signIn).not.toHaveBeenCalled()
    expect(mocks.post).toHaveBeenCalledTimes(1)
  })

  it("ends the walk on a refused enrolment token", async () => {
    mocks.post.mockRejectedValueOnce(
      refusal(
        401,
        "That enrolment is no longer valid. Sign in again to start it.",
        "MFA_ENROLMENT_TOKEN_INVALID"
      )
    )

    await expect(
      verifyPlatformEnrolment({
        enrolmentToken: "spent",
        code: "123456",
        password: "correct horse",
      })
    ).resolves.toEqual({
      ok: false,
      retry: false,
      error: "That enrolment is no longer valid. Sign in again to start it.",
    })
    expect(mocks.signIn).not.toHaveBeenCalled()
  })

  it("falls back to the API's enrolment refusal when a failure has no words", async () => {
    mocks.post.mockRejectedValueOnce(new Error("Network Error"))

    await expect(
      verifyPlatformEnrolment({
        enrolmentToken: "enrol-tok-1",
        code: "123456",
        password: "correct horse",
      })
    ).resolves.toEqual({
      ok: false,
      retry: false,
      error: PLATFORM_ENROLMENT_REFUSED,
    })
  })
})

describe("the enrolment step", () => {
  const step = (
    overrides: Partial<Parameters<typeof EnrolAuthenticatorStep>[0]>
  ) =>
    render(
      createElement(EnrolAuthenticatorStep, {
        enrolment: ENROLMENT,
        qrImage: "data:image/png;base64,QR",
        code: "",
        onCodeChange: () => undefined,
        onVerify: () => undefined,
        canVerify: false,
        error: null,
        onBackToSignin: null,
        ...overrides,
      })
    )

  it("draws the QR in the 104px box and the secret beside it", () => {
    const html = step({})

    expect(html).toContain('src="data:image/png;base64,QR"')
    expect(html).toContain("width:104px;height:104px")
    expect(textOf(html)).toContain("JBSW Y3DP EHPK 3PXP")
    expect(html).toContain('placeholder="000000"')
  })

  it("holds the verify button until the code is whole", () => {
    expect(step({ canVerify: false })).toMatch(/<button[^>]*disabled=""/)
    expect(step({ canVerify: true })).not.toMatch(/<button[^>]*disabled=""/)
  })

  it("offers the way back to sign in only once the enrolment has ended", () => {
    expect(textOf(step({}))).not.toContain("Back to sign in")
    expect(
      textOf(
        step({
          error: PLATFORM_ENROLMENT_REFUSED,
          onBackToSignin: () => undefined,
        })
      )
    ).toContain("← Back to sign in")
  })

  it("keeps the code to six digits", () => {
    expect(enrolmentCodeInput("12a 34-5678")).toBe("123456")
    expect(enrolmentCodeComplete("12345")).toBe(false)
    expect(enrolmentCodeComplete("123456")).toBe(true)
  })
})

describe("the recovery codes", () => {
  it("shows all ten once, with the warning and the acknowledgement", () => {
    const html = render(
      createElement(RecoveryCodesStep, {
        codes: TEN_CODES,
        onDone: () => undefined,
      })
    )
    const text = textOf(html)

    for (const code of TEN_CODES) expect(text).toContain(code)
    expect(text).toContain(canvas("RECOVERY_TITLE"))
    /* §G6's sentence, not the canvas's withdrawn warning. */
    expect(text).toContain(PLATFORM_RECOVERY_WARNING)
    expect(text).not.toContain(canvas("WITHDRAWN_RECOVERY_WARNING"))
    expect(text).toContain(canvas("RECOVERY_DONE_BUTTON"))
    expect(mocks.replace).not.toHaveBeenCalled()
  })

  it("opens the console past them, or its sign-in when no session opened", () => {
    expect(platformConsoleDestination(true)).toBe("/platform")
    expect(platformConsoleDestination(false)).toBe("/platform/signin")
  })
})

describe("which face the card shows", () => {
  const INVITE_ANSWER = {
    message: "Your password is set.",
    mfaEnrolmentRequired: true,
    enrolmentToken: "enrol-tok-1",
  }

  it("shows the form until the password is set", () => {
    expect(setPasswordCardStage(null)).toBe("form")
    expect(isEnrolmentHandoff(null)).toBe(false)
  })

  it("walks into enrolment when the server's answer asks for it", async () => {
    mocks.post
      .mockResolvedValueOnce(INVITE_ANSWER)
      .mockResolvedValueOnce({ data: ENROLMENT })

    const done = await setPasswordAndStartEnrolment({
      token: "link-tok",
      password: "correct horse",
      passwordConfirmation: "correct horse",
    })

    expect(setPasswordCardStage(done)).toBe("enrol")
    expect(isEnrolmentHandoff(done)).toBe(true)
  })

  it("still shows the enrolment card when enrolment could not begin", () => {
    // Its error and the way back to sign in live on that card.
    const done = {
      next: "enrol" as const,
      enrolmentToken: "enrol-tok-1",
      enrolment: null,
      error: PLATFORM_ENROLMENT_REFUSED,
    }

    expect(setPasswordCardStage(done)).toBe("enrol")
  })

  it("sends an answer with no enrolment to the password-set card", async () => {
    mocks.post.mockResolvedValueOnce({
      message:
        "Your password is set. Every other session on this account has been signed out.",
    })

    const done = await setPasswordAndStartEnrolment({
      token: "reset-tok",
      password: "correct horse",
      passwordConfirmation: "correct horse",
    })

    expect(setPasswordCardStage(done)).toBe("set")
    expect(isEnrolmentHandoff(done)).toBe(false)
  })
})

describe("the enrolment walk's steps", () => {
  const OPEN = { stage: "enrol" as const, ended: false, error: null }

  it("opens on a begun enrolment", () => {
    expect(
      enrolmentStepFromStart({ enrolment: ENROLMENT, error: null })
    ).toEqual(OPEN)
  })

  it("starts ended, with the refusal, when enrolment could not begin", () => {
    expect(
      enrolmentStepFromStart({
        enrolment: null,
        error: PLATFORM_ENROLMENT_REFUSED,
      })
    ).toEqual({
      stage: "enrol",
      ended: true,
      error: PLATFORM_ENROLMENT_REFUSED,
    })
  })

  it("moves to the recovery codes on a confirmed code, and goes nowhere", async () => {
    mocks.post.mockResolvedValueOnce(CONFIRMATION).mockResolvedValueOnce({})
    mocks.signIn.mockResolvedValueOnce({ ok: true, error: null })

    const step = enrolmentAfterVerify(
      await verifyPlatformEnrolment({
        enrolmentToken: "enrol-tok-1",
        code: "123456",
        password: "correct horse",
      })
    )

    // Exactly the codes and whether a session opened: no destination rides
    // on it, so the page cannot leave before the codes are acknowledged.
    expect(step).toEqual({
      stage: "codes",
      recoveryCodes: TEN_CODES,
      sessionOpened: true,
    })
    expect(mocks.replace).not.toHaveBeenCalled()
    expect(mocks.refresh).not.toHaveBeenCalled()
  })

  it("keeps the step open, with the refusal, after a wrong code", () => {
    expect(
      enrolmentAfterVerify({
        ok: false,
        retry: true,
        error: "That code is not right.",
      })
    ).toEqual({
      stage: "enrol",
      ended: false,
      error: "That code is not right.",
    })
  })

  it("ends the step on a refusal that is not a wrong code", () => {
    expect(
      enrolmentAfterVerify({
        ok: false,
        retry: false,
        error: PLATFORM_ENROLMENT_REFUSED,
      })
    ).toEqual({
      stage: "enrol",
      ended: true,
      error: PLATFORM_ENROLMENT_REFUSED,
    })
  })

  it("sends the code only when whole, open, and nothing is in flight", () => {
    expect(enrolmentCanVerify(OPEN, "123456", false)).toBe(true)
    expect(enrolmentCanVerify(OPEN, "12345", false)).toBe(false)
    expect(enrolmentCanVerify(OPEN, "123456", true)).toBe(false)
    expect(enrolmentCanVerify({ ...OPEN, ended: true }, "123456", false)).toBe(
      false
    )
    expect(
      enrolmentCanVerify(
        { stage: "codes", recoveryCodes: TEN_CODES, sessionOpened: true },
        "123456",
        false
      )
    ).toBe(false)
  })
})

describe("acknowledging the recovery codes", () => {
  const router = () => ({ replace: vi.fn(), refresh: vi.fn() })

  it("opens the console when a session opened", () => {
    const r = router()

    acknowledgeRecoveryCodes(r, true)

    expect(r.replace).toHaveBeenCalledTimes(1)
    expect(r.replace).toHaveBeenCalledWith("/platform")
    expect(r.refresh).toHaveBeenCalledTimes(1)
  })

  it("goes to the console's sign-in when none did", () => {
    const r = router()

    acknowledgeRecoveryCodes(r, false)

    expect(r.replace).toHaveBeenCalledTimes(1)
    expect(r.replace).toHaveBeenCalledWith("/platform/signin")
    expect(r.refresh).not.toHaveBeenCalled()
  })
})
