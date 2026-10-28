// @vitest-environment happy-dom
import { readFileSync } from "node:fs"
import path from "node:path"

import { act, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it } from "vitest"

import {
  APPLY_NOW,
  APPLY_NOW_HREF,
  HERO_MORE_FALLBACK,
  MENU_LABEL,
  SEARCH_LABEL,
  STUDENT_LOGIN,
  STUDENT_LOGIN_HREF,
} from "../../drawn"
import { sitePhotoFill, sitePhotoFillLight, siteCssUrl } from "../../photo"
import { siteTheme, siteTones } from "../../theme"
import { isSiteIconName, siteIconStyle } from "../SiteIcon"
import { AboutSection } from "./AboutSection"
import { HeaderSection } from "./HeaderSection"
import {
  HEADER_CHROME_PX,
  HeroSection,
  TOP_BAR_CHROME_PX,
  heroChromeHeight,
} from "./HeroSection"
import { StatsSection } from "./StatsSection"
import { TilesSection } from "./TilesSection"
import { TopBarSection } from "./TopBarSection"

/**
 * THE SIX SECTIONS ABOVE THE FOLD — top bar, header, hero, tiles, about,
 * stats.
 *
 * ===================================================================
 * WHY THIS IS A SECOND FILE AND NOT AN ADDITION TO `sections.render.test.tsx`
 * ===================================================================
 * The lift was split in two halves that were built in parallel, and each half
 * tests what it wrote. The other file covers news, announcements, programmes,
 * training, testimonials and the footer. Neither file imports the other
 * half's components, so a failure here names a component this half owns.
 *
 * ===================================================================
 * WHAT `tsc` ALREADY PROVES, AND WHAT IT CANNOT
 * ===================================================================
 * A typecheck says the props line up. It says nothing about the four things
 * the canvas actually decides, and every one of them is a value a well-meaning
 * edit would "tidy":
 *
 *   ORDER — the social badges are drawn in the canvas's own sequence, not the
 *   payload's. The fixture below supplies them in a DIFFERENT order on
 *   purpose, so an implementation that iterated `Object.entries` would fail
 *   rather than coincide.
 *
 *   WHICH OF TWO BANDS — an empty photo slot gets white bands on a themed
 *   ground (`ph`) or dark bands on grey (`lite`), and the two are invisible
 *   against the wrong background. Asserted by the exact string the helper
 *   returns.
 *
 *   THE DRIFTS THE CONSOLE'S OWN PREVIEW ALREADY MADE — the hero's first news
 *   card is `1.5px` in the canvas and `1px` in
 *   `platform-websites/components/SitePreview.tsx`; the tiles cycle four tones
 *   there and a flat `soft` here; the kicker-and-title gap is `8px` in about
 *   and stats and `6px` in four other sections, and that preview uses `6px`
 *   for all six. Each has a two-sided assertion: the canvas value present AND
 *   the drifted value absent. A one-sided check would pass on both.
 *
 *   WHAT IS NOT A LINK — five drawn CTAs have no destination anywhere on the
 *   wire, so they render as labelled blocks. `expect(anchors()).toHaveLength(0)`
 *   is what stops a later edit "fixing" them into `href="#"`.
 *
 * ===================================================================
 * GRADIENTS ARE ASSERTED THROUGH THE FUNCTION, NOT THE DOM
 * ===================================================================
 * happy-dom reserialises a layered `background` and DROPS THE COMMA between
 * the gradient and the colour behind it — `…28px) #2E3F73`, not
 * `…28px), #2E3F73`. So a DOM assertion on a full fill string is a test of
 * happy-dom's CSS parser. The fill strings are therefore asserted against
 * `sitePhotoFill` / `sitePhotoFillLight` directly, and the DOM is used for
 * what it reports faithfully: structure, order, text, hrefs, borders, margins
 * and single colour values, whose hex case and `.06` alphas both survive.
 */

const THEME = siteTheme("harmattan")
const TONES = siteTones(THEME)

/** Harmattan, by value — so a change to the registry reddens here. */
const DARK = "#2E3F73"
const DEEP = "#1C2748"
const ACCENT = "#F28C28"
const SOFT = "#3C4F88"

const IDENTITY = { school: "Kaduna State University", short: "KASU" }

let host: HTMLDivElement | null = null
let root: ReturnType<typeof createRoot> | null = null

function mount(element: ReactElement) {
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
  act(() => {
    root!.render(element)
  })
}

afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  host = null
  root = null
})

const markup = () => host?.innerHTML ?? ""
const text = () => host?.textContent ?? ""
const anchors = () => Array.from(host?.querySelectorAll("a") ?? [])

function matching(value: string): Element[] {
  const all = Array.from(host?.querySelectorAll("*") ?? [])
  const hits = all.filter((el) => el.textContent === value)

  expect(
    hits.length,
    `nothing whose text is ${JSON.stringify(value)}`
  ).toBeGreaterThan(0)

  return hits
}

/**
 * The style of the INNERMOST element whose whole text is `value` — the
 * element that actually carries the type.
 */
const styleOf = (value: string): string =>
  matching(value).at(-1)?.getAttribute("style") ?? ""

/**
 * The style of the OUTERMOST such element — the card or tile around it.
 *
 * Both are needed because `querySelectorAll("*")` returns document order, so
 * a tile and the label span inside it both match "Admissions" and the tile is
 * the first. An earlier draft used only the innermost and silently asserted
 * the label's style where it meant the tile's — which failed loudly rather
 * than passing, because the tone hex is not on the label.
 */
const outerStyleOf = (value: string): string =>
  matching(value)[0]?.getAttribute("style") ?? ""

/**
 * A component's own source.
 *
 * USED FOR THE ANTI-DRIFT ASSERTIONS ONLY. happy-dom reserialises a style set
 * through the style property — `rgba(255,255,255,.2)` comes back as
 * `rgba(255, 255, 255, 0.2)` — so a DOM assertion cannot tell the canvas's
 * `.2` from the console preview's `.22`, which is the exact drift being
 * guarded. The authored literal is in the source, so that is where the alpha
 * is checked; the DOM still proves the border renders and differs per card.
 */
const source = (file: string) =>
  readFileSync(
    path.join(
      process.cwd(),
      "src/modules/public-site/components/sections",
      file
    ),
    "utf8"
  )

/**
 * A component's source with its comments removed.
 *
 * Needed for the same reason the server-component scan below needs it:
 * `HeroSection`'s docblock NAMES the drifted alpha it is guarding against —
 * "and `rgba(255,255,255,.22)`" — so a search over the raw file finds the
 * drift in the sentence explaining that the drift is not there.
 */
const sourceCode = (file: string) =>
  source(file)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")

/* ------------------------------------------------------- the shared helpers */

describe("the photo band helpers are the canvas's two, not one", () => {
  it("fills a themed slot with the photo, quoted and encoded", () => {
    expect(sitePhotoFill("/s/hero.jpg", DEEP)).toBe(
      'url("/s/hero.jpg") center / cover no-repeat'
    )
  })

  it("bands an empty themed slot in WHITE over the caller's tone", () => {
    const band = sitePhotoFill(null, DEEP)

    expect(band).toBe(
      "repeating-linear-gradient(135deg, rgba(255,255,255,.06) 0 14px, " +
        `rgba(255,255,255,0) 14px 28px), ${DEEP}`
    )
    /* The light variant's values must not leak into the themed one. */
    expect(band).not.toContain("rgba(20,28,45,.05)")
    expect(band).not.toContain("#D8DDE5")
  })

  it("bands an empty slot on white in DARK over a fixed grey, with no tone", () => {
    const band = sitePhotoFillLight(null)

    expect(band).toBe(
      "repeating-linear-gradient(135deg, rgba(20,28,45,.05) 0 14px, " +
        "rgba(20,28,45,0) 14px 28px), #D8DDE5"
    )
    expect(band).not.toContain("rgba(255,255,255,.06)")
  })

  it("delegates its filled branch, so the two agree on a real photo", () => {
    expect(sitePhotoFillLight("/s/a.jpg")).toBe(sitePhotoFill("/s/a.jpg", DEEP))
  })

  it("closes the url() string a quote would break out of", () => {
    /*
     * The one difference from the canvas's raw interpolation. Without it the
     * `"` ends the CSS string and `background:red` is parsed as a declaration
     * on an unauthenticated page.
     */
    const fill = sitePhotoFill('/s/a.jpg";background:red;x="', DEEP)

    expect(fill).not.toContain('";background:red')
    expect(siteCssUrl('/s/a.jpg";x')).toBe("/s/a.jpg%22;x")
  })

  it("leaves a well-formed signed URL byte-identical", () => {
    const url = "/storage/sites/1/a%20b.jpg?sig=ab+cd/ef=&v=2"

    expect(siteCssUrl(url)).toBe(url)
  })
})

