// @vitest-environment happy-dom
import { act, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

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

import PlatformSigninPage from "@/app/(platform)/platform/signin/page"

/**
 * The console sign-in page, mounted.
 *
 * page.test.ts proves what this card draws by serialising it to markup, which
 * is enough for words but cannot answer the two questions that matter once a
 * person is in front of it: does it mount at all in a browser, and does it
 * still hold together after a click. A string can be in the file, the file can
 * throw on mount, and a markup assertion goes green either way. So this suite
 * mounts the page into a real document, types into it, and walks it to another
 * state by clicking the control that is drawn to take it there.
 *
 * The focus ring is checked here rather than by reading the source for the
 * word `outline`: the ruled ring — "2px accent outline, 2px offset" (bundle 65
 * ruling #8, README:1418-1419) — is a platform-tokens.css rule, and an inline
 * outline of any value would beat it outright. What decides that is the
 * mounted element's own inline style, so that is what is asserted.
 */

/** MI43:181 — © and the middle dot as drawn. */
const FOOTER = String.fromCodePoint(
  0xa9,
  0x20,
  0x32,
  0x30,
  0x32,
  0x36,
  0x20,
  0x51,
  0x76,
  0x65,
  0x72,
  0x73,
  0x65,
  0x20,
  0x54,
  0x65,
  0x63,
  0x68,
  0x6e,
  0x6f,
  0x6c,
  0x6f,
  0x67,
  0x69,
  0x65,
  0x73,
  0x20,
  0xb7,
  0x20,
  0x61,
  0x63,
  0x63,
  0x65,
  0x73,
  0x73,
  0x20,
  0x69,
  0x73,
  0x20,
  0x6c,
  0x6f,
  0x67,
  0x67,
  0x65,
  0x64,
  0x20,
  0x74,
  0x6f,
  0x20,
  0x74,
  0x68,
  0x65,
  0x20,
  0x70,
  0x6c,
  0x61,
  0x74,
  0x66,
  0x6f,
  0x72,
  0x6d,
  0x20,
  0x61,
  0x75,
  0x64,
  0x69,
  0x74,
  0x20,
  0x74,
  0x72,
  0x61,
  0x69,
  0x6c
)

/** MI43:78 — the non-disclosing sent state. */
const RESET_SENT =
  "If that address belongs to a QHub account, a reset link is on its way. " +
  "It expires in 60 minutes and works once. Nothing is revealed about " +
  "whether the account exists."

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

/** The one element whose own trimmed text is exactly `text`. */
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
 * Types through the DOM's own value setter, not the element's.
 *
 * React patches `value` on the mounted input to track what it last rendered,
 * so a plain `el.value = x` updates that tracker as well as the field and the
 * change looks, to React, like nothing at all: the state never moves. Going
 * through HTMLInputElement's prototype setter leaves the tracker stale, which
 * is exactly what a real keystroke does.
 */
const typeInto = async (el: HTMLInputElement, value: string) => {
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value"
  )!.set!

  await act(async () => {
    setter.call(el, value)
    el.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

const field = (label: string) =>
  host.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!

beforeEach(() => {
  actEnv.IS_REACT_ACT_ENVIRONMENT = true
  mocks.post.mockReset()
  mocks.signIn.mockReset()
  mocks.replace.mockReset()
  mocks.refresh.mockReset()
})

afterEach(async () => {
  await act(async () => {
    root.unmount()
  })
  host.remove()
})

describe("the sign-in page, mounted in a document", () => {
  it("draws the lockup, both credential fields and the footer", async () => {
    await mount(<PlatformSigninPage />)

    const lockup = host.querySelector("img")!
    expect(lockup.getAttribute("src")).toBe(
      "/brand/qverse-lockup-color-white.gif"
    )
    expect(lockup.getAttribute("alt")).toBe("Qverse Technologies")
    expect(lockup.getAttribute("height")).toBe("56")

    expect(byText("WORK EMAIL")).not.toBeNull()
    expect(byText("PASSWORD")).not.toBeNull()
    expect(field("Work email").placeholder).toBe("you@qhub.io")
    expect(field("Password").type).toBe("password")
    expect(byText(FOOTER)).not.toBeNull()
  })

  it("leaves the focus ring to the stylesheet on every field it mounts", async () => {
    await mount(<PlatformSigninPage />)

    for (const input of Array.from(host.querySelectorAll("input"))) {
      expect(input.style.outline).toBe("")
      expect(input.style.outlineWidth).toBe("")
      expect(input.style.outlineOffset).toBe("")
    }
  })

  it("holds what is typed into the email field", async () => {
    await mount(<PlatformSigninPage />)
    await typeInto(field("Work email"), "a.staff@qhub.io")

    // The controlled value survived a re-render, which is the part markup
    // cannot answer: a serialised card is never typed into.
    expect(field("Work email").value).toBe("a.staff@qhub.io")
  })

  it("walks to the reset card on the drawn link and says nothing when sent", async () => {
    mocks.post.mockResolvedValue({ data: {} })

    await mount(<PlatformSigninPage />)
    await click(byText("Forgot password?"))

    expect(byText("Reset password")).not.toBeNull()

    await typeInto(field("Work email"), "a.staff@qhub.io")
    await click(byText("Send reset link"))

    expect(byText(RESET_SENT)).not.toBeNull()
    // Non-disclosure is the point: nothing on the card can be read as an
    // answer to whether that address is registered.
    expect(host.textContent).not.toContain("Send reset link")
  })
})
