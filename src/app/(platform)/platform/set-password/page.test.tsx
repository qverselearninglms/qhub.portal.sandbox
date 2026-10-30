// @vitest-environment happy-dom
import { act, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  post: vi.fn(),
  signIn: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
  search: { params: new URLSearchParams() },
}))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { post: mocks.post, get: vi.fn(), setRefreshHandler: vi.fn() },
}))

vi.mock("next-auth/react", () => ({ signIn: mocks.signIn }))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mocks.replace, refresh: mocks.refresh }),
  useSearchParams: () => mocks.search.params,
}))

import PlatformSetPasswordPage from "@/app/(platform)/platform/set-password/page"
import {
  PLATFORM_ENROL_CODE_LABEL,
  PLATFORM_ENROL_MANUAL_LABEL,
  PLATFORM_ENROL_NEXT_LINE,
  PLATFORM_ENROL_SUBLINE,
  PLATFORM_ENROL_TITLE,
  PLATFORM_ENROL_VERIFY_BUTTON,
  PLATFORM_INVITE_BUTTON,
  PLATFORM_INVITE_SUBLINE,
  PLATFORM_MFA_CODE_NAME,
  PLATFORM_RESET_BUTTON,
  PLATFORM_RESET_SUBLINE,
  PLATFORM_RESET_TITLE,
  PLATFORM_WELCOME_TITLE,
} from "@/lib/auth/platformSetPassword"

/**
 * /platform/set-password, mounted.
 *
 * page.test.ts proves this card's words by serialising it, and its walk by
 * calling the lib/auth functions the card calls. Neither answers whether the
 * card mounts: the page wraps its body in a <Suspense>, reads the query
 * string, and swaps its whole face on the answer to a POST. Serialised markup
 * would look identical whether or not any of that survives a real render. So
 * this suite mounts it, fills it in, and walks it into the enrolment step by
 * pressing the button that is drawn to do that.
 *
 * The focus ring is checked on the mounted fields rather than by reading the
 * source for the word `outline`: the ruled ring — "2px accent outline, 2px
 * offset" (bundle 65 ruling #8, README:1418-1419) — is a platform-tokens.css
 * rule, and an inline outline of any value beats it outright.
 */

/**
 * React only lets act() drive a render when the environment says it may, and
 * globalThis carries no declaration for that flag — so it is reached through a
 * narrow cast rather than by augmenting the global type from a test file.
 */
const actEnv = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }

let host: HTMLElement
let root: ReturnType<typeof createRoot>

const mount = async (element: ReactElement) => {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => {
    root.render(element)
  })
  return host
}

/** The innermost element whose own trimmed text is exactly `text`. */
const byText = (text: string): HTMLElement | null =>
  Array.from(host.querySelectorAll<HTMLElement>("*")).findLast(
    (el) => el.textContent?.trim() === text
  ) ?? null

const click = async (el: HTMLElement | null) => {
  expect(el).not.toBeNull()
  await act(async () => {
    el?.click()
  })
}

/**
 * Flushes pending work until `until` holds, or gives up after `turns`.
 *
 * A microtask flush is not always enough: the QR on the enrolment step is
 * drawn from the otpauth URI inside an effect, and lands a full turn after
 * the step mounts. Looping on the condition rather than sleeping a fixed
 * number of turns keeps the wait honest — it fails by the assertion that
 * follows, not by a timeout that moves with the machine.
 */
