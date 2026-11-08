// @vitest-environment happy-dom
import { act, createElement, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  DRAWER_FAILED_FALLBACK,
  DRAWER_SKELETON_BARS,
} from "@/modules/institutions/drawer/drawer-read-state"
import {
  InstitutionDrawerFailure,
  InstitutionDrawerLoading,
  InstitutionDrawerShell,
} from "@/modules/institutions/drawer/InstitutionDrawerStates"

/**
 * The two drawn read states, rendered — B163 §1 and §2.
 *
 * `drawer-read-state.test.ts` proves the rules and the words are BUILT
 * correctly. This proves they reach the screen, which a regex over the source
 * cannot: a component can hold the right string and still throw on mount, and
 * the state that matters most here is the one whose predecessor rendered
 * nothing at all.
 */

let host: HTMLElement
let root: ReturnType<typeof createRoot>

const render = async (element: ReactElement) => {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => {
    root.render(element)
  })
}

afterEach(async () => {
  await act(async () => {
    root?.unmount()
  })
  host?.remove()
  vi.restoreAllMocks()
})

const text = () => host.textContent ?? ""

const button = (label: string) =>
  Array.from(host.querySelectorAll("button")).find(
    (b) => (b.textContent ?? "").trim() === label
  )

const click = async (el: Element | undefined) => {
  expect(el).toBeDefined()
  await act(async () => {
    el!.dispatchEvent(new MouseEvent("click", { bubbles: true }))
  })
}

