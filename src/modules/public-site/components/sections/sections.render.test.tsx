// @vitest-environment happy-dom
import { readFileSync } from "node:fs"
import path from "node:path"

import { act, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { NO_PROGRAMMES, OFFLINE_WITHHELD, READ_MORE } from "../../drawn"
import { siteTheme } from "../../theme"
import { AnnouncementsSection } from "./AnnouncementsSection"
import { FooterSection } from "./FooterSection"
import { NewsSection } from "./NewsSection"
import { ProgrammesSection } from "./ProgrammesSection"
import { TestimonialsSection } from "./TestimonialsSection"
import { TrainingSection } from "./TrainingSection"

/**
 * THE SIX SECTIONS MOUNT, AND THE FOUR THINGS ABOUT THEM A TYPECHECK CANNOT
 * SEE.
 *
 * `tsc` proves the props line up. It says nothing about whether a section
 * throws on mount, whether the paging the canvas draws arrows for actually
 * moves, which cards a tab selects, or which of two photo bands an empty slot
 * gets. Those are the four this suite holds, on a public page that no visitor
 * can sign in to report a blank screen from.
 *
 * EVERY ASSERTION ON A PAGED LIST IS TWO-SIDED. "Page 1 shows story 1" passes
 * on a component that renders all seven stories; only "and does not show
 * story 4" fails it. The same shape is used on the programme tabs, where a
 * filter that did nothing would otherwise go green.
 *
 * THE DRAWN COPY IS ASSERTED BY ITS CONSTANT, not by a retyped string: a test
 * that spelled "Read more →" itself would pass while `drawn.ts` drifted. The
 * canvas is the authority on the value and `drawn.ts` is the lift of it, so a
 * change to either reddens here.
 *
 * ===================================================================
 * TWO THINGS happy-dom DOES TO INLINE CSS, WHICH ARE NOT THE COMPONENTS'
 * DOING
 * ===================================================================
 * `clamp()` IS DROPPED. happy-dom's declaration parser rejects a nested
 * `clamp(…, calc(…), …)` and the property never reaches the element, so the
 * testimonial badge's `right` and three sections' `clamp()` type scales are
 * INVISIBLE to a DOM assertion here. Browsers set all of them. The one that
 * matters — the badge's viewport-driven offset, which the console's lift
 * flattened — is pinned against the component's own source instead, and
 * `drawn()` is never used for it.
 *
 * A MULTI-LAYER `background` COMES BACK WITHOUT ITS COMMA. happy-dom
 * serialises `repeating-linear-gradient(…), #D8DDE5` as
 * `repeating-linear-gradient(…) #D8DDE5`. So the band assertions below look
 * for one side or the other and never the whole shorthand — and nobody should
 * "fix" the comma out of `site-photo.ts` on the strength of a serialised
 * string.
 */

const THEME = siteTheme("harmattan")

/**
 * React only lets `act()` drive a render when the environment says it may,
 * and `globalThis` carries no declaration for that flag — so it is reached
 * through a narrow cast rather than by augmenting the global type from a test
 * file. Same shape as `app/(platform)/platform/signin/page.test.tsx:132`.
 */
const actEnv = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }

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

beforeEach(() => {
  actEnv.IS_REACT_ACT_ENVIRONMENT = true
})

afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  host = null
  root = null
})

const text = () => host?.textContent ?? ""
const markup = () => host?.innerHTML ?? ""

/**
 * Every inline style on the subtree, read from the ATTRIBUTES rather than out
 * of `innerHTML`: serialised markup HTML-escapes the quotes inside a
 * `url("…")`, so a photo address searched for in `innerHTML` can never match.
 *
 * Case-folded too, because happy-dom echoes a hex as authored in a shorthand
 * it cannot parse and lower-cases the ones it can. The CASE of a colour is
 * not what any of these tests is about.
 */
const styles = () =>
  Array.from(host?.querySelectorAll<HTMLElement>("*") ?? [])
    .map((element) => element.getAttribute("style") ?? "")
    .join("\n")

const drawn = (needle: string) =>
  styles().toUpperCase().includes(needle.toUpperCase())

const sourceOf = (file: string) =>
  readFileSync(
    path.resolve(
      process.cwd(),
      `src/modules/public-site/components/sections/${file}`
    ),
    "utf8"
  )

