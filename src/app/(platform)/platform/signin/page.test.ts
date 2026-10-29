import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  post: vi.fn(),
  signIn: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
}))

// backendAuth registers its refresh handler on the client when it loads.
vi.mock("@/lib/clients/apiClient", () => ({
  default: { post: mocks.post, get: vi.fn(), setRefreshHandler: vi.fn() },
}))

vi.mock("next-auth/react", () => ({ signIn: mocks.signIn }))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mocks.replace, refresh: mocks.refresh }),
}))

import { PlatformEnrolment } from "@/app/(platform)/platform/set-password/PlatformEnrolment"
import { FirstSignInCard } from "@/app/(platform)/platform/signin/FirstSignInCard"
import PlatformSigninPage from "@/app/(platform)/platform/signin/page"
import { platformSigninNext } from "@/lib/auth/platformAuth"
import {
  PLATFORM_ENROL_MANUAL_LABEL,
  PLATFORM_ENROL_SUBLINE,
  PLATFORM_ENROL_SUBLINE_SIGNIN,
  PLATFORM_ENROL_TITLE,
  PLATFORM_ENROL_VERIFY_BUTTON,
  startPlatformEnrolment,
} from "@/lib/auth/platformSetPassword"

/**
 * The console sign-in card: the first-run card's drawn words and its sent
 * state, the Qverse lockup and footer, and a sign-in answered with an
 * enrolment requirement walking into the drawn enrolment step.
 *
 * This suite runs in node with no DOM (vitest.config.ts), so what the card
 * draws is proved on rendered markup: the page as it first loads, and the
 * first-run card and the enrolment step it hands to, each in the state under
 * test. Where a sign-in's answer leads is lib/auth's platformSigninNext,
 * proved in platformAuth.test.ts; the page only applies it.
 *
 * The strings below were extracted by script from the handoff (Marketing
 * Intelligence.dc.html and README.md, bundle 43, lines named beside each),
 * so a retyped string that merely looks the same fails here.
 */

