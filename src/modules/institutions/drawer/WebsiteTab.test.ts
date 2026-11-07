import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * THE DRAWER'S WEBSITE PANE — B132 §3, in full.
 *
 * §3's pattern is four things: "title, one-line purpose, 'Open full screen
 * ↗', then the embedded screen." This pane shipped the first three and a
 * one-line status card standing in for the fourth; the screen is now embedded
 * and the stand-in is retired.
 *
 * ===================================================================
 * WHAT THIS SUITE STOPPED TESTING, AND WHERE IT WENT
 * ===================================================================
 * It used to drive `SiteIdentity` through the pane in four states — live,
 * unpublished, no address, and §6a's three read states — by feeding
 * `useQuery` fixtures. Every one of those is a fact about the BUILDER, and
 * `WebsiteBuilder.test.tsx` owns them with the builder's own mocks. Asserting
 * them again through a pane that now just mounts the builder would be testing
 * the builder twice and the pane not at all: the pane would still pass with
 * the header deleted.
 *
 * So what is pinned here is the wiring §3 actually rules — the header, the
 * link's destination, and that the screen is mounted FOR THIS SCHOOL.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))

/*
 * THE BUILDER IS A SENTINEL, NOT THE REAL COMPONENT. Rendering it here would
 * pull in `useSession`, `useIsMutating` and eight hooks' worth of fixtures to
 * prove one thing: that it was mounted with this school's id. The sentinel
 * prints the id, so the assertion is about the wiring and nothing else.
 */
vi.mock("@/modules/platform-websites/components/WebsiteBuilder", () => ({
  WebsiteBuilder: ({ tenantId }: { tenantId: number }) =>
    createElement("div", { "data-builder": String(tenantId) }, "BUILDER"),
}))

import { WebsiteTab } from "@/modules/institutions/drawer/WebsiteTab"
import {
  WEBSITE_PANE_OPEN_FULL_SCREEN,
  WEBSITE_PANE_PURPOSE,
  websitesRouteFor,
} from "@/modules/platform-websites/signpost"
import { SITE_BLOCK_LABEL } from "@/modules/institutions/wizardAdmin"

/*
 * ENTITIES DECODED, so the assertions can be on the drawn strings themselves.
 * `renderToStaticMarkup` escapes the apostrophe in "This school's public
 * site" to `&#x27;`, and an assertion written against the escaped form is one
 * nobody can grep for from the copy deck.
 */
const draw = (tenantId = 42) =>
  renderToStaticMarkup(createElement(WebsiteTab, { tenantId }))
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")

describe("the Website pane", () => {
  it("draws §3's first three elements", () => {
    const html = draw()

    expect(html).toContain(SITE_BLOCK_LABEL)
    expect(html).toContain(WEBSITE_PANE_PURPOSE)
    expect(html).toContain(WEBSITE_PANE_OPEN_FULL_SCREEN)
  })

  it("links to THIS school, not to the picker", () => {
    // B94 §12: the link carries the school, so an operator who arrived by
    // opening one institution is not then asked to find it in a typeahead.
    expect(draw(42)).toContain(websitesRouteFor(42))
    expect(draw(7)).toContain(websitesRouteFor(7))
  })

  it("embeds the screen, which is §3's fourth element", () => {
    const html = draw()

    expect(html).toContain("BUILDER")
    expect(html).toContain('data-builder="42"')
  })

  it("keeps the opener as well as the embed", () => {
    // The user's own ruling on 2026-11-07, reversing B143 §1 for the
    // registration-form pane and settling the shape for all of them: "we can
    // embed in the drawer pane and still leave the full screen opener." The
    // drawer is 95vw with a 236px menu out of it, so the whole width is still
    // worth having.
    const html = draw()

    expect(html).toContain("BUILDER")
    expect(html).toContain(WEBSITE_PANE_OPEN_FULL_SCREEN)
  })

  it("gives the embed a scrollable, named region", () => {
    // `calc(100vh - 230px)` is the canvas's own box
    // (`Marketing Intelligence.dc.html:3432`). Without it a tall builder grows
    // the drawer's scroll until the signpost row and the tab menu scroll away
    // above it; without `tabIndex` a keyboard user cannot scroll it at all.
    const html = draw()

    expect(html).toContain("calc(100vh - 230px)")
    expect(html).toContain('role="region"')
    expect(html).toContain('tabindex="0"')
  })

  it("does not draw a second status pill above the builder's own", () => {
    // `WebsiteBuilder` renders `SiteIdentity` itself, and its comment says
    // why this matters: "two copies of a status pill is two answers to 'is
    // this school's site live' and the one an operator glances at would be
    // the one to go stale." The retired card was the second copy.
    const html = draw()

    expect(html).not.toContain("theme")
    expect(html).not.toContain("LIVE")
  })
})
