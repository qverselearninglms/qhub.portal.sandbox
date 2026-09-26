// @vitest-environment happy-dom
import { act, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

import { SessionEndedBanner } from "@/lib/session/SessionEndedBanner"
import {
  SESSION_WARNING_Z_INDEX,
  SessionWarningDialog,
} from "@/lib/session/SessionWarningDialog"
import {
  sessionExpiredBody,
  sessionExpiredTitle,
  sessionPolicy,
  sessionWarningBody,
} from "@/lib/session/policy"

/**
 * The two drawn session states, rendered.
 *
 * Every string asserted below is quoted from bundle 46 character for
 * character — the canvases draw them identically in all three apps
 * ("Marketing Intelligence.dc.html":186-204 and its two siblings), and a
 * paraphrase is the failure this file exists to catch. policy.test.ts proves
 * the sentences are BUILT correctly; this proves they reach the screen, which
 * a regex over the source cannot: a component can hold the right string and
 * still throw on mount.
 *
 * The treatment is pinned alongside the copy where the ruling names it — the
 * mono countdown, the accent primary, the warn dot — because those are the
 * parts of "lift it verbatim" that a later edit can quietly undo without any
 * sentence changing.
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
})

const CONSOLE = sessionPolicy("console")

const texts = (selector: string) =>
  Array.from(host.querySelectorAll(selector)).map((n) => n.textContent)

describe("SessionWarningDialog", () => {
  const vals = {
    sxWarnOn: true,
    sxLeft: "2:00",
    sxBody: sessionWarningBody(CONSOLE),
    sxStay: () => undefined,
    sxNow: () => undefined,
  }

  it("draws nothing at all while the session is healthy", async () => {
    await render(<SessionWarningDialog {...vals} sxWarnOn={false} />)

    expect(host.innerHTML).toBe("")
  })

  it("draws the ruled title, body and both actions", async () => {
    await render(<SessionWarningDialog {...vals} />)

    // The apostrophe is a straight ASCII one, as drawn (MI:190).
    expect(host.textContent).toContain("Still there? You'll be signed out soon")
    expect(host.textContent).toContain(
      "You've been inactive for 28 minutes. Console sessions end after 30 minutes idle and 8 hours total — staff accounts can erase institutions, so the console signs out first. Anything you'd saved stays saved; open drafts are kept on this device."
    )
    expect(texts("button")).toEqual(["Sign out now", "Stay signed in"])
  })

  it("counts down in mono, as the countdown the ruling draws", async () => {
    await render(<SessionWarningDialog {...vals} sxLeft="0:07" />)

    const mono = Array.from(host.querySelectorAll("div")).find((n) =>
      n.getAttribute("style")?.includes("Geist Mono")
    )

    expect(mono?.textContent).toBe("0:07")
    expect(mono?.getAttribute("style")).toContain("font-size: 28px")
  })

  it("is a centred modal and never a toast", async () => {
    await render(<SessionWarningDialog {...vals} />)

    const overlay = host.firstElementChild as HTMLElement
    const style = overlay.getAttribute("style") ?? ""

    expect(style).toContain("position: fixed")
    expect(style).toContain("align-items: center")
    expect(style).toContain("justify-content: center")
  })

  /**
   * The one departure from the drawing, and the one the ruling demands: a
   * warning nobody in a dialog can see is not a warning. The canvas draws
   * `z-index: 95`, which is under the institution drawer (100), the shell
   * (250), the date-range and escalate modals (300), support sessions
   * (380/400), the erasure certificate (390) and every note, export and
   * confirm (400) — the states the console is actually worked in.
   *
   * The comparison is against the scale as this app declares it, so a NEW
   * overlay drawn above 2100 fails here rather than silently burying the
   * countdown in production.
   */
  it("is above every overlay the console is worked inside", async () => {
    await render(<SessionWarningDialog {...vals} />)

    const overlay = host.firstElementChild as HTMLElement
    const zIndex = Number(
      /z-index:\s*(\d+)/.exec(overlay.getAttribute("style") ?? "")?.[1]
    )

    expect(zIndex).toBe(SESSION_WARNING_Z_INDEX)
    // The institution drawer, the provision dialog, the shell, the date-range
    // and escalate modals, support sessions, the erasure certificate, notes,
    // export, every confirm — and the body-portaled combobox popover.
    for (const covered of [100, 110, 250, 290, 300, 380, 390, 400, 2000]) {
      expect(zIndex).toBeGreaterThan(covered)
    }
  })

  /**
   * Mounted outside the console's zoomed root — the only way its z-index can
   * reach above a confirm overlay — it inherits neither the design tokens nor
   * the zoom unless it carries them itself. Without this the card renders
   * unpainted at the wrong scale, which is what ConfirmProvider's own overlay
   * documents about the identical placement.
   */
  it("carries the token and zoom classes its shell hands it", async () => {
    await render(
      <SessionWarningDialog {...vals} className="qhub-console qhub-zoomed" />
    )

    expect((host.firstElementChild as HTMLElement).className).toBe(
      "qhub-console qhub-zoomed"
    )
  })

  it("declares itself a modal, so the console's ⌘K stands down", async () => {
    await render(<SessionWarningDialog {...vals} />)

    const dialog = host.querySelector('[aria-modal="true"]')

    expect(dialog).not.toBeNull()
    expect(dialog?.getAttribute("role")).toBe("alertdialog")
    expect(dialog?.getAttribute("aria-label")).toBe(
      "Still there? You'll be signed out soon"
    )
  })

  it("never steals focus: nothing here is autofocused", async () => {
    await render(<SessionWarningDialog {...vals} />)

    expect(host.querySelector("[autofocus]")).toBeNull()
    expect(host.contains(document.activeElement)).toBe(false)
  })

  it("wires Stay signed in and Sign out now to their own handlers", async () => {
    const sxStay = vi.fn()
    const sxNow = vi.fn()

    await render(
      <SessionWarningDialog {...vals} sxStay={sxStay} sxNow={sxNow} />
    )

    const [out, stay] = Array.from(host.querySelectorAll("button"))
    await act(async () => {
      out.click()
      stay.click()
    })

    expect(sxNow).toHaveBeenCalledTimes(1)
    expect(sxStay).toHaveBeenCalledTimes(1)
  })
})