describe("the icon primitive", () => {
  it("writes both mask properties, from the app's own asset root", () => {
    const style = siteIconStyle("diploma", ACCENT, 44)

    expect(style.mask).toBe(
      "url(/site-icons/diploma.svg) center / contain no-repeat"
    )
    expect(style.WebkitMask).toBe(style.mask)
    expect(style).toMatchObject({ width: 44, height: 44, background: ACCENT })
  })

  it("accepts every shape of real asset name", () => {
    for (const name of [
      "phone",
      "letter",
      "magnifer",
      "hamburger-menu",
      "square-academic-cap-2",
      "clock-circle",
    ]) {
      expect(isSiteIconName(name)).toBe(true)
    }
  })

  it("refuses a name that would close the url() token", () => {
    for (const bad of [
      "",
      null,
      undefined,
      "a.svg) ; background: url(http://x",
      "../../etc/passwd",
      "Diploma",
      "a b",
    ]) {
      expect(isSiteIconName(bad)).toBe(false)
    }
  })
})

/* ----------------------------------------------------------------- top bar */

describe("TopBarSection", () => {
  /** Deliberately NOT the canvas's order, and with one unknown network. */
  const SOCIALS = {
    x: "https://x.com/kasu",
    tiktok: "https://tiktok.com/@kasu",
    linkedin: "https://linkedin.com/school/kasu",
    facebook: "https://facebook.com/kasu",
  }

  it("draws the badges in the canvas's order, not the payload's", () => {
    mount(
      <TopBarSection
        theme={THEME}
        contact={{ phone: "+234 800 000 0000", email: "hello@kasu.edu.ng" }}
        socials={SOCIALS}
      />
    )

    expect(anchors().map((a) => a.textContent)).toEqual(["f", "in", "x"])
  })

  it("points each badge at its own network", () => {
    mount(<TopBarSection theme={THEME} contact={{}} socials={SOCIALS} />)

    expect(anchors().map((a) => a.getAttribute("href"))).toEqual([
      SOCIALS.facebook,
      SOCIALS.linkedin,
      SOCIALS.x,
    ])
    expect(anchors().map((a) => a.getAttribute("aria-label"))).toEqual([
      "Facebook",
      "LinkedIn",
      "X",
    ])
  })

  it("draws no badge for a network the school never set", () => {
    mount(<TopBarSection theme={THEME} contact={{}} socials={SOCIALS} />)

    /* Instagram is unset; TikTok is set but has no badge in the canvas. */
    expect(text()).not.toContain("ig")
    expect(markup()).not.toContain("tiktok")
  })

  it("survives a school with no socials and no contact at all", () => {
    mount(<TopBarSection theme={THEME} contact={{}} socials={{}} />)

    expect(anchors()).toHaveLength(0)
    expect(markup()).toContain(DEEP)
  })

  it("masks the two contact icons in the accent, on the deep ground", () => {
    mount(
      <TopBarSection theme={THEME} contact={{ phone: "+234" }} socials={{}} />
    )

    expect(markup()).toContain("/site-icons/phone.svg")
    expect(markup()).toContain("/site-icons/letter.svg")
    expect(markup()).toContain(ACCENT)
  })
})

/* ------------------------------------------------------------------ header */