const buttons = () => Array.from(host?.querySelectorAll("button") ?? [])

const press = (label: string) => {
  const button = buttons().find((b) => b.getAttribute("aria-label") === label)
  expect(button, `no control labelled "${label}"`).toBeTruthy()
  act(() => button!.click())
}

const pressText = (label: string) => {
  const button = buttons().find((b) => b.textContent?.includes(label))
  expect(button, `no button reading "${label}"`).toBeTruthy()
  act(() => button!.click())
}

/** The element drawing a given icon mask, and its own inline style. */
const iconStyle = (name: string) =>
  Array.from(host?.querySelectorAll("span") ?? [])
    .map((span) => span.getAttribute("style") ?? "")
    .find((style) => style.includes(`/site-icons/${name}.svg`))

/** n stories, each distinguishable from every other. */
const stories = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    t: `Story ${i + 1}`,
    text: `Summary ${i + 1}`,
    d: `Date ${i + 1}`,
    img: null,
    imgUrl: null,
  }))

describe("NewsSection", () => {
  it("draws three stories at a time and not the rest", () => {
    mount(<NewsSection data={{ items: stories(7) }} theme={THEME} />)

    expect(text()).toContain("Story 1")
    expect(text()).toContain("Story 3")
    expect(text()).not.toContain("Story 4")
    expect(text()).not.toContain("Story 7")
  })

  it("pages forward, keeps a short last page, and wraps round", () => {
    mount(<NewsSection data={{ items: stories(7) }} theme={THEME} />)

    press("Next")
    expect(text()).toContain("Story 4")
    expect(text()).toContain("Story 6")
    expect(text()).not.toContain("Story 1")
    expect(text()).not.toContain("Story 7")

    // 7 at 3 a page: the third page holds one. Nothing pads it.
    press("Next")
    expect(text()).toContain("Story 7")
    expect(text()).not.toContain("Story 6")

    press("Next")
    expect(text()).toContain("Story 1")
    expect(text()).not.toContain("Story 7")
  })

  it("wraps BACKWARDS off the first page, as canvas:202's double modulo does", () => {
    mount(<NewsSection data={{ items: stories(7) }} theme={THEME} />)

    // A clamped pager would stay on story 1 here, with both arrows drawn
    // enabled and nothing on the page to say one of them is dead.
    press("Previous")
    expect(text()).toContain("Story 7")
    expect(text()).not.toContain("Story 1")
  })

  it("draws the per-card link once per card, and the section CTA once", () => {
    mount(
      <NewsSection
        data={{
          kicker: "NEWSROOM",
          title: "Latest",
          btn: "All news",
          items: stories(3),
        }}
        theme={THEME}
      />
    )

    expect(text().split(READ_MORE)).toHaveLength(4)
    expect(text()).toContain("NEWSROOM")
    expect(text()).toContain("Latest")
    expect(text()).toContain("All news")
  })

  it("gives a filled slot the photo and an empty one the lite band", () => {
    mount(
      <NewsSection
        data={{
          items: [
            { t: "With", imgUrl: "https://cdn.example.test/one.jpg" },
            { t: "Without", imgUrl: null },
          ],
        }}
        theme={THEME}
      />
    )

    expect(drawn('url("https://cdn.example.test/one.jpg")')).toBe(true)
    // canvas:199's band: dark-on-light over #D8DDE5, no theme colour in it.
    expect(drawn("rgba(20,28,45,.05)")).toBe(true)
    expect(drawn("#D8DDE5")).toBe(true)
  })

  it("survives a section whose data is the empty object", () => {
    mount(<NewsSection data={{}} theme={THEME} />)

    expect(buttons()).toHaveLength(2)
    expect(text()).not.toContain(OFFLINE_WITHHELD)
  })
})

