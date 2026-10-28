import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import {
  APPLY_NOW,
  APPLY_NOW_HREF,
  OFFLINE_WITHHELD,
  POWERED_BY,
  STUDENT_LOGIN,
  STUDENT_LOGIN_HREF,
} from "../drawn"
import { siteTheme } from "../theme"
import type {
  PublicSiteLive,
  PublicSiteSection,
  SiteSchoolIdentity,
} from "../types"
import { PublicSiteView, SITE_ROOT_CLASS } from "./PublicSiteView"

/**
 * THE COMPOSED PAGE — what the twelve sections become when the server's list
 * drives them.
 *
 * `tsc` proves each section's props line up. It cannot see any of the five
 * things this file holds, and every one of them is a way a published page
 * could go wrong on a visitor who has no account to report it from:
 *
 *   THE ORDER IS THE PAYLOAD'S. A renderer that walked
 *   `SITE_SECTION_TYPES` instead of `site.sections` would draw a plausible
 *   page in the WRONG order and nothing would complain — so the fixture below
 *   deliberately puts the footer before the about block and asserts the markup
 *   follows the array, not the canonical order.
 *
 *   THE TWO LINKS `SitePage::ALWAYS_ON` EXISTS FOR actually point somewhere.
 *   "Apply now" → `/register` is the whole reason the go-live checklist can
 *   claim a school's registration form is on its website.
 *
 *   A TYPE NOTHING DRAWS COSTS THAT BLOCK AND NOT THE PAGE.
 *
 *   AN EMPTY PHOTO SLOT DRAWS THE CANVAS'S BAND, not a broken image.
 *
 *   THE WITHHELD OFFLINE CARD IS NEVER DRAWN, in either direction: the live
 *   page must not carry its sentence, and the root must not render this
 *   component for a site that is not live (held in the root's own spec).
 *
 * Rendered to a string on the server — no DOM, no JSX in this file, in the
 * shape `WebsiteTab.test.ts` uses. The four paged sections declare
 * `"use client"` and hold `useState`; a static render is exactly their first
 * page, which is what a visitor is served.
 */

const IDENTITY: SiteSchoolIdentity = {
  school: "Kaduna State University",
  short: "KASU",
}

/** Harmattan's own stops, so a colour assertion names a value not a lookup. */
const HARMATTAN = siteTheme("harmattan")

function live(
  sections: ReadonlyArray<PublicSiteSection>,
  over: Partial<PublicSiteLive> = {}
): PublicSiteLive {
  return {
    live: true,
    version: 3,
    publishedAt: "2026-10-27T09:00:00+01:00",
    template: "campus",
    theme: "harmattan",
    logoPath: null,
    logoUrl: null,
    contact: {
      phone: "+234 800 000 0000",
      email: "hello@kasu.example",
      address: "Tafawa Balewa Way, Kaduna",
    },
    socials: {},
    sections,
    ...over,
  }
}

const render = (site: PublicSiteLive, identity = IDENTITY): string =>
  renderToStaticMarkup(createElement(PublicSiteView, { site, identity }))

/* ------------------------------------------------------------- the ordering */

describe("the sections render in the order the server sent them", () => {
  it("follows the payload, not the canonical section order", () => {
    /*
     * `SITE_SECTION_TYPES` has the footer LAST and about fifth. A snapshot can
     * hold any order at all — `position` is the operator's — so this fixture
     * is the inversion, and the only implementation that passes is one that
     * maps the array it was given.
     */
    const html = render(
      live([
        { type: "footer", data: { about: "A footer drawn first." } },
        { type: "about", data: { title: "An about block drawn second." } },
      ])
    )

    const footerAt = html.indexOf("A footer drawn first.")
    const aboutAt = html.indexOf("An about block drawn second.")

    expect(footerAt).toBeGreaterThan(-1)
    expect(aboutAt).toBeGreaterThan(-1)
    expect(footerAt).toBeLessThan(aboutAt)
  })

  it("draws one block per section, even two of one type", () => {
    const html = render(
      live([
        { type: "about", data: { title: "First pass" } },
        { type: "about", data: { title: "Second pass" } },
      ])
    )

    expect(html).toContain("First pass")
    expect(html).toContain("Second pass")
    expect(html.match(/data-sec="about"/g)).toHaveLength(2)
  })

  it("renders what arrives and never injects a header or a footer", () => {
    // ALWAYS_ON is enforced where the operator edits, not here. A renderer
    // that drew a header from no data would be drawing an empty school.
    const html = render(live([{ type: "about", data: { title: "Only this" } }]))

    expect(html).toContain("Only this")
    expect(html).not.toContain(APPLY_NOW)
    expect(html).not.toContain(POWERED_BY)
  })

  it("gives the hero the chrome ABOVE it, which is a positional fact", () => {
    // 42 + 75 (canvas:209) when both sit above it; nothing when it is first.
    const beneathBoth = render(
      live([
        { type: "topbar", data: {} },
        { type: "header", data: { nav: [] } },
        { type: "hero", data: { title: "Hero" } },
      ])
    )
    const onItsOwn = render(live([{ type: "hero", data: { title: "Hero" } }]))

    expect(beneathBoth).toContain("min-height:calc(100vh - 117px)")
    expect(onItsOwn).toContain("min-height:calc(100vh - 0px)")
  })
})

