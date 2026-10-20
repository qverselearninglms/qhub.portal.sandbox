// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
  ConsoleNav,
  consoleNavGroups,
} from "@/modules/institutions/components/PlatformShell"

/**
 * The console nav MOUNTED, for the one thing neither a pure test over
 * `consoleNavGroups` nor a source-string assertion can see: a hairline left
 * ruling off a group that is not there.
 *
 * RULINGS_B105 §B1 hides a nav group the role cannot read. The rule above the
 * caption belongs TO that group — the canvas draws it unconditionally
 * (MI:270) because its demo always has the group — so "hidden" has to mean
 * the rule goes with it. A guard that drifted outside the caption would pass
 * every assertion in PlatformShell.test.ts and draw a stroke under Audit log
 * ruling off nothing.
 *
 * PlatformShell.test.ts holds the pure half: which groups are built, from
 * which grants, in which order.
 */

/** Sees everything, so a missing item is the nav's doing and not a grant's. */
const ALL = () => true

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

function mount(can: (permission: string) => boolean) {
  act(() => {
    root.render(
      <ConsoleNav groups={consoleNavGroups(can)} isActive={() => false} />
    )
  })

  return host.querySelector("nav")!
}

/** The hairlines: 1px tall, drawn in `--line`. */
function rules(nav: HTMLElement): HTMLElement[] {
  return Array.from(nav.querySelectorAll("div")).filter(
    (node) =>
      node.style.height === "1px" && node.style.background === "var(--line)"
  )
}

/**
 * The captions. Matched on the tracking, which the DOM normalises to a
 * leading zero — `.09em` goes in and `0.09em` comes back, so a filter on the
 * authored string finds nothing and the test passes by finding no caption
 * where there should be one.
 */
function captions(nav: HTMLElement): HTMLElement[] {
  return Array.from(nav.querySelectorAll("div")).filter((node) =>
    ["0.09em", ".09em"].includes(node.style.letterSpacing)
  )
}

describe("the console nav's group chrome", () => {
  it("rules off each group and captions it, once each", () => {
    const nav = mount(ALL)

    /*
     * ONE RULE AND ONE CAPTION PER GROUP, in the drawn order. This read
     * "FINANCE alone" until ACADEMICS shipped; the figure is now two, and the
     * assertion stays an exact list rather than a count so a third group
     * cannot arrive unnoticed and so neither can a duplicate caption — which
     * is the failure the contiguity rule in NavItem's docblock guards.
     */
    expect(rules(nav)).toHaveLength(2)
    expect(captions(nav).map((node) => node.textContent)).toEqual([
      "ACADEMICS",
      "FINANCE",
    ])
  })

  it("draws the caption at the after-a-rule figure, not the canvas's inline one", () => {
    // MI:271 gives ACADEMICS `4px 14px 2px` because it follows a rule, and
    // MI:276 gives FINANCE `10px 14px 2px` because it follows an item. Every
    // group here carries its own rule, so every caption is the former. This
    // is the one place the drawn markup is not copied literally and it is
    // the one most likely to be "corrected" back.
    const [caption] = captions(mount(ALL))

    expect(caption.style.paddingTop).toBe("4px")
    expect(caption.style.paddingLeft).toBe("14px")
    expect(caption.style.paddingBottom).toBe("2px")
  })

  /**
   * THE MUTATION THIS FILE EXISTS FOR.
   *
   * `audit.read` alone leaves FINANCE with no surviving item, so the group is
   * never built. If the rule were drawn beside the groups rather than from
   * one, it would still be here — above a caption that renders as an empty
   * line, under a nav that has nothing more to say.
   */
  it("leaves no rule and no caption behind a group it did not build", () => {
    const nav = mount((permission) => permission === "audit.read")

    expect(rules(nav)).toHaveLength(0)
    expect(captions(nav)).toHaveLength(0)

    // And the head is still all there, so this is a hidden group and not a
    // broken nav.
    expect(nav.textContent).toContain("Audit log")
    expect(nav.textContent).not.toContain("Settlements & revenue")
  })

  it("draws the rule above its caption, never below it", () => {
    const nav = mount(ALL)
    const nodes = Array.from(nav.querySelectorAll("div"))

    const rule = nodes.indexOf(rules(nav)[0])
    const caption = nodes.indexOf(captions(nav)[0])

    expect(rule).toBeLessThan(caption)
  })

  it("puts the Settlements link under the caption and inside the group", () => {
    const nav = mount(ALL)
    const link = Array.from(nav.querySelectorAll("a")).find((node) =>
      node.textContent?.includes("Settlements & revenue")
    )

    expect(link).toBeDefined()
    expect(link?.getAttribute("href")).toBe("/platform/settlements")

    const nodes = Array.from(nav.querySelectorAll("*"))
    expect(nodes.indexOf(captions(nav)[0])).toBeLessThan(nodes.indexOf(link!))
  })
})
