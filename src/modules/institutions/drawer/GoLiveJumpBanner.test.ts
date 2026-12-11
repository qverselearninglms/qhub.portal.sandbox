import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { GoLiveJumpBanner } from "@/modules/institutions/drawer/GoLiveJumpBanner"
import { visibleBanner } from "@/modules/institutions/drawer/go-live-jump-run"

/**
 * B206 §3's banner. Rendered to a string — the module's existing pattern for
 * copy that has to match what was drawn.
 */
const render = (row: string, area: string) =>
  renderToStaticMarkup(
    createElement(GoLiveJumpBanner, {
      origin: { schoolId: 41, row, area },
      onBack: () => {},
    })
  )

describe("B206 §3 · the jump banner", () => {
  it("names the row that sent them and the area they are in", () => {
    const html = render("Gateway credentials set", "Payments")

    expect(html).toContain("Gateway credentials set")
    expect(html).toContain("Payments")
  })

  it("says the row ticks itself, which is the whole point of the sentence", () => {
    /*
     * The load-bearing half. An operator who has just been thrown onto another
     * tab reasonably wonders whether they must come back and tick something
     * off by hand — the answer is no, the checklist reads the server, and this
     * is the only place in the drawer that says so. A banner that named the
     * row and dropped this would pass a looser assertion and still leave the
     * question open.
     */
    expect(render("Website published", "Website")).toContain(
      "The row ticks itself once it&#x27;s met."
    )
  })

  it("draws the row in curly quotes and the apostrophe straight", () => {
    // Both glyphs in one sentence, as drawn. Easy to normalise by accident.
    const html = render("Website published", "Website")

    expect(html).toContain("“Website published”")
    expect(html).not.toContain("it’s met")
  })

  it("offers the way back", () => {
    expect(render("Website published", "Website")).toContain(
      "← Back to checklist"
    )
  })

  it("announces itself to a screen reader without stealing focus", () => {
    // role=status, not alert: the operator asked for this jump, so it is a
    // polite announcement rather than an interruption.
    expect(render("Website published", "Website")).toContain('role="status"')
  })
})

describe("B207 ask 6 · the banner clears when the school changes", () => {
  const origin = { schoolId: 41, row: "Website published", area: "Website" }

  it("shows a banner on the school it was raised for", () => {
    expect(visibleBanner(origin, 41)).toBe(origin)
  })

  it("hides it on any other school", () => {
    /*
     * The drawer is reused across schools — no `key` on its loader — so this
     * is the only thing standing between a jump on one school and a banner
     * naming that school's row while another school's tabs are on screen.
     */
    expect(visibleBanner(origin, 42)).toBeNull()
  })

  it("has nothing to show when no jump has been made", () => {
    expect(visibleBanner(null, 41)).toBeNull()
  })
})
