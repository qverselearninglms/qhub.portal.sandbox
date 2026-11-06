// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
  SiteIdentity,
  pillCopy,
  schoolHeadline,
  siteHeadline,
} from "./SiteIdentity"
import type { Site } from "../types"

/**
 * THE HEADER'S IDENTITY — `Website Builder.dc.html:30-31`.
 *
 * Shared by the builder's own header and the institution drawer's Website
 * signpost, because two copies of a status pill is two answers to "is this
 * school's site live" and the one in the pane an operator glances at would be
 * the one to go stale.
 *
 * ===================================================================
 * WHAT THIS SUITE IS ANSWERABLE FOR
 * ===================================================================
 * The pill's three states already have cases in `WebsiteBuilder.test.tsx`,
 * which drives them through the real screen. What had NONE was the
 * treatment: five of :31's six values had drifted, and the mono runs asked
 * for a variable this app does not define — so every one of them rendered in
 * the system face. Both are style, both were invisible to every suite, and
 * both are what this file reads.
 */
const site = (over: Partial<Site> = {}): Site =>
  ({
    template: "campus",
    templates: ["campus"],
    theme: "harmattan",
    themes: ["harmattan"],
    logoPath: null,
    logoUrl: null,
    shortName: "KASU",
    schoolName: "Kaduna State University",
    contact: { phone: null, email: null, address: null },
    socials: {},
    liveVersion: null,
    status: "DRAFT_NOT_LIVE",
    draftSavedAt: null,
    hasUnpublishedChanges: false,
    sections: [],
    domain: {
      instant: { host: "kasu.qhub.qverselearning.org", enabled: true },
      custom: null,
    },
    checklist: [],
    versions: [],
    ...over,
  }) as unknown as Site

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

const mount = async (over: Partial<Site> = {}, headline = "a headline") => {
  await act(async () => {
    root.render(<SiteIdentity site={site(over)} headline={headline} />)
  })
}

beforeEach(() => {
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

const pill = () => host.querySelector("span")

describe("the status pill's own treatment, :31", () => {
  /*
   * THE DRAWN VALUES. `font-family:'Geist Mono'; font-size:9.5px;
   * letter-spacing:.07em; padding:4px 10px; border-radius:999px` — against a
   * shipped 11px at weight 700 and .04em with padding 4/9 and no mono.
   */
  it("is 9.5px of tracked mono, at the drawn padding", async () => {
    await mount()

    const style = pill()?.getAttribute("style") ?? ""

    expect(style).toContain("font-size: 9.5px")
    expect(style).toContain("letter-spacing: 0.07em")
    expect(style).toContain("padding: 4px 10px")
    expect(style).toContain("border-radius: 999px")
    expect(style).toContain("var(--font-mono)")
  })

  /*
   * NO EDGE, which is the one that mattered. The drawn pill is a tinted
   * ground; an edge on a 999px capsule beside a card that also has one reads
   * as a control — something to press — rather than as a state.
   */
  it("has no border, and is not set in bold", async () => {
    await mount()

    const style = pill()?.getAttribute("style") ?? ""

    expect(style).not.toContain("border:")
    expect(style).not.toContain("border-color")
    expect(style).not.toContain("font-weight")
  })

  /*
   * THE TONES ARE UNCHANGED. The treatment moved; which colour each of
   * B114's three states takes did not, and these are the values the Fee
   * collection header's own pill shares.
   */
  it("keeps each state's own tone", async () => {
    await mount({ status: "LIVE", liveVersion: 4 } as Partial<Site>)
    expect(pill()?.getAttribute("style")).toContain("color: var(--accent)")

    await mount({
      status: "LIVE_WITH_UNPUBLISHED_CHANGES",
      liveVersion: 4,
    } as Partial<Site>)
    expect(pill()?.getAttribute("style")).toContain("color: var(--warn)")

    await mount()
    expect(pill()?.getAttribute("style")).toContain("color: var(--txt3)")
  })

  it("still says B114's own three sentences", () => {
    expect(pillCopy(site()).text).toBe("DRAFT · NOT LIVE")
    expect(
      pillCopy(site({ status: "LIVE", liveVersion: 4 } as Partial<Site>)).text
    ).toBe("V4 LIVE")
    expect(
      pillCopy(
        site({
          status: "LIVE_WITH_UNPUBLISHED_CHANGES",
          liveVersion: 4,
        } as Partial<Site>)
      ).text
    ).toBe("V4 LIVE · CHANGES UNPUBLISHED")
  })
})

describe("the address line, :30", () => {
  /*
   * A VARIABLE THIS APP DOES NOT DEFINE. Both mono runs here read
   * `var(--mono, ui-monospace)`, and nothing anywhere defines `--mono` —
   * `app/layout.tsx` publishes the Next font as `--font-mono`. So the
   * address and the pill both rendered in the system face, which no suite
   * could see and no screenshot would have named.
   */
  it("is set in the font this app actually loads", async () => {
    await mount()

    const address = Array.from(host.querySelectorAll("div")).find(
      (d) => d.textContent === "kasu.qhub.qverselearning.org"
    )
    const style = address?.getAttribute("style") ?? ""

    expect(style).toContain("var(--font-mono)")
    expect(style).not.toContain("--mono,")
    // :30 — 11.5px at `--txt3`, two pixels under the headline.
    expect(style).toContain("font-size: 11.5px")
    expect(style).toContain("margin-top: 2px")
  })
})

describe("the headline, :30 — two surfaces, one pill (B167 §1)", () => {
  /*
   * THE BUILDER DRAWS THE SCHOOL'S NAME. `Website Builder.dc.html:30` draws
   * `{{ school }}` there, and the shipped header composed the template and
   * the theme instead — because `TenantSiteService::show()` served no name at
   * all, so there was nothing else it could say.
   */
  it("gives the builder the school's name", () => {
    expect(schoolHeadline(site())).toBe("Kaduna State University")
  })

  /*
   * AND THE DRAWER KEEPS THE COMPOSED LINE, because the drawer's own header
   * already names the school a few pixels above its Website signpost. The
   * name there would be the same fact twice on one pane.
   */
  it("leaves the drawer's signpost its template and theme", () => {
    expect(siteHeadline(site())).toBe("Campus · Harmattan theme")
  })

  /*
   * THE PAIR IS THE POINT, and asserting either alone would not carry it.
   * Both are one-expression functions over the same `site`, so a change that
   * collapsed the two surfaces onto one headline — the thing B167 §1 was
   * asked to settle and decided against — would leave both cases above green
   * if they were written against a single helper.
   */
  it("says two different things about the same school", () => {
    expect(schoolHeadline(site())).not.toBe(siteHeadline(site()))
  })

  /*
   * AND THE ELEMENT DRAWS WHAT IT IS HANDED — 14/600, per :30. The component
   * takes the headline as a prop rather than choosing by a surface flag,
   * which is only safe if it has no opinion of its own left.
   */
  it("prints the caller's headline at the drawn weight", async () => {
    await mount({}, "Kaduna State University")

    const line = Array.from(host.querySelectorAll("div")).find(
      (d) => d.textContent === "Kaduna State University"
    )

    expect(line, "the headline element").toBeTruthy()
    expect(line?.getAttribute("style")).toContain("font-size: 14px")
    expect(line?.getAttribute("style")).toContain("font-weight: 600")

    /*
      AND NOTHING ELSE OF ITS OWN. The composed line was hard-coded here
      before; if any of it survived, the header would show both.
    */
    expect(host.textContent).not.toContain("Campus")
    expect(host.textContent).not.toContain("theme")
  })
})