describe("AnnouncementsSection", () => {
  it("draws four at a time", () => {
    mount(<AnnouncementsSection data={{ items: stories(6) }} theme={THEME} />)

    expect(text()).toContain("Story 4")
    expect(text()).not.toContain("Story 5")
  })

  it("tints an empty panel with the lite band and NOT the themed one", () => {
    /*
     * The discriminating case for canvas:213's dead branch. Both disjuncts of
     * `n.img.phOn || !d.items[i]` are permanently false, so what the canvas
     * DRAWS is `lite` — the grey band.
     *
     * The two bands are told apart by their gradient and not by their base
     * colour: `tones[0]` IS `theme.dark`, which is also this section's own
     * background, so a base-colour assertion could not discriminate at all.
     * `rgba(255,255,255,.06)` is `ph()`'s light-on-dark gradient and appears
     * nowhere in `lite()`.
     */
    mount(<AnnouncementsSection data={{ items: stories(1) }} theme={THEME} />)

    expect(drawn("#D8DDE5")).toBe(true)
    expect(drawn("rgba(20,28,45,.05)")).toBe(true)
    expect(drawn("rgba(255,255,255,.06)")).toBe(false)
  })

  it("keeps the card's two independent angles", () => {
    mount(<AnnouncementsSection data={{ items: stories(1) }} theme={THEME} />)

    expect(drawn("polygon(22% 0, 100% 0, 100% 100%, 0 100%)")).toBe(true)
    expect(drawn("skewX(-12deg)")).toBe(true)
  })
})

describe("ProgrammesSection", () => {
  const data = {
    kicker: "ACADEMICS",
    title: "Programmes",
    lv1: "Degree",
    lv2: "Diploma",
    lv3: "",
    items: [
      { name: "Law", lv: "1", icon: "scale" },
      { name: "Medicine", lv: "1", icon: "stethoscope" },
      { name: "Nursing", lv: "2", icon: "case-round" },
      { name: "Unassigned", lv: null, icon: "book-bookmark" },
    ],
  }

  it("opens on tab 1 and draws only that level", () => {
    mount(<ProgrammesSection data={data} theme={THEME} />)

    expect(text()).toContain("Law")
    expect(text()).toContain("Medicine")
    expect(text()).not.toContain("Nursing")
  })

  it("does not draw a tab whose label the school left empty", () => {
    mount(<ProgrammesSection data={data} theme={THEME} />)

    expect(buttons()).toHaveLength(2)
    expect(text()).toContain("Degree")
    expect(text()).toContain("Diploma")
  })

  it("counts per level, singular and plural, and counts no level for an unset lv", () => {
    mount(<ProgrammesSection data={data} theme={THEME} />)

    expect(text()).toContain("(2 programmes)")
    expect(text()).toContain("(1 programme)")
    // "Unassigned" is in neither count and, below, in neither tab.
    expect(text()).not.toContain("(3 programmes)")
    expect(text()).not.toContain("Unassigned")
  })

  it("switches the grid when a tab is pressed", () => {
    mount(<ProgrammesSection data={data} theme={THEME} />)

    pressText("Diploma")
    expect(text()).toContain("Nursing")
    expect(text()).not.toContain("Law")
    expect(text()).not.toContain("Unassigned")
  })

  it("says the empty sentence only on an empty level", () => {
    mount(<ProgrammesSection data={data} theme={THEME} />)
    expect(text()).not.toContain(NO_PROGRAMMES)

    mount(
      <ProgrammesSection
        data={{ lv1: "Degree", items: [{ name: "Nursing", lv: "2" }] }}
        theme={THEME}
      />
    )
    expect(text()).toContain(NO_PROGRAMMES)
  })

  it("draws a programme card as a non-link, since nothing says where it goes", () => {
    mount(<ProgrammesSection data={data} theme={THEME} />)

    expect(host?.querySelectorAll("a")).toHaveLength(0)
    expect(markup()).not.toContain('href="#"')
  })
})

describe("TrainingSection", () => {
  it("draws the two meta icons in the theme's dark stop, not the row's ink", () => {
    mount(
      <TrainingSection
        data={{
          items: [
            {
              t: "Data skills",
              text: "Twelve weeks",
              d: "12 Jan",
              dur: "12 weeks",
            },
          ],
        }}
        theme={THEME}
      />
    )

    expect(text()).toContain("12 Jan")
    expect(text()).toContain("12 weeks")

    /*
     * Asserted on the icon's OWN style and not on the page's markup: the
     * section's background is `theme.dark` too, so a page-wide search for that
     * hex would pass however the icons were filled. canvas:142 is the one
     * place an icon and the text beside it are deliberately different
     * colours — #3B4554 on the row, the theme's dark stop in the mask.
     */
    const calendar = iconStyle("calendar")
    expect(calendar, "no calendar icon drawn").toBeTruthy()
    expect(calendar?.toUpperCase()).toContain(THEME.dark.toUpperCase())
    expect(calendar?.toUpperCase()).not.toContain("#3B4554")
    expect(iconStyle("clock-circle"), "no duration icon drawn").toBeTruthy()
  })

  it("draws no per-card link, because a course carries none", () => {
    mount(<TrainingSection data={{ items: stories(1) }} theme={THEME} />)

    expect(text()).not.toContain(READ_MORE)
  })
})