describe("SessionEndedBanner", () => {
  const banner = (title: string, body: string) => ({
    sxExpOn: true,
    sxExpTitle: title,
    sxExpBody: body,
  })

  it("draws nothing when no session ended", async () => {
    await render(
      <SessionEndedBanner sxExpOn={false} sxExpTitle="x" sxExpBody="y" />
    )

    expect(host.innerHTML).toBe("")
  })

  it("names the idle ending and the screen to come back to", async () => {
    await render(
      <SessionEndedBanner
        {...banner(
          sessionExpiredTitle(CONSOLE, "idle"),
          sessionExpiredBody("Institutions", "idle")
        )}
      />
    )

    expect(host.textContent).toContain(
      "You were signed out after 30 minutes idle"
    )
    expect(host.textContent).toContain(
      "Nothing you'd saved was lost. Sign in and you'll land back on Institutions — with any open draft restored."
    )
  })

  it("names the absolute cap in the console's own hours", async () => {
    await render(
      <SessionEndedBanner
        {...banner(
          sessionExpiredTitle(CONSOLE, "cap"),
          sessionExpiredBody(null, "cap")
        )}
      />
    )

    expect(host.textContent).toContain("Your session reached its 8-hour limit")
    expect(host.textContent).toContain(
      "Nothing you'd saved was lost. Sign in and you'll land back on the screen you were on — with any open draft restored."
    )
  })

  it("is a top banner with the warn dot, over the card", async () => {
    await render(<SessionEndedBanner {...banner("A title", "A body")} />)

    const root = host.firstElementChild as HTMLElement
    const style = root.getAttribute("style") ?? ""

    expect(style).toContain("position: fixed")
    expect(style).toContain("top: 22px")
    expect(style).toContain("width: 460px")
    expect(root.getAttribute("role")).toBe("status")
    expect(
      (host.querySelector("span")?.getAttribute("style") ?? "").replace(
        /\s/g,
        ""
      )
    ).toContain("background:var(--warn)")
  })
})
