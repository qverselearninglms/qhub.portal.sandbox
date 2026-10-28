import { describe, expect, it } from "vitest"

import {
  narrowSection,
  parsePublicSiteResponse,
  publicSiteSchema,
  SITE_SECTION_DATA_SCHEMAS,
} from "."
import { SITE_SECTION_TYPES } from "../types"

/**
 * THE PARSER, AND THE ONE PROPERTY THAT DECIDES WHETHER A SCHOOL KEEPS ITS
 * PAGE.
 *
 * A published version is frozen, so the sections this parser meets were
 * written by whatever build was deployed when Publish was pressed — possibly a
 * later one than the build reading them. The assertions below are about that:
 * the two states parse, and an unknown section TYPE costs that section and
 * nothing else.
 */

/* ------------------------------------------------------------- the fixtures */

/** `PublicSiteController::NOT_LIVE`, which is B114's own sentence. */
const NOT_LIVE_MESSAGE = "This website isn't live yet."

const notLiveBody = {
  data: { live: false, message: NOT_LIVE_MESSAGE },
}

/**
 * A live body with the three sections that exercise all three shapes a
 * section has: no fields (`topbar`), a list of labels (`header`), and a
 * section photo plus a list carrying photos (`news`).
 *
 * `imgUrl` sits BESIDE `img` on both levels, which is what
 * `SitePhoto::withUrls()` does.
 */
const liveBody = {
  data: {
    live: true,
    version: 3,
    publishedAt: "2026-10-27T09:15:00+00:00",
    template: "campus",
    theme: "harmattan",
    logoPath: "school-site-logos/kasu/abc.png",
    logoUrl: "https://kasu.example/storage/school-site-logos/kasu/abc.png",
    contact: {
      phone: "0803 000 1122",
      email: "info@kasu.edu.ng",
      address: "Tafawa Balewa Way, Kaduna",
    },
    socials: { facebook: "https://facebook.com/kasu", x: "https://x.com/kasu" },
    sections: [
      { type: "topbar", data: [] },
      { type: "header", data: { nav: [{ l: "Home" }, { l: "About" }] } },
      {
        type: "news",
        data: {
          kicker: "KADUNA STATE UNIVERSITY",
          title: "News",
          btn: "See all",
          img: null,
          imgUrl: null,
          items: [
            {
              t: "Faculty of Engineering wins national design challenge",
              text: "A team of final-year students took first place.",
              d: "Oct 12, 2026",
              img: "school-site-photos/kasu/xyz.jpg",
              imgUrl:
                "https://kasu.example/storage/school-site-photos/kasu/xyz.jpg",
            },
          ],
        },
      },
    ],
  },
}

/* ------------------------------------------------------------- the two shapes */

describe("the two shapes GET /site answers", () => {
  it("parses the not-live body and keeps the server's own sentence", () => {
    const site = parsePublicSiteResponse(notLiveBody)

    expect(site).not.toBeNull()
    expect(site?.live).toBe(false)

    /*
     * THE MESSAGE IS ASSERTED BY VALUE, not merely for presence. It is
     * B114's wording and the server's constant; a parser that kept the key
     * but dropped the text would pass a truthiness check.
     */
    expect(site?.live === false ? site.message : null).toBe(NOT_LIVE_MESSAGE)
  })

  it("parses the live body with its version, theme, logo address and contact", () => {
    const site = parsePublicSiteResponse(liveBody)

    expect(site).not.toBeNull()
    expect(site?.live).toBe(true)

    if (site?.live !== true) throw new Error("expected a live site")

    expect(site.version).toBe(3)
    expect(site.publishedAt).toBe("2026-10-27T09:15:00+00:00")
    expect(site.template).toBe("campus")
    expect(site.theme).toBe("harmattan")
    expect(site.logoUrl).toBe(
      "https://kasu.example/storage/school-site-logos/kasu/abc.png"
    )
    expect(site.contact.phone).toBe("0803 000 1122")
    expect(site.contact.address).toBe("Tafawa Balewa Way, Kaduna")
    expect(site.socials).toEqual({
      facebook: "https://facebook.com/kasu",
      x: "https://x.com/kasu",
    })
  })

  it("keeps a section photo's decorated URL beside its stored path", () => {
    const site = parsePublicSiteResponse(liveBody)

    if (site?.live !== true) throw new Error("expected a live site")

    const news = site.sections.find((s) => s.type === "news")

    if (news?.type !== "news") throw new Error("expected the news section")

    const item = news.data.items?.[0]

    /*
     * BOTH, AND NOT EITHER. The path is what an orphan check compares and the
     * URL is what renders; `withUrls()` adds the second and leaves the first
     * in place, so a parse that dropped either would be wrong in a way only
     * one of the two surfaces would notice.
     */
    expect(item?.img).toBe("school-site-photos/kasu/xyz.jpg")
    expect(item?.imgUrl).toBe(
      "https://kasu.example/storage/school-site-photos/kasu/xyz.jpg"
    )
  })

  it("reads PHP's empty array as the empty object on data, socials and contact", () => {
    /*
     * NOT A HYPOTHETICAL. `TenantSite::forThisSchool()` seeds every section
     * with `data => null`, and `(array) null` encodes as `[]` — so a school
     * that published without opening the builder sends `"data": []` on all
     * twelve. `socials` and `contact` reach the wire the same way. zod 4
     * rejects `[]` for an object, so without the normalisation this body is
     * a failed parse and the school has no page.
     */
    const site = parsePublicSiteResponse({
      data: {
        ...liveBody.data,
        contact: [],
        socials: [],
        sections: [{ type: "topbar", data: [] }],
      },
    })

    if (site?.live !== true) throw new Error("expected a live site")

    expect(site.contact).toEqual({})
    expect(site.socials).toEqual({})
    expect(site.sections).toHaveLength(1)
    expect(site.sections[0]?.type).toBe("topbar")
  })

  it("fails a body that is neither shape rather than guessing a state", () => {
    expect(parsePublicSiteResponse({ data: { version: 2 } })).toBeNull()
    expect(parsePublicSiteResponse({ data: null })).toBeNull()
    expect(parsePublicSiteResponse({})).toBeNull()
    expect(parsePublicSiteResponse("not json at all")).toBeNull()
  })
})

