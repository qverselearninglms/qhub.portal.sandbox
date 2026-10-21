// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/**
 * THE BUILDER'S SHELL MOUNTED — S9A.1.
 *
 * The strings and the derivations are asserted without a DOM in
 * registration-form-shell.test.ts. What only a mount shows is what the screen
 * waits on, what it does when a read fails, and that pressing a tab moves the
 * strip rather than the page.
 */
const mocks = vi.hoisted(() => ({
  draft: vi.fn(),
  versions: vi.fn(),
  admits: vi.fn(),
}))

vi.mock("@/modules/registration-form/hooks/use-registration-form", () => ({
  useRegistrationFormDraft: () => mocks.draft(),
  useRegistrationFormVersions: () => mocks.versions(),
  useAdmissionListCount: () => mocks.admits(),
}))

import { RegistrationFormScreen } from "@/modules/registration-form/components/RegistrationFormScreen"

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)

  mocks.draft.mockReturnValue({
    data: {
      draft: { slug: "kasu" },
      palette: [],
      lockedFields: [],
      checklist: [],
    },
    isPending: false,
    isError: false,
  })
  mocks.versions.mockReturnValue({ data: undefined })
  mocks.admits.mockReturnValue({ data: undefined })
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

async function open() {
  await act(async () => {
    root.render(<RegistrationFormScreen />)
  })
}

const tabs = () =>
  Array.from(host.querySelectorAll("button")).filter(
    (b) => b.getAttribute("aria-pressed") !== null
  )

async function press(label: string) {
  const button = tabs().find((b) => b.textContent?.startsWith(label))

  expect(button, `no tab labelled "${label}"`).toBeTruthy()

  await act(async () => button?.click())
}

describe("what the screen waits on", () => {
  /** The canvas's own one-flag gate, and its ellipsis. */
  it("shows the canvas's loading line while the draft is pending", async () => {
    mocks.draft.mockReturnValue({
      data: undefined,
      isPending: true,
      isError: false,
    })
    await open()

    expect(host.textContent).toContain("Loading…")
    expect(tabs()).toHaveLength(0)
  })

  /**
   * THE CANVAS HAS NO ERROR STATE because it reads localStorage, which does
   * not fail. A screen stuck on "Loading…" for ever is the worse answer.
   */
  it("says so when the draft read fails, rather than loading for ever", async () => {
    mocks.draft.mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
    })
    await open()

    expect(host.textContent).toContain(
      "This form could not be loaded. Reload the page to try again."
    )
    expect(host.textContent).not.toContain("Loading…")
  })

  /**
   * IT WAITS ON THE DRAFT AND NOTHING ELSE. The version and count reads feed
   * a chip and a badge; the header is more useful without them than the
   * screen is without a form.
   */
  it("draws the strip before the version and count reads land", async () => {
    await open()

    expect(tabs()).toHaveLength(7)
    expect(host.textContent).toContain("Not published yet")
  })
})

describe("the strip", () => {
  it("draws the seven tabs in order, with Build pressed", async () => {
    await open()

    expect(tabs().map((b) => b.textContent)).toEqual([
      "Build",
      "Branding",
      "Settings",
      "Preview",
      "Admission list",
      "Publish & share",
      "Submissions",
    ])
    expect(tabs()[0]?.getAttribute("aria-pressed")).toBe("true")
  })

  it("moves the pressed tab", async () => {
    await open()
    await press("Settings")

    const pressed = tabs().filter(
      (b) => b.getAttribute("aria-pressed") === "true"
    )

    expect(pressed).toHaveLength(1)
    expect(pressed[0]?.textContent).toBe("Settings")
  })

  /** The two header buttons are the canvas's own shortcuts into two tabs. */
  it("sends the Preview button to the Preview tab", async () => {
    await open()

    const button = Array.from(host.querySelectorAll("button")).find(
      (b) =>
        b.getAttribute("aria-pressed") === null && b.textContent === "Preview"
    ) as HTMLButtonElement

    await act(async () => button.click())

    expect(
      tabs().find((b) => b.getAttribute("aria-pressed") === "true")?.textContent
    ).toBe("Preview")
  })

  it("sends the publish button to the Publish & share tab", async () => {
    await open()

    const button = Array.from(host.querySelectorAll("button")).find(
      (b) => b.textContent === "Publish form"
    ) as HTMLButtonElement

    await act(async () => button.click())

    expect(
      tabs().find((b) => b.getAttribute("aria-pressed") === "true")?.textContent
    ).toBe("Publish & share")
  })

  it("badges the admission list once its count lands", async () => {
    mocks.admits.mockReturnValue({ data: 92 })
    await open()

    expect(
      tabs().find((b) => b.textContent?.startsWith("Admission list"))
        ?.textContent
    ).toBe("Admission list92")
  })

  /** No endpoint counts submissions, so the drawn badge is not drawn. */
  it("leaves Submissions unbadged", async () => {
    mocks.admits.mockReturnValue({ data: 92 })
    await open()

    expect(
      tabs().find((b) => b.textContent?.startsWith("Submissions"))?.textContent
    ).toBe("Submissions")
  })
})

describe("the header", () => {
  it("says a form is not published yet", async () => {
    await open()

    expect(host.textContent).toContain("DRAFT · NOT PUBLISHED")
    expect(host.textContent).toContain(
      "Not published yet · draft saves as you edit"
    )
  })

  it("names the live version and the address", async () => {
    mocks.versions.mockReturnValue({
      data: {
        liveVersion: 3,
        publicUrl: "https://kasu.qhub.qverselearning.org/register",
      },
    })
    await open()

    expect(host.textContent).toContain("V3 LIVE")
    expect(host.textContent).toContain(
      "Live at kasu.qhub.qverselearning.org/register · v3"
    )
    expect(host.textContent).toContain("Publish v4")
  })

  /**
   * THE HOST B93 §8 DROPPED must not reappear. The server emitted it until
   * this phase and the previous canvas printed it, so this is worth pinning
   * at the mount too.
   */
  it("never prints the dropped apply host", async () => {
    mocks.versions.mockReturnValue({
      data: {
        liveVersion: 1,
        publicUrl: "https://kasu.qhub.qverselearning.org/register",
      },
    })
    await open()

    expect(host.textContent).not.toContain("apply.qverselearning.org")
  })

  /**
   * THE EMBEDDED BREADCRUMB AND 24px TITLE ARE NOT LIFTED. They are the
   * console-embedded screen's chrome; this is a portal screen, and the
   * breadcrumb would name a path the registrar never sees.
   */
  it("draws no console breadcrumb", async () => {
    await open()

    expect(host.textContent).not.toContain("Institutions")
    expect(host.textContent).not.toContain("›")
  })
})

describe("the unbuilt tabs", () => {
  /** Named rather than blank: a pressed tab showing nothing reads as broken. */
  it("names the tab that has no body yet", async () => {
    await open()

    expect(host.textContent).toContain("Build is not built yet.")

    await press("Branding")

    expect(host.textContent).toContain("Branding is not built yet.")
  })
})
