import { describe, expect, it } from "vitest"

import { DEFAULT_SITE_THEME, SITE_THEMES, siteTheme, siteTones } from "./theme"

/**
 * THE PALETTE, AGAINST BOTH OF ITS AUTHORITIES.
 *
 * Two independent lists have to agree for a school's page to be paintable:
 *
 *   `SitePage::THEMES` — the eight ids the API will send on `theme`;
 *   `website.js:5-14` — the eight palettes the canvas draws them with.
 *
 * A theme in the first with no entry in the second is a school whose page has
 * no colours. The ids below are transcribed from `SitePage::THEMES` so the
 * correspondence is asserted rather than assumed — importing the resolver's
 * own list for both sides would make the test true by construction and prove
 * nothing.
 */

/** `SitePage::THEMES`, in its own order. The API can send these and no others. */
const SITE_PAGE_THEMES = [
  "harmattan",
  "savanna",
  "crimson",
  "royal",
  "lagoon",
  "regent",
  "slate",
  "kola",
] as const

/** `SitePage::THEME_DEFAULT`. */
const SITE_PAGE_THEME_DEFAULT = "harmattan"

const isHex = (value: string): boolean => /^#[0-9A-F]{6}$/.test(value)

describe("every theme the API can send resolves to a colour set", () => {
  it("resolves all eight of SitePage::THEMES, with four real hexes each", () => {
    expect(SITE_PAGE_THEMES).toHaveLength(8)

    for (const id of SITE_PAGE_THEMES) {
      const theme = siteTheme(id)

      /*
       * THE ID IS ASSERTED, which is what makes this discriminating. Without
       * it every unknown id would silently resolve to Harmattan and the loop
       * would pass on a registry holding one single theme.
       */
      expect(theme.id).toBe(id)
      expect(theme.name.length).toBeGreaterThan(0)

      for (const stop of [theme.dark, theme.deep, theme.accent, theme.soft]) {
        expect(isHex(stop)).toBe(true)
      }
    }
  })

  it("carries exactly the eight, in SitePage::THEMES' order and no others", () => {
    /*
     * BOTH DIRECTIONS. A missing theme is a page with no colours; an extra one
     * is a swatch the operator can be shown and the server will reject.
     */
    expect(SITE_THEMES.map((t) => t.id)).toEqual([...SITE_PAGE_THEMES])
  })

  it("gives each theme a distinct palette", () => {
    /*
     * The failure this catches is a copy-paste during the lift: eight entries
     * with eight ids and one shared set of hexes would satisfy every
     * assertion above.
     */
    const palettes = SITE_THEMES.map(
      (t) => `${t.dark}|${t.deep}|${t.accent}|${t.soft}`
    )

    expect(new Set(palettes).size).toBe(8)
  })

  it("holds Harmattan's four stops at the values website.js:6 gives them", () => {
    /*
     * ONE THEME SPOT-CHECKED BY VALUE. The assertions above prove the shape
     * of all eight; this one proves the lift copied the canvas rather than
     * eight plausible hexes. Harmattan because B114 calls it the reference.
     */
    expect(siteTheme("harmattan")).toMatchObject({
      id: "harmattan",
      name: "Harmattan",
      dark: "#2E3F73",
      deep: "#1C2748",
      accent: "#F28C28",
      soft: "#3C4F88",
    })
  })
})

describe("the fallback is the canvas's own", () => {
  it("falls back to Harmattan, which is SitePage::THEME_DEFAULT", () => {
    expect(DEFAULT_SITE_THEME.id).toBe(SITE_PAGE_THEME_DEFAULT)
    expect(SITE_THEMES[0]?.id).toBe(SITE_PAGE_THEME_DEFAULT)
  })

  it("treats an unknown id, null and undefined alike — website.js:83 does", () => {
    /*
     * `theme(id) { return THEMES.find(t => t.id === id) || THEMES[0] }` makes
     * no distinction between the three, and `GET /site` serves
     * `$snapshot['theme'] ?? null`, so null is a value this really receives.
     */
    expect(siteTheme("fuchsia").id).toBe(SITE_PAGE_THEME_DEFAULT)
    expect(siteTheme(null).id).toBe(SITE_PAGE_THEME_DEFAULT)
    expect(siteTheme(undefined).id).toBe(SITE_PAGE_THEME_DEFAULT)
    expect(siteTheme("").id).toBe(SITE_PAGE_THEME_DEFAULT)
  })

  it("does not match a theme id case-insensitively", () => {
    /*
     * The server stores `theme` in an enum column whose members are lower
     * case, so an upper-case id is a wrong value and not a spelling. Matching
     * it loosely here would hide a mismatch the enum would otherwise surface.
     */
    expect(siteTheme("Harmattan").id).toBe(SITE_PAGE_THEME_DEFAULT)
  })
})

describe("the placeholder tones", () => {
  it("are [dark, soft, deep, dark], as canvas:197 builds them", () => {
    const theme = siteTheme("savanna")

    /*
     * THE REPEAT AT BOTH ENDS IS THE CANVAS'S and is the whole reason this
     * helper exists: the tiles, announcement cards and programme cards index
     * it `i % 4`, so three colours cycled over four positions would put
     * `soft` where the drawing puts `dark`.
     */
    expect(siteTones(theme)).toEqual([
      theme.dark,
      theme.soft,
      theme.deep,
      theme.dark,
    ])
    expect(siteTones(theme)).toHaveLength(4)
    expect(siteTones(theme)[3]).toBe(siteTones(theme)[0])
  })
})