/* ----------------------------------------------------------- the two links */

describe("the links a school cannot publish a site without", () => {
  const html = render(
    live([
      { type: "header", data: { nav: [{ l: "Admissions" }] } },
      { type: "footer", data: {} },
    ])
  )

  it("sends Apply now at the registration form that ships", () => {
    expect(APPLY_NOW_HREF).toBe("/register")
    expect(html).toContain(`href="${APPLY_NOW_HREF}"`)
    expect(html).toContain(APPLY_NOW)
  })

  it("sends Student login at the students' sign-in", () => {
    expect(STUDENT_LOGIN_HREF).toBe("/learn")
    expect(html).toContain(`href="${STUDENT_LOGIN_HREF}"`)
    expect(html).toContain(STUDENT_LOGIN)
  })

  it("draws both twice — once in the header, once in the footer", () => {
    // canvas:46-47 and canvas:164. One of each would mean a section lost its
    // pair, which is the failure the count catches and a `toContain` does not.
    expect(
      html.match(new RegExp(`href="${APPLY_NOW_HREF}"`, "g"))
    ).toHaveLength(2)
    expect(
      html.match(new RegExp(`href="${STUDENT_LOGIN_HREF}"`, "g"))
    ).toHaveLength(2)
  })

  it("draws a configured nav label with no destination of its own", () => {
    // website.js:17 gives a menu item a label and nothing else, and the ruling
    // is to render the label rather than invent a target.
    expect(html).toContain("Admissions")
    expect(html).not.toContain('href="#"')
  })
})

/* ------------------------------------------------------- the unknown type */

describe("a section type nothing draws", () => {
  /*
   * THE ONE CAST IN THIS FILE. `narrowSection()` drops an unknown wire type
   * before it can reach this component, so the only way to prove the
   * component's own fallback is to hand it a block the union does not contain
   * — which is exactly what a thirteenth type added to `SITE_SECTION_TYPES`
   * ahead of its component would be.
   */
  const unknown = {
    type: "newsletter",
    data: { title: "A section from a later build" },
  } as unknown as PublicSiteSection

  it("is skipped, and the sections around it still render", () => {
    const html = render(
      live([
        { type: "about", data: { title: "Before the unknown" } },
        unknown,
        { type: "footer", data: { about: "After the unknown" } },
      ])
    )

    expect(html).toContain("Before the unknown")
    expect(html).toContain("After the unknown")
    expect(html).not.toContain("A section from a later build")
  })

  it("does not throw, and leaves its own empty block behind", () => {
    // The wrapper is still drawn — the page is the server's list — and it
    // holds nothing. A throw here would be a blank page for the whole school.
    const html = render(live([unknown]))

    expect(html).toContain('data-sec="newsletter"')
    expect(html).not.toContain("A section from a later build")
  })
})

/* -------------------------------------------------------- the empty photo */

describe("a photo slot with no photo", () => {
  const PHOTO = "https://cdn.example/storage/sites/1/campus.jpg"

  it("draws the canvas's tinted band and no image at all", () => {
    const html = render(
      live([{ type: "about", data: { title: "About", imgUrl: null } }])
    )

    expect(html).toContain("repeating-linear-gradient(135deg")
    // about tints with the theme's `soft` (canvas:211), not `deep`.
    expect(html).toContain(HARMATTAN.soft)
    expect(html).not.toContain(PHOTO)
  })

  it("draws the server's URL and no band when there is one", () => {
    // Two-sided: the band assertion above would pass on a component that
    // ignored `imgUrl` entirely.
    const html = render(
      live([{ type: "about", data: { title: "About", imgUrl: PHOTO } }])
    )

    expect(html).toContain(PHOTO)
    expect(html).not.toContain("repeating-linear-gradient(135deg")
  })

  it("draws the lettermark, not a broken image, with no logo", () => {
    const html = render(
      live([{ type: "header", data: { nav: [] } }], { logoUrl: null })
    )

    expect(html).toContain(IDENTITY.short)
    expect(html).toContain(IDENTITY.school)
    expect(html).not.toContain("<img")
  })
})

/* ------------------------------------------------- the page's own wrapper */

describe("the page root", () => {
  const html = render(live([{ type: "about", data: { title: "About" } }]))

  it("carries the class its sheet is scoped to", () => {
    // Without the class, `site-page.css`'s hover underline — the canvas's one
    // link affordance (canvas:19) — reaches nothing.
    expect(SITE_ROOT_CLASS).toBe("qhub-site")
    expect(html).toContain(`class="${SITE_ROOT_CLASS}"`)
  })

  it("carries canvas:23's own declarations", () => {
    expect(html).toContain("color:#1E2633")
    expect(html).toContain("background:#fff")
    expect(html).toContain("min-height:100vh")
  })

  it("defeats no focus ring anywhere on a school's page", () => {
    // The repo's two focus-ring sweeps hold inline `outline` at zero across
    // src/modules and src/app; the canvas's own wrapper carries one
    // (canvas:29, the builder's selection indicator) and it is not ported.
    expect(html).not.toContain("outline")
  })

  it("never renders the withheld offline card", () => {
    expect(OFFLINE_WITHHELD).toBe(
      "This website isn't live yet. Check back soon."
    )
    expect(html).not.toContain("isn&#x27;t live yet")
    expect(html).not.toContain("Check back soon")
  })
})