const CANVAS = {
  // MI43:72, the lockup file
  LOCKUP_FILE: [
    0x71, 0x76, 0x65, 0x72, 0x73, 0x65, 0x2d, 0x6c, 0x6f, 0x63, 0x6b, 0x75,
    0x70, 0x2d, 0x63, 0x6f, 0x6c, 0x6f, 0x72, 0x2d, 0x77, 0x68, 0x69, 0x74,
    0x65, 0x2e, 0x67, 0x69, 0x66,
  ],
  // MI43:72
  LOCKUP_ALT: [
    0x51, 0x76, 0x65, 0x72, 0x73, 0x65, 0x20, 0x54, 0x65, 0x63, 0x68, 0x6e,
    0x6f, 0x6c, 0x6f, 0x67, 0x69, 0x65, 0x73,
  ],
  // MI43:78
  SENT_SIXTY_MINUTES: [
    0x49, 0x66, 0x20, 0x74, 0x68, 0x61, 0x74, 0x20, 0x61, 0x64, 0x64, 0x72,
    0x65, 0x73, 0x73, 0x20, 0x62, 0x65, 0x6c, 0x6f, 0x6e, 0x67, 0x73, 0x20,
    0x74, 0x6f, 0x20, 0x61, 0x20, 0x51, 0x48, 0x75, 0x62, 0x20, 0x61, 0x63,
    0x63, 0x6f, 0x75, 0x6e, 0x74, 0x2c, 0x20, 0x61, 0x20, 0x72, 0x65, 0x73,
    0x65, 0x74, 0x20, 0x6c, 0x69, 0x6e, 0x6b, 0x20, 0x69, 0x73, 0x20, 0x6f,
    0x6e, 0x20, 0x69, 0x74, 0x73, 0x20, 0x77, 0x61, 0x79, 0x2e, 0x20, 0x49,
    0x74, 0x20, 0x65, 0x78, 0x70, 0x69, 0x72, 0x65, 0x73, 0x20, 0x69, 0x6e,
    0x20, 0x36, 0x30, 0x20, 0x6d, 0x69, 0x6e, 0x75, 0x74, 0x65, 0x73, 0x20,
    0x61, 0x6e, 0x64, 0x20, 0x77, 0x6f, 0x72, 0x6b, 0x73, 0x20, 0x6f, 0x6e,
    0x63, 0x65, 0x2e, 0x20, 0x4e, 0x6f, 0x74, 0x68, 0x69, 0x6e, 0x67, 0x20,
    0x69, 0x73, 0x20, 0x72, 0x65, 0x76, 0x65, 0x61, 0x6c, 0x65, 0x64, 0x20,
    0x61, 0x62, 0x6f, 0x75, 0x74, 0x20, 0x77, 0x68, 0x65, 0x74, 0x68, 0x65,
    0x72, 0x20, 0x74, 0x68, 0x65, 0x20, 0x61, 0x63, 0x63, 0x6f, 0x75, 0x6e,
    0x74, 0x20, 0x65, 0x78, 0x69, 0x73, 0x74, 0x73, 0x2e,
  ],
  // MI43:93
  WELCOME_TITLE: [
    0x57, 0x65, 0x6c, 0x63, 0x6f, 0x6d, 0x65, 0x20, 0x74, 0x6f, 0x20, 0x51,
    0x48, 0x75, 0x62,
  ],
  // MI43:95
  CANVAS_SENT_24_HOURS: [
    0x49, 0x66, 0x20, 0x74, 0x68, 0x61, 0x74, 0x20, 0x61, 0x64, 0x64, 0x72,
    0x65, 0x73, 0x73, 0x20, 0x77, 0x61, 0x73, 0x20, 0x69, 0x6e, 0x76, 0x69,
    0x74, 0x65, 0x64, 0x2c, 0x20, 0x61, 0x20, 0x73, 0x69, 0x6e, 0x67, 0x6c,
    0x65, 0x2d, 0x75, 0x73, 0x65, 0x20, 0x73, 0x65, 0x74, 0x2d, 0x70, 0x61,
    0x73, 0x73, 0x77, 0x6f, 0x72, 0x64, 0x20, 0x6c, 0x69, 0x6e, 0x6b, 0x20,
    0x69, 0x73, 0x20, 0x6f, 0x6e, 0x20, 0x69, 0x74, 0x73, 0x20, 0x77, 0x61,
    0x79, 0x2e, 0x20, 0x54, 0x68, 0x65, 0x20, 0x70, 0x61, 0x73, 0x73, 0x77,
    0x6f, 0x72, 0x64, 0x20, 0x69, 0x73, 0x20, 0x73, 0x65, 0x74, 0x20, 0x6f,
    0x6e, 0x20, 0x74, 0x68, 0x65, 0x20, 0x70, 0x61, 0x67, 0x65, 0x20, 0x74,
    0x68, 0x65, 0x20, 0x6c, 0x69, 0x6e, 0x6b, 0x20, 0x6f, 0x70, 0x65, 0x6e,
    0x73, 0x20, 0x2014, 0x20, 0x6e, 0x65, 0x76, 0x65, 0x72, 0x20, 0x68, 0x65,
    0x72, 0x65, 0x2c, 0x20, 0x77, 0x68, 0x65, 0x72, 0x65, 0x20, 0x61, 0x6e,
    0x79, 0x6f, 0x6e, 0x65, 0x20, 0x63, 0x6f, 0x75, 0x6c, 0x64, 0x20, 0x74,
    0x79, 0x70, 0x65, 0x20, 0x61, 0x6e, 0x20, 0x61, 0x64, 0x64, 0x72, 0x65,
    0x73, 0x73, 0x2e, 0x20, 0x54, 0x68, 0x65, 0x20, 0x6c, 0x69, 0x6e, 0x6b,
    0x20, 0x77, 0x6f, 0x72, 0x6b, 0x73, 0x20, 0x6f, 0x6e, 0x63, 0x65, 0x20,
    0x61, 0x6e, 0x64, 0x20, 0x65, 0x78, 0x70, 0x69, 0x72, 0x65, 0x73, 0x20,
    0x69, 0x6e, 0x20, 0x32, 0x34, 0x20, 0x68, 0x6f, 0x75, 0x72, 0x73, 0x2e,
  ],
  // MI43:97
  BACK_TO_SIGNIN: [
    0x2190, 0x20, 0x42, 0x61, 0x63, 0x6b, 0x20, 0x74, 0x6f, 0x20, 0x73, 0x69,
    0x67, 0x6e, 0x20, 0x69, 0x6e,
  ],
  // MI43:100
  FIRST_RUN_SUBLINE: [
    0x46, 0x69, 0x72, 0x73, 0x74, 0x20, 0x73, 0x69, 0x67, 0x6e, 0x2d, 0x69,
    0x6e, 0x20, 0x2014, 0x20, 0x74, 0x65, 0x6c, 0x6c, 0x20, 0x75, 0x73, 0x20,
    0x74, 0x68, 0x65, 0x20, 0x69, 0x6e, 0x76, 0x69, 0x74, 0x65, 0x64, 0x20,
    0x61, 0x64, 0x64, 0x72, 0x65, 0x73, 0x73, 0x20, 0x61, 0x6e, 0x64, 0x20,
    0x77, 0x65, 0x20, 0x73, 0x65, 0x6e, 0x64, 0x20, 0x61, 0x20, 0x73, 0x69,
    0x6e, 0x67, 0x6c, 0x65, 0x2d, 0x75, 0x73, 0x65, 0x20, 0x6c, 0x69, 0x6e,
    0x6b, 0x20, 0x77, 0x68, 0x65, 0x72, 0x65, 0x20, 0x79, 0x6f, 0x75, 0x20,
    0x73, 0x65, 0x74, 0x20, 0x79, 0x6f, 0x75, 0x72, 0x20, 0x70, 0x61, 0x73,
    0x73, 0x77, 0x6f, 0x72, 0x64, 0x2e,
  ],
  // MI43:101
  INVITED_EMAIL_LABEL: [
    0x49, 0x4e, 0x56, 0x49, 0x54, 0x45, 0x44, 0x20, 0x45, 0x4d, 0x41, 0x49,
    0x4c,
  ],
  // MI43:104
  EMAIL_INVALID: [
    0x54, 0x68, 0x61, 0x74, 0x20, 0x64, 0x6f, 0x65, 0x73, 0x6e, 0x27, 0x74,
    0x20, 0x6c, 0x6f, 0x6f, 0x6b, 0x20, 0x6c, 0x69, 0x6b, 0x65, 0x20, 0x61,
    0x6e, 0x20, 0x65, 0x6d, 0x61, 0x69, 0x6c, 0x20, 0x61, 0x64, 0x64, 0x72,
    0x65, 0x73, 0x73, 0x2e,
  ],
  // MI43:106
  NON_DISCLOSURE_NOTE: [
    0x54, 0x68, 0x65, 0x20, 0x72, 0x65, 0x73, 0x70, 0x6f, 0x6e, 0x73, 0x65,
    0x20, 0x69, 0x73, 0x20, 0x74, 0x68, 0x65, 0x20, 0x73, 0x61, 0x6d, 0x65,
    0x20, 0x77, 0x68, 0x65, 0x74, 0x68, 0x65, 0x72, 0x20, 0x6f, 0x72, 0x20,
    0x6e, 0x6f, 0x74, 0x20, 0x74, 0x68, 0x65, 0x20, 0x61, 0x64, 0x64, 0x72,
    0x65, 0x73, 0x73, 0x20, 0x69, 0x73, 0x20, 0x69, 0x6e, 0x76, 0x69, 0x74,
    0x65, 0x64, 0x20, 0x2014, 0x20, 0x74, 0x68, 0x69, 0x73, 0x20, 0x73, 0x63,
    0x72, 0x65, 0x65, 0x6e, 0x20, 0x6e, 0x65, 0x76, 0x65, 0x72, 0x20, 0x63,
    0x6f, 0x6e, 0x66, 0x69, 0x72, 0x6d, 0x73, 0x20, 0x77, 0x68, 0x6f, 0x20,
    0x68, 0x61, 0x73, 0x20, 0x61, 0x6e, 0x20, 0x61, 0x63, 0x63, 0x6f, 0x75,
    0x6e, 0x74, 0x2e,
  ],
  // MI43:107
  CANVAS_BUTTON: [
    0x53, 0x65, 0x6e, 0x64, 0x20, 0x73, 0x65, 0x74, 0x2d, 0x70, 0x61, 0x73,
    0x73, 0x77, 0x6f, 0x72, 0x64, 0x20, 0x6c, 0x69, 0x6e, 0x6b,
  ],
  // MI43:181
  FOOTER: [
    0xa9, 0x20, 0x32, 0x30, 0x32, 0x36, 0x20, 0x51, 0x76, 0x65, 0x72, 0x73,
    0x65, 0x20, 0x54, 0x65, 0x63, 0x68, 0x6e, 0x6f, 0x6c, 0x6f, 0x67, 0x69,
    0x65, 0x73, 0x20, 0xb7, 0x20, 0x61, 0x63, 0x63, 0x65, 0x73, 0x73, 0x20,
    0x69, 0x73, 0x20, 0x6c, 0x6f, 0x67, 0x67, 0x65, 0x64, 0x20, 0x74, 0x6f,
    0x20, 0x74, 0x68, 0x65, 0x20, 0x70, 0x6c, 0x61, 0x74, 0x66, 0x6f, 0x72,
    0x6d, 0x20, 0x61, 0x75, 0x64, 0x69, 0x74, 0x20, 0x74, 0x72, 0x61, 0x69,
    0x6c,
  ],
  // README43:891
  SETUP_BUTTON: [
    0x53, 0x65, 0x6e, 0x64, 0x20, 0x6d, 0x79, 0x20, 0x73, 0x65, 0x74, 0x75,
    0x70, 0x20, 0x6c, 0x69, 0x6e, 0x6b,
  ],
}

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

