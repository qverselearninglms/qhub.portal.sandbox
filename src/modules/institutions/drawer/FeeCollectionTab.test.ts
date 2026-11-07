import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * THE DRAWER'S FEE COLLECTION PANE — B132 §3, in full.
 *
 * §3's pattern is four things: "title, one-line purpose, 'Open full screen
 * ↗', then the embedded screen." This pane shipped the first three and a
 * one-line identity card standing in for the fourth.
 *
 * ===================================================================
 * WHAT THIS SUITE STOPPED TESTING, AND WHERE IT WENT
 * ===================================================================
 * It drove `CollectionIdentity` through the pane — who collects, Qverse's own
 * mode as the accent state, the payment API line, and §6a's three read states
 * — by feeding the `useFeeCollection` hook fixtures. All of those are facts
 * about the SCREEN, and `FeeCollectionPanel.test.ts` owns them. Asserting
 * them again through a pane that now mounts that screen would test the screen
 * twice and the pane not at all: it would still pass with the header deleted.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))

/*
 * THE SCREEN IS A SENTINEL. It prints both props, because this pane passes
 * two and the short name is the one that has no second source: the drawer
 * reads it off the institution it is open on, and a pane that dropped it
 * would leave the screen naming the school by id.
 */
vi.mock(
  "@/modules/platform-fee-collection/components/FeeCollectionPanel",
  () => ({
    FeeCollectionPanel: ({
      tenantId,
      short,
    }: {
      tenantId: number
      short: string
    }) =>
      createElement(
        "div",
        { "data-panel": String(tenantId), "data-short": short },
        "PANEL"
      ),
  })
)

import { FeeCollectionTab } from "@/modules/institutions/drawer/FeeCollectionTab"
import {
  COLLECTION_PANE_OPEN_FULL_SCREEN,
  COLLECTION_PANE_PURPOSE,
  COLLECTION_PANE_TITLE,
  feeCollectionRouteFor,
} from "@/modules/platform-fee-collection/signpost"

/* Entities decoded so the assertions can be on the drawn strings themselves. */
const draw = (tenantId = 42, schoolShortName = "KASU") =>
  renderToStaticMarkup(
    createElement(FeeCollectionTab, { tenantId, schoolShortName })
  )
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")

describe("the Fee collection pane", () => {
  it("draws §3's first three elements", () => {
    const html = draw()

    expect(html).toContain(COLLECTION_PANE_TITLE)
    expect(html).toContain(COLLECTION_PANE_PURPOSE)
    expect(html).toContain(COLLECTION_PANE_OPEN_FULL_SCREEN)
  })

  it("links to THIS school, not to the picker", () => {
    expect(draw(42)).toContain(feeCollectionRouteFor(42))
    expect(draw(7)).toContain(feeCollectionRouteFor(7))
  })

  it("embeds the screen, which is §3's fourth element", () => {
    const html = draw()

    expect(html).toContain("PANEL")
    expect(html).toContain('data-panel="42"')
  })

  it("hands the screen the school's short name, not just its id", () => {
    expect(draw(42, "UNILAG")).toContain('data-short="UNILAG"')
  })

  it("keeps the opener as well as the embed", () => {
    const html = draw()

    expect(html).toContain("PANEL")
    expect(html).toContain(COLLECTION_PANE_OPEN_FULL_SCREEN)
  })

  it("gives the embed a scrollable, named region", () => {
    // The canvas's own box, `Marketing Intelligence.dc.html:3424`.
    const html = draw()

    expect(html).toContain("calc(100vh - 230px)")
    expect(html).toContain('role="region"')
    expect(html).toContain('tabindex="0"')
  })

  it("answers the second half of its purpose line, which the card could not", () => {
    // THE SHIPPED LINE IS NOT B132 §3's. §3 quotes "Who collects each of this
    // school's fees, the gateway and split behind them, and today's
    // collection status"; the constant was later re-worded to the two clauses
    // below, and the retired pane's own note recorded that it drew only the
    // first of them. "How a fee is marked paid" is the screen's subject, so
    // embedding it is what makes the whole line true of this pane.
    expect(COLLECTION_PANE_PURPOSE).toContain("Who collects this school's fees")
    expect(COLLECTION_PANE_PURPOSE).toContain("how a fee is marked paid")
    expect(draw()).toContain("PANEL")
  })
})