describe("HeaderSection", () => {
  const props = { theme: THEME, identity: IDENTITY, logoUrl: null }

  it("carries the two links SitePage::ALWAYS_ON exists for", () => {
    mount(<HeaderSection {...props} data={{}} />)

    const byHref = new Map(
      anchors().map((a) => [a.getAttribute("href"), a.textContent])
    )

    expect(byHref.get(APPLY_NOW_HREF)).toBe(APPLY_NOW)
    expect(byHref.get(STUDENT_LOGIN_HREF)).toBe(STUDENT_LOGIN)
    expect(APPLY_NOW_HREF).toBe("/register")
    expect(STUDENT_LOGIN_HREF).toBe("/learn")
  })

  it("does not fall over on a section whose data is the empty object", () => {
    mount(<HeaderSection {...props} data={{}} />)

    expect(anchors()).toHaveLength(2)
  })

  it("links a nav item with an href and not one without", () => {
    mount(
      <HeaderSection
        {...props}
        data={{ nav: [{ l: "Admissions" }, { l: "Portal", href: "/portal" }] }}
      />
    )

    /* Both labels are drawn… */
    expect(text()).toContain("Admissions")
    expect(text()).toContain("Portal")
    /* …but only the one with a destination is a link. */
    expect(anchors().map((a) => a.getAttribute("href"))).toEqual([
      "/portal",
      STUDENT_LOGIN_HREF,
      APPLY_NOW_HREF,
    ])
    expect(markup()).not.toContain('href="#"')
  })

  it("draws the lettermark and the full name when there is no logo", () => {
    mount(<HeaderSection {...props} data={{}} />)

    expect(text()).toContain(IDENTITY.short)
    expect(text()).toContain(IDENTITY.school)
    /* The underline is the accent; the mark is the theme's dark. */
    expect(styleOf(IDENTITY.short)).toContain(DARK)
  })

  it("swaps the lettermark for the logo, labelled with the school's name", () => {
    mount(<HeaderSection {...props} data={{}} logoUrl="/storage/l.png" />)

    const logo = host?.querySelector('[role="img"]')

    expect(logo?.getAttribute("aria-label")).toBe(IDENTITY.school)
    expect(logo?.getAttribute("style")).toContain("/storage/l.png")
    /* The lettermark is gone, not hidden behind it. */
    expect(text()).not.toContain(IDENTITY.short)
  })

  it("keeps the search and menu glyphs labelled and inert", () => {
    mount(<HeaderSection {...props} data={{}} />)

    const labelled = Array.from(
      host?.querySelectorAll(
        `[aria-label="${SEARCH_LABEL}"], ` + `[aria-label="${MENU_LABEL}"]`
      ) ?? []
    )

    expect(labelled).toHaveLength(2)
    /* Neither became a control: the canvas gives them nothing to do. */
    for (const el of labelled) {
      expect(el.tagName).toBe("SPAN")
      expect(el.hasAttribute("href")).toBe(false)
    }
    expect(host?.querySelectorAll("button")).toHaveLength(0)
  })
})

/* -------------------------------------------------------------------- hero */

describe("heroChromeHeight", () => {
  it("is the canvas's 42 and 75, summed over what sits above", () => {
    expect(TOP_BAR_CHROME_PX).toBe(42)
    expect(HEADER_CHROME_PX).toBe(75)
    expect(heroChromeHeight([])).toBe(0)
    expect(heroChromeHeight(["topbar"])).toBe(42)
    expect(heroChromeHeight(["header"])).toBe(75)
    expect(heroChromeHeight(["topbar", "header"])).toBe(117)
  })

  it("counts neither twice and ignores a type that is not chrome", () => {
    expect(heroChromeHeight(["tiles", "about"])).toBe(0)
  })
})