const render = (element: Parameters<typeof renderToStaticMarkup>[0]) =>
  renderToStaticMarkup(element)

const noop = () => undefined

const SRC = path.resolve(process.cwd(), "src")

/** A source file with its comments removed, so only code is scanned. */
const code = (rel: string): string =>
  readFileSync(path.join(SRC, rel), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

const firstRun = (state: { sent?: boolean; invalid?: boolean }) =>
  render(
    createElement(FirstSignInCard, {
      email: "a.staff@qhub.io",
      onEmailChange: noop,
      invalid: state.invalid ?? false,
      sent: state.sent ?? false,
      busy: false,
      onSend: noop,
      onBack: noop,
    })
  )

const BEGUN = {
  secret: "JBSWY3DPEHPK3PXP",
  manualEntry: "JBSW Y3DP EHPK 3PXP",
  uri: "otpauth://totp/QHub:a.staff%40qhub.io?secret=JBSWY3DPEHPK3PXP&issuer=QHub",
}

beforeEach(() => {
  mocks.post.mockReset()
  mocks.signIn.mockReset()
  mocks.replace.mockReset()
  mocks.refresh.mockReset()
})

describe("the sign-in page", () => {
  it("wears the Qverse lockup at 56px above the card, as drawn", () => {
    const html = render(createElement(PlatformSigninPage))
    const lockup = html.match(/<img[^>]*>/)?.[0] ?? ""

    expect(lockup).toContain(`src="/brand/${canvas("LOCKUP_FILE")}"`)
    expect(lockup).toContain(`alt="${canvas("LOCKUP_ALT")}"`)
    expect(lockup).toContain('height="56"')
    expect(html.indexOf(canvas("LOCKUP_FILE"))).toBeLessThan(
      html.indexOf("WORK EMAIL")
    )
    expect(html).not.toContain("<svg")
  })

  it("sets the password label 16px under the email field (MI43:162)", () => {
    const html = render(createElement(PlatformSigninPage))
    const labelOf = (text: string) =>
      html.match(new RegExp(`<div[^>]*>${text}</div>`))?.[0] ?? ""

    expect(labelOf("PASSWORD")).toContain("margin-top:16px")
    // The section above it keeps the wider gap it is drawn with.
    expect(labelOf("WORK EMAIL")).toContain("margin-top:24px")
  })

  it("carries the Qverse footer verbatim", () => {
    expect(textOf(render(createElement(PlatformSigninPage)))).toContain(
      canvas("FOOTER")
    )
  })
})

describe("the first-run card", () => {
  it("lifts the sub-line, the error and the non-disclosure note verbatim", () => {
    const text = textOf(firstRun({ invalid: true }))

    expect(text).toContain(canvas("WELCOME_TITLE"))
    expect(text).toContain(canvas("FIRST_RUN_SUBLINE"))
    expect(text).toContain(canvas("INVITED_EMAIL_LABEL"))
    expect(text).toContain(canvas("EMAIL_INVALID"))
    expect(text).toContain(canvas("NON_DISCLOSURE_NOTE"))
    expect(text).toContain(canvas("BACK_TO_SIGNIN"))
  })

  it("keeps the rulings' button, not the canvas's lagging one (D-09)", () => {
    const text = textOf(firstRun({}))

    expect(text).toContain(canvas("SETUP_BUTTON"))
    expect(text).not.toContain(canvas("CANVAS_BUTTON"))
  })

  it("drops the words the canvas replaced", () => {
    const text = textOf(firstRun({ invalid: true }))

    expect(text).not.toContain("Use the invited email address.")
    expect(text).not.toContain(
      "set your password to activate the account your admin created"
    )
    expect(text).not.toContain("We send a single-use link to that address")
  })

  it("shows the error only when the address did not look like one", () => {
    expect(textOf(firstRun({}))).not.toContain(canvas("EMAIL_INVALID"))
  })

  it("keeps the sent state on the Welcome to QHub card", () => {
    const text = textOf(firstRun({ sent: true }))

    expect(text.startsWith(canvas("WELCOME_TITLE"))).toBe(true)
    expect(text).not.toContain("Reset password")
    // The 60-minute reset link this card sends (D15c, Q1), never the
    // canvas's 24 hours.
    expect(text).toContain(canvas("SENT_SIXTY_MINUTES"))
    expect(text).not.toContain(canvas("CANVAS_SENT_24_HOURS"))
    expect(text).toContain(canvas("BACK_TO_SIGNIN"))
  })

  it("asks nothing more once sent: no field, no button, no refusal", () => {
    const html = firstRun({ sent: true, invalid: true })

    expect(html).not.toContain("<input")
    expect(textOf(html)).not.toContain(canvas("SETUP_BUTTON"))
    expect(textOf(html)).not.toContain(canvas("EMAIL_INVALID"))
    expect(textOf(html)).not.toContain(canvas("NON_DISCLOSURE_NOTE"))
  })
})

describe("a sign-in answered 202 mfaEnrolmentRequired", () => {
  it("routes to the drawn enrolment step, begun on the browser's own token", async () => {
    mocks.post
      .mockResolvedValueOnce({
        mfaEnrolmentRequired: true,
        enrolmentToken: "enrol-token-from-the-api",
      })
      .mockResolvedValueOnce({ data: BEGUN })

    const step = await platformSigninNext(
      { ok: false, error: "MFA_ENROLMENT_REQUIRED" },
      { identifier: "a.staff@qhub.io", password: "Password@123" },
      startPlatformEnrolment
    )

    if (step.next !== "enrol") throw new Error(`went to ${step.next}`)

    const html = render(
      createElement(PlatformEnrolment, {
        enrolmentToken: step.enrolmentToken,
        start: step,
        password: "Password@123",
        onBackToSignin: noop,
      })
    )
    const text = textOf(html)

    expect(text).toContain(PLATFORM_ENROL_TITLE)
    expect(text).toContain(PLATFORM_ENROL_MANUAL_LABEL)
    expect(text).toContain(BEGUN.manualEntry)
    expect(text).toContain(PLATFORM_ENROL_VERIFY_BUTTON)
    // No session was asked for: nothing signed in, nothing navigated.
    expect(mocks.signIn).not.toHaveBeenCalled()
    expect(mocks.replace).not.toHaveBeenCalled()
  })

  /**
   * Nobody set a password on this walk, so the drawn sub-line's opening
   * sentence is false here. No sign-in variant is drawn (README43:1260-1261
   * gives only "staff-card treatments"), so that one sentence is withheld and
   * the rest of the drawn line is carried through unchanged — the rule is to
   * withhold what would be false, not to write a new line.
   */
  const SET_PASSWORD_PREFIX = "Your password is set. "

  it("carries the drawn sub-line with only the password sentence withheld", () => {
    expect(PLATFORM_ENROL_SUBLINE.startsWith(SET_PASSWORD_PREFIX)).toBe(true)
    expect(PLATFORM_ENROL_SUBLINE_SIGNIN).toBe(
      PLATFORM_ENROL_SUBLINE.slice(SET_PASSWORD_PREFIX.length)
    )
  })

  it("hands the enrolment step from=signin, so it says no password was set", () => {
    expect(code("app/(platform)/platform/signin/page.tsx")).toMatch(
      /<PlatformEnrolment\b[^>]*\bfrom="signin"/
    )

    const text = textOf(
      render(
        createElement(PlatformEnrolment, {
          enrolmentToken: "enrol-token-from-the-api",
          start: { enrolment: BEGUN, error: null },
          password: "Password@123",
          onBackToSignin: noop,
          from: "signin",
        })
      )
    )

    expect(text).toContain(PLATFORM_ENROL_SUBLINE_SIGNIN)
    expect(text).not.toContain(SET_PASSWORD_PREFIX.trim())
  })
})

/**
 * B144 §G6's wrong-code sentence, on the step that shows it.
 *
 * READ OFF THE SOURCE, with comments stripped, because the step is
 * unreachable from a static render: it needs `mode === "mfa"` and
 * `error === "plain"`, which only a password attempt against an MFA account
 * produces, and this suite has no DOM to drive one. A test that rendered the
 * page in its default mode would assert nothing and pass.
 *
 * §G6 REPLACED TWO SENTENCES FOR ONE REFUSAL — this step's "Check your
 * authenticator and try the next one." and the Settings hook's "Try the next
 * one." — with one that names the cause both of them missed: an authenticator
 * whose clock has drifted gives a code that is right for the wrong second,
 * and "try the next one" sends the reader round a loop that cannot end.
 */
describe("B144 §G6 — the code step's refusal", () => {
  const code = readFileSync(
    path.resolve(process.cwd(), "src/app/(platform)/platform/signin/page.tsx"),
    "utf8"
  )
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")

  it("shows the shared sentence and composes none of its own", () => {
    expect(code).toContain("{PLATFORM_MFA_CODE_REFUSED}")

    for (const withdrawn of [
      "That code is not right",
      "try the next one",
      "Check your authenticator and",
    ]) {
      expect(code).not.toContain(withdrawn)
    }
  })

  it("names the code box as the canvas names it", () => {
    expect(code).toContain("aria-label={PLATFORM_MFA_CODE_NAME}")
    expect(code).not.toContain('aria-label="Six-digit authenticator code"')
  })
})