describe("§1 the loading state", () => {
  it("opens with the skeleton and the named line, never with nothing", async () => {
    await render(
      createElement(InstitutionDrawerLoading, {
        name: "Bayero University Kano",
        onClose: () => {},
      })
    )

    // The whole point: the predecessor returned null here.
    expect(host.innerHTML).not.toBe("")
    expect(text()).toContain("Loading Bayero University Kano…")
  })

  it("draws the eight rail bars, the four tiles and the one card", async () => {
    await render(
      createElement(InstitutionDrawerLoading, {
        name: "Unilag",
        onClose: () => {},
      })
    )

    const muted = Array.from(host.querySelectorAll("div")).filter((d) =>
      (d.getAttribute("style") ?? "").includes("var(--panel)")
    )

    // Eight rail bars plus the header's two, and every one of them hidden
    // from a screen reader — they are shapes, not content.
    expect(muted.length).toBe(DRAWER_SKELETON_BARS.length + 2)
    for (const shape of muted) {
      expect(shape.getAttribute("aria-hidden")).toBe("true")
    }

    const cards = Array.from(host.querySelectorAll("div")).filter((d) =>
      (d.getAttribute("style") ?? "").includes("var(--shadow-card)")
    )

    expect(cards.length).toBe(5)
  })

  it("has no spinner and no timer copy", async () => {
    await render(
      createElement(InstitutionDrawerLoading, {
        name: "Unilag",
        onClose: () => {},
      })
    )

    for (const banned of ["seconds", "Please wait", "spinner", "%"]) {
      expect(text()).not.toContain(banned)
    }
  })

  it("draws the skeleton AND the ruled line when no name is in hand", async () => {
    /*
     * The session-restore path. A hole where the drawer used to be is the
     * bug; this case used to accept a skeleton with the caption missing,
     * which was the shipped answer while B163 §1's premise had a hole in it.
     * B172 §4 gives the wording, so the line is drawn now.
     */
    await render(
      createElement(InstitutionDrawerLoading, { name: null, onClose: () => {} })
    )

    expect(host.innerHTML).not.toBe("")
    expect(text()).toContain("Loading this institution…")
    expect(
      Array.from(host.querySelectorAll("div")).filter((d) =>
        (d.getAttribute("style") ?? "").includes("var(--panel)")
      ).length
    ).toBe(DRAWER_SKELETON_BARS.length + 2)
  })

  it("has a working Close, so the operator is never trapped in the wait", async () => {
    const onClose = vi.fn()

    await render(
      createElement(InstitutionDrawerLoading, { name: "Unilag", onClose })
    )

    await click(button("✕"))

    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe("§2 the failure state", () => {
  const failure = (over: Record<string, unknown> = {}) =>
    createElement(InstitutionDrawerFailure, {
      name: "Bayero University Kano",
      why: DRAWER_FAILED_FALLBACK,
      retrying: false,
      onRetry: () => {},
      onClose: () => {},
      ...over,
    })

  it("names the institution, the failure and the assurance", async () => {
    await render(failure())

    expect(text()).toContain("Bayero University Kano")
    expect(text()).toContain("This institution didn't load")
    expect(text()).toContain(
      "The read failed or your connection dropped. Nothing was changed."
    )
  })

  it("renders the server's own sentence VERBATIM when there is one", async () => {
    await render(failure({ why: "Tenant 41 is mid-migration." }))

    expect(text()).toContain("Tenant 41 is mid-migration. Nothing was changed.")
    // And not both sentences, which is what composing rather than choosing
    // would produce.
    expect(text()).not.toContain("your connection dropped")
  })

  it("offers Retry and Back to institutions, and both do their own thing", async () => {
    const onRetry = vi.fn()
    const onClose = vi.fn()

    await render(failure({ onRetry, onClose }))

    await click(button("Retry"))
    expect(onRetry).toHaveBeenCalledTimes(1)
    expect(onClose).not.toHaveBeenCalled()

    await click(button("Back to institutions"))
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it("says Retrying… while in flight, and cannot be pressed twice", async () => {
    const onRetry = vi.fn()

    await render(failure({ retrying: true, onRetry }))

    expect(text()).toContain("Retrying…")
    expect(button("Retry")).toBeUndefined()

    const retrying = button("Retrying…")
    expect((retrying as HTMLButtonElement).disabled).toBe(true)

    await click(retrying)
    expect(onRetry).not.toHaveBeenCalled()
  })

  it("keeps a Close in the header as well as the drawn way back", async () => {
    const onClose = vi.fn()

    await render(failure({ onClose }))

    await click(button("✕"))

    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe("the shell", () => {
  /**
   * The slide is suppressed by never letting the frame callback run, so the
   * assertion reads the FIRST rendered transform rather than the one the
   * animation settles on. Without this both cases end at translateX(0) and
   * the test could not tell them apart.
   */
  const frozen = () =>
    vi.spyOn(globalThis, "requestAnimationFrame").mockImplementation(() => 1)

  it("slides in from the right when it is the first shell for this drawer", async () => {
    frozen()

    await render(
      <InstitutionDrawerShell ariaLabel="Unilag">x</InstitutionDrawerShell>
    )

    const panel = host.querySelector('[role="dialog"]')

    expect(panel?.getAttribute("style")).toContain("translateX(100%)")
  })

  it("renders already at rest when a shell for this drawer is open", async () => {
    // The skeleton → record swap. Left to animate, the panel would slide out
    // and back in the moment the first read landed.
    frozen()

    await render(
      <InstitutionDrawerShell ariaLabel="Unilag" alreadyOpen>
        x
      </InstitutionDrawerShell>
    )

    const panel = host.querySelector('[role="dialog"]')

    expect(panel?.getAttribute("style")).toContain("translateX(0)")
  })

  it("names the drawer for a screen reader and keeps the dim silent", async () => {
    await render(
      <InstitutionDrawerShell ariaLabel="Unilag">x</InstitutionDrawerShell>
    )

    const panel = host.querySelector('[role="dialog"]')

    expect(panel?.getAttribute("aria-label")).toBe("Unilag")
    expect(panel?.getAttribute("aria-modal")).toBe("true")
    expect(host.querySelectorAll('[aria-hidden="true"]').length).toBe(1)
  })

  it("renders overlays outside the transformed panel, not inside it", async () => {
    // A `position: fixed` dialog inside a transformed, overflow-hidden panel
    // is positioned against it and clipped by it.
    await render(
      <InstitutionDrawerShell
        ariaLabel="Unilag"
        overlays={<div data-overlay="yes" />}
      >
        x
      </InstitutionDrawerShell>
    )

    const overlay = host.querySelector("[data-overlay]")

    expect(overlay).not.toBeNull()
    expect(host.querySelector('[role="dialog"]')?.contains(overlay!)).toBe(
      false
    )
  })
})