describe("HeroSection", () => {
  const NEWS = [
    { t: "Matriculation holds", d: "12 Oct" },
    { t: "New library wing", d: "3 Oct" },
    { t: "Research grant", d: "28 Sep" },
  ]

  it("reserves the viewport minus the chrome actually above it", () => {
    mount(
      <HeroSection
        theme={THEME}
        data={{ news: NEWS }}
        typesAbove={["topbar", "header"]}
      />
    )

    expect(markup()).toContain("calc(100vh - 117px)")
  })

  it("sizes the rail bar to one of n, for two different n", () => {
    /*
     * Two shapes rather than one plus a negative: the hero's own content
     * column is `width:100%` (canvas:57), so "not 100%" is not available as
     * the other side. A hardcoded width fails one of these two.
     */
    mount(
      <HeroSection
        theme={THEME}
        data={{ rail: "News", news: NEWS }}
        typesAbove={[]}
      />
    )

    expect(text()).toContain("News 1/3")
    expect(markup()).toContain("width: 33%")

    act(() => root?.unmount())
    host?.remove()

    mount(
      <HeroSection
        theme={THEME}
        data={{ rail: "News", news: [...NEWS, { t: "Fourth", d: "1 Sep" }] }}
        typesAbove={[]}
      />
    )

    expect(text()).toContain("News 1/4")
    expect(markup()).toContain("width: 25%")
    expect(markup()).not.toContain("width: 33%")
  })

  it("divides by one, not zero, when the rail holds nothing", () => {
    mount(<HeroSection theme={THEME} data={{ rail: "News" }} typesAbove={[]} />)

    expect(text()).toContain("News 1/0")
    expect(markup()).not.toContain("NaN")
    expect(markup()).not.toContain("Infinity")
  })

  it("outlines the FIRST card at 1.5px in the accent and the rest at 1px", () => {
    mount(<HeroSection theme={THEME} data={{ news: NEWS }} typesAbove={[]} />)

    const first = outerStyleOf("Matriculation holds12 Oct")
    const second = outerStyleOf("New library wing3 Oct")

    expect(first).toContain(`border: 1.5px solid ${ACCENT}`)
    expect(second).toContain("border: 1px solid rgba(255, 255, 255")
    expect(second).not.toContain("1.5px")
    expect(second).not.toContain(ACCENT)
  })

  it("keeps the canvas's alphas, which the console preview drifted", () => {
    /* Asserted in the source: happy-dom cannot tell `.2` from `.22`. The
     * docblock names both alphas, so the comments come off first. */
    const src = sourceCode("HeroSection.tsx")

    expect(src).toContain('"1px solid rgba(255,255,255,.2)"')
    expect(src).toContain("`1.5px solid ${theme.accent}`")
    expect(src).not.toContain("rgba(255,255,255,.22)")
    expect(src).not.toContain("`1px solid ${theme.accent}`")
  })

  it("falls back to the canvas's own all-news label on an EMPTY string", () => {
    /* canvas:209 uses `||`, so "" falls back where `??` would print "". */
    mount(<HeroSection theme={THEME} data={{ more: "" }} typesAbove={[]} />)

    expect(text()).toContain(HERO_MORE_FALLBACK)
  })

  it("prefers the school's own label when it set one", () => {
    mount(
      <HeroSection theme={THEME} data={{ more: "Latest" }} typesAbove={[]} />
    )

    expect(text()).toContain("Latest")
    expect(text()).not.toContain(HERO_MORE_FALLBACK)
  })

  it("draws the CTA and the all-news label as blocks, not as href=#", () => {
    mount(
      <HeroSection
        theme={THEME}
        data={{ btn: "Explore programmes", news: NEWS }}
        typesAbove={[]}
      />
    )

    expect(text()).toContain("Explore programmes")
    expect(anchors()).toHaveLength(0)
    expect(markup()).not.toContain('href="#"')
  })

  it("tints an empty hero photo with deep, which is not its soft", () => {
    mount(<HeroSection theme={THEME} data={{}} typesAbove={[]} />)

    expect(markup()).toContain(DEEP)
    expect(markup()).not.toContain(SOFT)
  })
})

/* ------------------------------------------------------------------- tiles */

describe("TilesSection", () => {
  const FOUR = [
    { label: "Admissions", icon: "diploma" },
    { label: "Faculties", icon: "library" },
    { label: "Research", icon: "test-tube" },
    { label: "Campus life", icon: "users-group-rounded" },
  ]

  it("cycles the canvas's four tones, with dark at both ends", () => {
    mount(<TilesSection theme={THEME} data={{ items: FOUR }} />)

    expect(TONES).toEqual([DARK, SOFT, DEEP, DARK])
    expect(outerStyleOf("Admissions")).toContain(DARK)
    expect(outerStyleOf("Campus life")).toContain(DARK)

    /* Tile two is the light stop. A flat `soft` for every tile — the console
     * preview's drift — would put soft here AND on tile one. */
    const second = outerStyleOf("Faculties")
    expect(second).toContain(SOFT)
    expect(second).not.toContain(DARK)
    expect(outerStyleOf("Research")).toContain(DEEP)
  })

  it("gives a tile with a photo the photo and its sibling the band", () => {
    /*
     * TWO tiles, not one: with a single tile the grid's own textContent also
     * equals "Admissions", so the outermost match would be the grid rather
     * than the tile. A second tile distinguishes them — and makes the
     * assertion two-sided, since the band must still appear next door.
     */
    mount(
      <TilesSection
        theme={THEME}
        data={{
          items: [
            { label: "Admissions", imgUrl: "/s/a.jpg" },
            { label: "Faculties" },
          ],
        }}
      />
    )

    const withPhoto = outerStyleOf("Admissions")
    const without = outerStyleOf("Faculties")

    expect(withPhoto).toContain("/s/a.jpg")
    expect(withPhoto).not.toContain("repeating-linear-gradient")
    expect(without).toContain("repeating-linear-gradient")
    expect(without).not.toContain("/s/a.jpg")
  })

  it("draws a glyph only for a tile that names one", () => {
    mount(
      <TilesSection
        theme={THEME}
        data={{ items: [{ label: "A", icon: "diploma" }, { label: "B" }] }}
      />
    )

    expect(markup()).toContain("/site-icons/diploma.svg")
    expect(markup()).not.toContain("/site-icons/.svg")
  })

  it("is not a link, because a tile carries no destination", () => {
    mount(<TilesSection theme={THEME} data={{ items: FOUR }} />)

    expect(anchors()).toHaveLength(0)
  })

  it("survives a section with no tiles at all", () => {
    mount(<TilesSection theme={THEME} data={{}} />)

    expect(markup()).toContain("minmax(220px, 1fr)")
  })
})

