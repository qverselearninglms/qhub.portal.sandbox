// @vitest-environment happy-dom
import { readFileSync } from "node:fs"
import path from "node:path"

import { act, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { sessionPolicy } from "@/lib/session/policy"
import { StudentSignIn } from "@/modules/learn/components/StudentSignIn"

/**
 * The one session state the student app draws: the banner on its own sign-in
 * card (bundle 46 §"Bundle 71" — "EXPIRED: on the sign-in screen, a top
 * banner").
 *
 * This app has no idle timeout and no absolute cap — the ruling's own choice —
 * so the session this banner reports on ended for the one reason it can: the
 * 30-day refresh window closed, noticed by the client's own clock or by the
 * server refusing to rotate, or it was revoked. Which makes reaching the screen
 * the
 * thing worth proving. A regex over the source cannot: the card can import the
 * banner and still never mount it, or mount it where the wash paints over it.
 */

const actEnv = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }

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

beforeEach(() => {
  actEnv.IS_REACT_ACT_ENVIRONMENT = true
  localStorage.clear()
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  localStorage.clear()
  document.documentElement.classList.remove("dark")
})

/**
 * The selector list of the block in learn-tokens.css that defines the DARK
 * values, read off the stylesheet rather than retyped: the test has to fail
 * when that selector changes, which a copy of it here could not do.
 *
 * Found by its own most distinctive value — `--surface-solid` is the banner's
 * own ground, and #14181e is the charcoal this screen must never paint.
 */
const DARK_SCOPE_SELECTORS = (): string[] => {
  const css = readFileSync(
    path.join(process.cwd(), "src/modules/learn/components/learn-tokens.css"),
    "utf8"
  )
  const block = css.slice(0, css.indexOf("--surface-solid: #14181e"))
  const selectors = block.slice(
    block.lastIndexOf("*/") + 2,
    block.lastIndexOf("{")
  )

  return selectors
    .split(",")
    .map((one) => one.trim())
    .filter((one) => one !== "")
}

const card = () => (
  <StudentSignIn
    chrome={{ school: "Unilag", host: "unilag.edu.ng", lettermark: "UL" }}
    onSignIn={vi.fn(async () => null)}
    onForgot={vi.fn()}
  />
)

/** What an ended session left behind, under the ruled key (SA:1348). */
const kept = (record: Record<string, unknown>) => {
  localStorage.setItem(
    sessionPolicy("student").key,
    JSON.stringify({ drafts: {}, at: Date.now(), ...record })
  )
}

describe("the student sign-in card after a session ended", () => {
  it("draws no banner when the last sign-out was deliberate", async () => {
    // Nothing kept: "Sign out now" and the shell's own Sign out both clear the
    // key, and a first visit never wrote one.
    await render(card())

    expect(host.textContent).not.toContain("Your session ended")
    expect(host.textContent).not.toContain("Nothing you'd saved was lost")
  })

  it("says the session ended, in the student app's own wording", async () => {
    kept({ view: "course:CSC 201", reason: "refresh", where: "your course" })

    await render(card())

    // SA:1503 — the em dash is literal (U+2014), and this app never says "after
    // 30 minutes idle" because it has no such rule.
    expect(host.textContent).toContain(
      "Your session ended — please sign in again"
    )
    // SA:1390, with the screen this student was on.
    expect(host.textContent).toContain(
      "Nothing you'd saved was lost. Sign in and you'll land back on your course — with any open draft restored."
    )
  })

  it("falls back to the ruled words for a screen with no name", async () => {
    // A refused refresh that no tab was able to name a screen for — the record
    // `refreshWithBackend` writes on its own.
    kept({ view: null, reason: "refresh", where: null })

    await render(card())

    expect(host.textContent).toContain(
      "Sign in and you'll land back on the screen you were on"
    )
  })

  it("sits over the card, in the tokens the card does not define", async () => {
    kept({ view: "msgs", reason: "refresh", where: "Messages" })

    await render(card())

    // This screen is its own `data-theme="light"` root outside the shell, so
    // the banner's own scope has to come with it — otherwise --surface-solid,
    // --line-strong and --warn all resolve to nothing and it paints as bare
    // text on the photograph.
    const scope = host.querySelector(".qhub-learn")
    const banner = scope?.firstElementChild as HTMLElement | null

    expect(banner?.getAttribute("role")).toBe("status")
    expect(banner?.getAttribute("style")).toContain("position: fixed")
    expect(banner?.getAttribute("style")).toContain(
      "background: var(--surface-solid)"
    )
  })

  it("stays light on a phone whose OS is in dark mode", async () => {
    /*
     * next-themes is configured attribute="class" + defaultTheme="system" +
     * enableSystem (Providers.tsx), so `<html class="dark">` is present for
     * every dark-OS device BEFORE a student has touched the theme toggle — and
     * the dark token block is `.dark .qhub-learn`, an ancestor selector that
     * reaches into this screen however light its own roots declare themselves.
     * Unpinned, that paints the banner charcoal (#14181e ground, --warn
     * #d3a84e) over a card that stayed white — the one thing on this screen at
     * a different theme, which is what the lift's comment says it must not be.
     */
    kept({ view: "grades", reason: "refresh", where: "Grades" })
    document.documentElement.classList.add("dark")

    await render(card())

    const scope = host.querySelector(".qhub-learn")
    const selectors = DARK_SCOPE_SELECTORS()

    // Read, not assumed: two selectors, and both name `.qhub-learn`.
    expect(selectors).toHaveLength(2)
    for (const selector of selectors) {
      expect(selector).toContain(".qhub-learn")
      expect(scope?.matches(selector)).toBe(false)
    }

    // And the light block — the plain class — is what is left to match it.
    expect(scope?.matches(".qhub-learn")).toBe(true)
    expect(scope?.getAttribute("data-theme")).toBe("light")
  })

  it("is a scope the dark block would otherwise have reached", async () => {
    // The premise of the test above, pinned: if those selectors matched nothing
    // under `.dark` at all — a stylesheet rewritten to some other signal — it
    // would pass while proving nothing. So an UNPINNED scope in the same
    // document must still be claimed by them.
    document.documentElement.classList.add("dark")
    await render(card())

    const unpinned = document.createElement("div")
    unpinned.className = "qhub-learn"
    document.body.append(unpinned)

    expect(
      DARK_SCOPE_SELECTORS().some((selector) => unpinned.matches(selector))
    ).toBe(true)

    unpinned.remove()
  })

  it("leaves the record alone, for the page to spend on the way in", async () => {
    // Read, not consumed: the next sign-in is what takes it and returns this
    // student to the screen — so a card that is re-rendered, or a forgot trip
    // and back, must not eat the banner.
    kept({ view: "grades", reason: "refresh", where: "Grades" })

    await render(card())

    expect(localStorage.getItem(sessionPolicy("student").key)).not.toBeNull()
  })
})