const settle = async (until: () => boolean, turns = 20) => {
  for (let turn = 0; turn < turns && !until(); turn += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

/**
 * Types through the DOM's own value setter, not the element's.
 *
 * React patches `value` on a mounted input to track what it last rendered, so
 * a plain `el.value = x` moves that tracker too and the change looks, to
 * React, like nothing at all. The prototype setter leaves the tracker stale,
 * which is what a real keystroke does.
 */
const typeInto = async (label: string, value: string) => {
  const el = host.querySelector<HTMLInputElement>(
    `input[aria-label="${label}"]`
  )
  expect(el).not.toBeNull()

  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value"
  )!.set!

  await act(async () => {
    setter.call(el, value)
    el?.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

const link = (purpose?: string) => {
  mocks.search.params = new URLSearchParams(
    purpose === undefined ? "token=t-1" : `token=t-1&purpose=${purpose}`
  )
}

beforeEach(() => {
  actEnv.IS_REACT_ACT_ENVIRONMENT = true
  mocks.post.mockReset()
  mocks.signIn.mockReset()
  mocks.replace.mockReset()
  link()
})

afterEach(async () => {
  await act(async () => {
    root.unmount()
  })
  host.remove()
})

describe("the set-password card, mounted in a document", () => {
  it("draws the invitation's words and the line about what follows", async () => {
    await mount(<PlatformSetPasswordPage />)

    expect(byText(PLATFORM_WELCOME_TITLE)).not.toBeNull()
    expect(byText(PLATFORM_INVITE_SUBLINE)).not.toBeNull()
    expect(byText("CHOOSE A PASSWORD")).not.toBeNull()
    expect(byText("CONFIRM PASSWORD")).not.toBeNull()
    expect(byText(PLATFORM_ENROL_NEXT_LINE)).not.toBeNull()
    expect(byText(PLATFORM_INVITE_BUTTON)).not.toBeNull()
  })

  it("keeps the activation line off a reset (bundle 62 ruling 11)", async () => {
    link("RESET")
    await mount(<PlatformSetPasswordPage />)

    expect(byText(PLATFORM_RESET_TITLE)).not.toBeNull()
    expect(byText(PLATFORM_RESET_SUBLINE)).not.toBeNull()
    expect(byText(PLATFORM_RESET_BUTTON)).not.toBeNull()
    // Absence in a tree that is really on screen, not absence in a file.
    expect(host.textContent).not.toContain(PLATFORM_ENROL_NEXT_LINE)
    expect(host.textContent).not.toContain(PLATFORM_WELCOME_TITLE)
  })

  it("leaves the focus ring to the stylesheet on both password fields", async () => {
    await mount(<PlatformSetPasswordPage />)

    const inputs = Array.from(host.querySelectorAll("input"))
    expect(inputs).toHaveLength(2)

    for (const input of inputs) {
      expect(input.style.outline).toBe("")
      expect(input.style.outlineWidth).toBe("")
      expect(input.style.outlineOffset).toBe("")
    }
  })

  it("refuses two passwords that differ without asking the API", async () => {
    await mount(<PlatformSetPasswordPage />)

    await typeInto("Choose a password", "correct-horse")
    await typeInto("Confirm password", "correct-hoarse")
    await click(byText(PLATFORM_INVITE_BUTTON))

    expect(byText("Those two passwords do not match.")).not.toBeNull()
    expect(mocks.post).not.toHaveBeenCalled()
  })

  it("walks into the drawn enrolment step when the API owes one (D15a)", async () => {
    mocks.post
      .mockResolvedValueOnce({
        mfaEnrolmentRequired: true,
        enrolmentToken: "enrol-1",
      })
      // The begin call answers in an envelope: startPlatformEnrolment reads
      // response.data (lib/auth/platformSetPassword.ts:232-243). Unwrapped,
      // `enrolment` lands undefined and the step draws its chrome with
      // nothing in it — which is the very failure this suite exists to
      // catch. Same shape as page.test.ts:282.
      .mockResolvedValueOnce({
        data: {
          secret: "JBSWY3DPEHPK3PXP",
          manualEntry: "JBSW Y3DP EHPK 3PXP",
          uri: "otpauth://totp/QHub:a.staff%40qhub.io?secret=JBSWY3DPEHPK3PXP&issuer=QHub",
        },
      })

    await mount(<PlatformSetPasswordPage />)

    await typeInto("Choose a password", "correct-horse")
    await typeInto("Confirm password", "correct-horse")
    await click(byText(PLATFORM_INVITE_BUTTON))

    expect(byText(PLATFORM_ENROL_TITLE)).not.toBeNull()
    expect(byText(PLATFORM_ENROL_SUBLINE)).not.toBeNull()
    expect(byText(PLATFORM_ENROL_MANUAL_LABEL)).not.toBeNull()
    expect(byText(PLATFORM_ENROL_CODE_LABEL)).not.toBeNull()
    expect(byText(PLATFORM_ENROL_VERIFY_BUTTON)).not.toBeNull()
    /*
      B144 §G6's last clause — the box is NAMED, and the instruction is the
      label above it. This box used to announce that label, which §G6 has
      just turned into a whole sentence ending in a full stop: a screen
      reader would have read the instruction where the other three console
      MFA boxes say what the box IS. Both halves are asserted, because a box
      with no name at all would satisfy the absence on its own.
    */
    expect(
      host.querySelector(`input[aria-label="${PLATFORM_MFA_CODE_NAME}"]`)
    ).not.toBeNull()
    expect(
      host.querySelector(`input[aria-label="${PLATFORM_ENROL_CODE_LABEL}"]`)
    ).toBeNull()
    // The one content-bearing part of the step: everything above it is
    // static chrome, which draws whether or not the payload ever arrived.
    expect(byText("JBSW Y3DP EHPK 3PXP")).not.toBeNull()
    const qrSelector = 'img[alt="Scan this with your authenticator app"]'
    await settle(() => host.querySelector(qrSelector) !== null)
    const qr = host.querySelector<HTMLImageElement>(qrSelector)
    expect(qr).not.toBeNull()
    // Drawn in this browser from the URI that arrived, not fetched: the
    // secret never leaves the page to become an image somewhere else.
    expect(qr?.getAttribute("src")).toMatch(/^data:image\/png;base64,/)
    // The card that walked here is gone, not stacked under the step.
    expect(host.textContent).not.toContain(PLATFORM_INVITE_BUTTON)
  })
})