/* ------------------------------------------------ the unknown-type property */

describe("an unknown section type is dropped, not thrown", () => {
  it("drops the unknown section and keeps every known one around it", () => {
    const body = {
      data: {
        ...liveBody.data,
        sections: [
          { type: "header", data: { nav: [{ l: "Home" }] } },
          /*
           * A SECTION TYPE THIS BUILD HAS NEVER HEARD OF, carrying data
           * shaped like nothing in `SitePage::ORDER`. The realistic cause is
           * a thirteenth type added server-side, or this web build rolled
           * back behind an API that already serves one.
           */
          { type: "sponsors", data: { logos: [{ src: "a.png" }] } },
          { type: "footer", data: { about: "Since 2005.", links: [] } },
        ],
      },
    }

    const site = parsePublicSiteResponse(body)

    /*
     * THE POINT OF THE WHOLE FILE: the parse SUCCEEDS. A throw here would
     * take the header and the footer with it — the two sections carrying the
     * only links the platform guarantees — so the school's page would vanish
     * because of one section nobody can see.
     */
    expect(site).not.toBeNull()

    if (site?.live !== true) throw new Error("expected a live site")

    expect(site.sections.map((s) => s.type)).toEqual(["header", "footer"])
  })

  it("narrows one section at a time and returns null for what it cannot draw", () => {
    /*
     * A KNOWN TYPE NARROWS, AND ITS ABSENT LIST COMES BACK AS `[]`. The hero
     * below carries no `news` key at all — a section whose rail has never been
     * edited — and the parse materialises the empty list rather than leaving
     * three spellings of "nothing here" on the object. `schemas/index.ts`'
     * `listOf` says why; asserted by value here so the normalisation cannot be
     * dropped without a red test.
     */
    expect(narrowSection({ type: "hero", data: { title: "Welcome" } })).toEqual(
      {
        type: "hero",
        data: { title: "Welcome", news: [] },
      }
    )

    // An unrecognised type.
    expect(narrowSection({ type: "sponsors", data: {} })).toBeNull()
    // No type at all.
    expect(narrowSection({ data: {} })).toBeNull()
    // Not a section.
    expect(narrowSection(null)).toBeNull()
    expect(narrowSection("header")).toBeNull()
  })

  it("never throws on any of the shapes it rejects", () => {
    /*
     * ASSERTED SEPARATELY FROM THE RETURN VALUE. "Returns null" and "does not
     * throw" are the same observation only if the call is wrapped — and the
     * caller here is a server component, where a throw is a 500 on a
     * school's front door rather than a missing section.
     */
    for (const value of [
      undefined,
      null,
      0,
      "",
      [],
      { type: 7 },
      { type: "hero", data: "a string" },
      { type: "footer", data: { links: "not a list" } },
    ]) {
      expect(() => narrowSection(value)).not.toThrow()
    }
  })

  it("holds a schema for every type the section union declares", () => {
    /*
     * THE DRIFT GUARD. `SITE_SECTION_DATA_SCHEMAS` is typed
     * `Record<SiteSectionType, …>`, so a missing key is a typecheck failure —
     * but a key present with the wrong value, or a type added to the wire and
     * not to `SITE_SECTION_TYPES`, is not. Counted here against the twelve.
     */
    expect(Object.keys(SITE_SECTION_DATA_SCHEMAS).sort()).toEqual(
      [...SITE_SECTION_TYPES].sort()
    )
    expect(SITE_SECTION_TYPES).toHaveLength(12)
  })

  it("keeps a key the server adds to a section it already knows", () => {
    /*
     * The same tolerance one level down: a new FIELD on a known section must
     * not fail the section, for the same reason a new section must not fail
     * the page.
     */
    const section = narrowSection({
      type: "about",
      data: { title: "About", subtitle: "a field this build has never seen" },
    })

    expect(section?.type).toBe("about")
    expect(section?.data).toMatchObject({ title: "About" })
  })
})

/* ----------------------------------------------------- the schema's own shape */

describe("the exported schema", () => {
  it("accepts each state directly, not only through the envelope", () => {
    expect(
      publicSiteSchema.safeParse({ live: false, message: NOT_LIVE_MESSAGE })
        .success
    ).toBe(true)
    expect(publicSiteSchema.safeParse(liveBody.data).success).toBe(true)
  })

  it("refuses a live body with no version", () => {
    const { version: _version, ...rest } = liveBody.data

    expect(publicSiteSchema.safeParse(rest).success).toBe(false)
  })
})