/* ------------------------------------------------------------------- about */

describe("AboutSection", () => {
  const DATA = {
    kicker: "WHO WE ARE",
    title: "A university for the state",
    text: "First paragraph.",
    text2: "Second paragraph.",
    btn: "Read our story",
  }

  it("sets the kicker-to-title gap at 8px, not the other sections' 6px", () => {
    mount(<AboutSection theme={THEME} data={DATA} />)

    const title = styleOf(DATA.title)

    expect(title).toContain("margin-top: 8px")
    expect(title).not.toContain("margin-top: 6px")
  })

  it("colours its own title, unlike the stats section's", () => {
    mount(<AboutSection theme={THEME} data={DATA} />)

    expect(styleOf(DATA.title)).toContain("#141B27")
    expect(styleOf(DATA.kicker)).toContain(ACCENT)
  })

  it("draws both paragraphs as the two elements the canvas draws", () => {
    mount(<AboutSection theme={THEME} data={DATA} />)

    expect(styleOf(DATA.text)).toContain("margin-top: 16px")
    expect(styleOf(DATA.text2)).toContain("margin-top: 12px")
  })

  it("bands an empty photo on the WHITE-ground helper, not the light one", () => {
    mount(<AboutSection theme={THEME} data={DATA} />)

    expect(markup()).toContain("rgba(255,255,255,.06)")
    expect(markup()).not.toContain("rgba(20,28,45,.05)")
    expect(markup()).toContain(SOFT)
  })

  it("keeps the 4 / 3 photo and its offset frame", () => {
    mount(<AboutSection theme={THEME} data={DATA} />)

    expect(markup()).toContain("aspect-ratio: 4 / 3")
    expect(markup()).toContain("#D3D9E2")
  })

  it("draws its CTA as a block, and survives an empty data object", () => {
    mount(<AboutSection theme={THEME} data={DATA} />)
    expect(text()).toContain(DATA.btn)
    expect(anchors()).toHaveLength(0)

    act(() => root?.unmount())
    host?.remove()

    mount(<AboutSection theme={THEME} data={{}} />)
    expect(markup()).toContain("aspect-ratio: 4 / 3")
  })
})

/* ------------------------------------------------------------------- stats */

describe("StatsSection", () => {
  const DATA = {
    kicker: "WHY US",
    title: "Built for outcomes",
    text: "First paragraph.",
    text2: "Second paragraph.",
    btn: "See the numbers",
    items: [
      { n: "18,400", label: "Students", icon: "users-group-rounded" },
      { n: "92%", label: "Graduate rate", icon: "diploma" },
    ],
  }

  it("leaves its title UNCOLOURED, so it inherits the section's white", () => {
    mount(<StatsSection theme={THEME} data={DATA} />)

    /*
     * canvas:99 declares no colour, unlike canvas:83's about title. An
     * earlier draft of ink.ts claimed this line was #141B27; the code was
     * always right and this is what holds it right.
     */
    expect(styleOf(DATA.title)).not.toContain("color")
    expect(styleOf(DATA.title)).toContain("margin-top: 8px")
  })

  it("inverts the CTA: white ground, near-black label", () => {
    mount(<StatsSection theme={THEME} data={DATA} />)

    const cta = styleOf(`${DATA.btn} ›`)

    expect(cta).toContain("background: #fff")
    expect(cta).toContain("color: #141B27")
    expect(cta).not.toContain(ACCENT)
  })

  it("paints soft cards on the dark ground, at the canvas's 4px radius", () => {
    mount(<StatsSection theme={THEME} data={DATA} />)

    const card = styleOf("18,400Students")

    expect(card).toContain(`background: ${SOFT}`)
    expect(card).toContain("border-radius: 4px")
    /* The photo below keeps 6px; the card's 4px is not shared with it. */
    expect(markup()).toContain("border-radius: 6px")
  })

  it("prints a figure as the free text it is", () => {
    mount(<StatsSection theme={THEME} data={DATA} />)

    expect(text()).toContain("18,400")
    expect(text()).toContain("92%")
  })

  it("masks each stat glyph in the accent at 44px", () => {
    mount(<StatsSection theme={THEME} data={DATA} />)

    expect(markup()).toContain("/site-icons/users-group-rounded.svg")
    expect(markup()).toContain("width: 44px")
  })

  it("mirrors about's frame: 16 / 10, inset from the right", () => {
    mount(<StatsSection theme={THEME} data={DATA} />)

    expect(markup()).toContain("aspect-ratio: 16 / 10")
    /* Reserialised with spaces by happy-dom; the authored `.35` is checked
     * against the source, where the literal lives. */
    expect(markup()).toContain("border: 1px solid rgba(255, 255, 255")
    expect(source("StatsSection.tsx")).toContain("rgba(255,255,255,.35)")
    /* about's light frame colour belongs to about. */
    expect(markup()).not.toContain("#D3D9E2")
  })

  it("survives a section with no figures", () => {
    mount(<StatsSection theme={THEME} data={{}} />)

    expect(markup()).toContain(DARK)
  })
})