describe("TestimonialsSection", () => {
  const data = {
    title: "Voices",
    items: [
      {
        name: "Aisha",
        role: "Final year, Law",
        quote: "The library never closes.",
      },
      { name: "Bala", role: "Alumnus", quote: "I came back to teach." },
    ],
  }

  it("draws one voice at a time, in the canvas's quote marks", () => {
    mount(<TestimonialsSection data={data} theme={THEME} />)

    expect(text()).toContain("“The library never closes.”")
    expect(text()).not.toContain("I came back to teach.")
  })

  it("pages to the next voice", () => {
    mount(<TestimonialsSection data={data} theme={THEME} />)

    press("Next")
    expect(text()).toContain("Bala")
    expect(text()).not.toContain("Aisha")
  })

  it("keeps the viewport-driven badge offset rather than a flat one", () => {
    /*
     * Pinned against the source, because happy-dom drops the declaration
     * (see this file's head). The console's own lift of this canvas flattened
     * canvas:152 to `right: 12`, which is right for a narrow preview pane and
     * wrong on a full-width public page — so the literal is worth holding.
     */
    expect(sourceOf("TestimonialsSection.tsx")).toContain(
      "clamp(-70px, calc(380px - 100vw), 12px)"
    )
  })

  it("draws no name badge and no quote marks when the page holds nothing", () => {
    mount(<TestimonialsSection data={{ title: "Voices" }} theme={THEME} />)

    expect(text()).toContain("Voices")
    expect(text()).not.toContain("“")
    // The portrait is still drawn, soft-tinted, as canvas:215's fallback does.
    expect(drawn(THEME.soft)).toBe(true)
    expect(drawn("rgba(255,255,255,.06)")).toBe(true)
  })
})

describe("FooterSection", () => {
  const identity = { school: "Kaduna State University", short: "KASU" }

  const render = (
    links: ReadonlyArray<{ l?: string | null; href?: string | null }> = []
  ) =>
    mount(
      <FooterSection
        data={{ about: "Since 2004.", links }}
        theme={THEME}
        contact={{
          phone: "0803 000 1122",
          email: "info@kasu.edu.ng",
          address: null,
        }}
        identity={identity}
      />
    )

  const hrefs = () =>
    Array.from(host?.querySelectorAll("a") ?? []).map((a) =>
      a.getAttribute("href")
    )

  it("carries the two links the platform guarantees", () => {
    render()

    expect(hrefs()).toContain("/register")
    expect(hrefs()).toContain("/learn")
  })

  it("draws the school's own names, which came from the second read", () => {
    render()

    expect(text()).toContain("KASU")
    expect(text()).toContain("© 2026 Kaduna State University")
    expect(text()).toContain("Powered by Qverse")
  })

  it("omits a contact line the school never set, rather than printing nothing", () => {
    render()

    expect(text()).toContain("0803 000 1122")
    expect(text()).toContain("info@kasu.edu.ng")
    expect(text()).not.toContain("null")
    expect(text()).not.toContain("undefined")
  })

  it("links a quick link that has an href and not one that does not", () => {
    render([{ l: "Admissions", href: "/admissions" }, { l: "Library" }])

    expect(hrefs()).toContain("/admissions")
    expect(text()).toContain("Library")
    expect(hrefs()).not.toContain("#")
    expect(hrefs()).not.toContain(null)
  })

  it("is the one of the six that ships no client bundle", () => {
    // No state anywhere in it, and the two guaranteed links have to work with
    // scripting off.
    expect(sourceOf("FooterSection.tsx").startsWith('"use client"')).toBe(false)
    expect(sourceOf("NewsSection.tsx").startsWith('"use client"')).toBe(true)
  })
})