/* ------------------------------------------- these six ship no JavaScript */

describe("every file in this half is a server component", () => {
  const FILES = [
    "components/sections/TopBarSection.tsx",
    "components/sections/HeaderSection.tsx",
    "components/sections/HeroSection.tsx",
    "components/sections/TilesSection.tsx",
    "components/sections/AboutSection.tsx",
    "components/sections/StatsSection.tsx",
    "components/SiteIcon.tsx",
    "photo.ts",
    "ink.ts",
  ]

  /*
   * `process.cwd()` and not `new URL(…, import.meta.url)`: under this vite
   * config `import.meta.url`'s pathname resolves to an absolute path that
   * does not exist on disk, which fails as ENOENT rather than as a verdict.
   */
  const read = (rel: string) =>
    readFileSync(
      path.join(process.cwd(), "src/modules/public-site", rel),
      "utf8"
    )

  /**
   * The file with its comments removed.
   *
   * THE FIRST DRAFT OF THIS SCAN FAILED ON ITS OWN SUBJECT. `HeroSection`'s
   * docblock explains, in prose, why the canvas's `ResizeObserver` was not
   * ported — and the sentence contains the characters `"use client"`. A
   * substring search over the raw file therefore reported the component as a
   * client component on the strength of a comment saying it is not one.
   *
   * The guard was wrong, not the comment: a directive is code, so the scan
   * reads code. Every assertion below runs on the stripped text, and the
   * directive is additionally required to be absent as a LEADING directive
   * rather than merely absent as a substring, which is the only position
   * where it would have any effect.
   */
  const code = (rel: string) =>
    read(rel)
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "")

  it("names files that exist and strips their comments, not their code", () => {
    expect(read(FILES[0])).toContain("export function TopBarSection")
    expect(code(FILES[0])).toContain("export function TopBarSection")
    /* The stripper really removes prose: the hero's docblock mentions the
     * directive and the stripped text must not. */
    expect(read("components/sections/HeroSection.tsx")).toContain("use client")
    expect(code("components/sections/HeroSection.tsx")).not.toContain(
      "use client"
    )
  })

  it.each(FILES)("%s declares no client boundary", (file) => {
    const src = code(file)

    expect(src).not.toContain('"use client"')
    expect(src.trimStart().startsWith('"use client"')).toBe(false)
  })

  it.each(FILES)("%s uses no hook and no browser global", (file) => {
    const src = code(file)

    expect(src).not.toMatch(/\buse(State|Effect|Ref|Memo|Callback)\s*\(/)
    expect(src).not.toMatch(/\b(window|document|localStorage)\./)
  })

  it.each(FILES)(
    "%s ports no inline outline onto a focusable element",
    (file) => {
      /* The canvas's only `outline` is its draft-selection ring (canvas:29),
       * which is a builder mechanism. The repo's focus-ring sweeps hold the
       * inline count at zero and this half adds none. */
      expect(code(file)).not.toMatch(/outline:\s*["'`]/)
    }
  )
})
