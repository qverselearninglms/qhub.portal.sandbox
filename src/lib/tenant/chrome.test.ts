import { describe, expect, it } from "vitest"

import {
  chromeFor,
  drawsHost,
  drawsLettermark,
  learningTitle,
  SCHOOL_NOT_FOUND,
  SIGN_IN_TILE_INK,
  signInErrorLine,
  staffEmailPlaceholder,
} from "@/lib/tenant/chrome"
import type { TenantBranding } from "@/lib/tenant/types"

/**
 * The institution's chrome comes from its public record: no seed school, no
 * seed host, no seed domain.
 */

const codePoints = (s: string) => [...s].map((c) => c.codePointAt(0))

const tenant = (over: Partial<TenantBranding> = {}): TenantBranding => ({
  name: "University of Lagos",
  slug: "unilag",
  logoUrl: null,
  supportEmail: null,
  supportPhone: null,
  staffEmailDomain: "unilag.edu.ng",
  shortName: "UNILAG",
  lettermark: "UL",
  linkHost: "unilag.qhub.qverselearning.org",
  ...over,
})

// Code points extracted from README37:1186-1187 (bundle 60 D12 FALLBACK) by
// script, the line wrap collapsed to one space. Bundle 62 ruling 10
// (README38:1348-1349) and IP38:2217 ("you@" + "your school's domain") extract
// to the same code points.
const FALLBACK = [
  121, 111, 117, 64, 121, 111, 117, 114, 32, 115, 99, 104, 111, 111, 108, 39,
  115, 32, 100, 111, 109, 97, 105, 110,
]

describe("staffEmailPlaceholder", () => {
  it("puts the address on the institution's domain rule", () => {
    // IP38:2217 draws "you@" + the domain rule on the sign-in card (IP38:66)
    // and the forgot card (IP38:162) alike.
    expect(staffEmailPlaceholder("unilag.edu.ng")).toBe("you@unilag.edu.ng")
  })

  it("names no school when no rule is set", () => {
    expect(codePoints(staffEmailPlaceholder(null))).toEqual(FALLBACK)
    expect(codePoints(staffEmailPlaceholder(undefined))).toEqual(FALLBACK)
    expect(codePoints(staffEmailPlaceholder())).toEqual(FALLBACK)
  })

  it("treats a blank rule as no rule, never 'you@'", () => {
    expect(codePoints(staffEmailPlaceholder(""))).toEqual(FALLBACK)
    expect(codePoints(staffEmailPlaceholder("  "))).toEqual(FALLBACK)
  })
})

describe("learningTitle", () => {
  it("is the short name and ' Learning' (SA37:152, STUDENT HEADER)", () => {
    const title = learningTitle({
      name: "University of Lagos",
      shortName: "UNILAG",
    })

    expect(title).toBe("UNILAG Learning")
    // " Learning" code points extracted from SA37:152 by script.
    expect(codePoints(title).slice("UNILAG".length)).toEqual([
      32, 76, 101, 97, 114, 110, 105, 110, 103,
    ])
  })

  it("falls back to the full name when no short name is set", () => {
    expect(
      learningTitle({ name: "University of Lagos", shortName: null })
    ).toBe("University of Lagos Learning")
    expect(learningTitle({ name: "University of Lagos" })).toBe(
      "University of Lagos Learning"
    )
  })
})

describe("chromeFor", () => {
  it("is null with no institution, so no identity block is drawn", () => {
    expect(chromeFor(null)).toBeNull()
  })

  it("carries the name, short name, link host, lettermark, title and placeholder", () => {
    expect(chromeFor(tenant())).toEqual({
      school: "University of Lagos",
      // Both forms, because drawn copy asks for both: the Payments and
      // Accommodation cards name the institution in full, while B176's
      // Messaging copy reads mid-clause ("Not on UNILAG's plan") and the
      // canvas writes it as {{ subSchool }}.
      short: "UNILAG",
      host: "unilag.qhub.qverselearning.org",
      lettermark: "UL",
      learningTitle: "UNILAG Learning",
      staffEmailPlaceholder: "you@unilag.edu.ng",

      /*
       * B219 §25 ask 4 adds both, and BOTH BELONG IN THIS ASSERTION even
       * though the fixture leaves them null — that is what pinning a key set
       * is for. A chrome that gained two fields without this case gaining them
       * is two fields nobody is checking, and the applicant's nav reads one of
       * them to decide whether to draw the school's mark at all.
       */
      logoUrl: null,
      accent: null,
    })
  })

  /*
   * THE ONE RULE WORTH ITS OWN CASE: a school that has not uploaded a mark
   * gets null, and the applicant's nav draws its name instead. The behaviour
   * being removed was falling back to the PLATFORM's logo, so null must reach
   * the caller rather than being filled in here.
   */
  it("passes the school's own logo and accent through, null included", () => {
    expect(chromeFor(tenant())?.logoUrl).toBeNull()
    expect(chromeFor(tenant())?.accent).toBeNull()

    expect(
      chromeFor(tenant({ logoUrl: "https://cdn.example/unilag.png" }))?.logoUrl
    ).toBe("https://cdn.example/unilag.png")

    expect(
      chromeFor(tenant({ branding: { colors: { primary: "#1D5FBF" } } }))
        ?.accent
    ).toBe("#1D5FBF")
  })

  /*
   * AND `sidebar` IS NOT THE ACCENT. It is the staff rail's colour; reading it
   * here would tint an applicant's nav with a surface they never see.
   */
  it("does not take the sidebar colour as the accent", () => {
    expect(
      chromeFor(tenant({ branding: { colors: { sidebar: "#101828" } } }))
        ?.accent
    ).toBeNull()
  })

  it("shows no host when the institution has no primary domain", () => {
    expect(chromeFor(tenant({ linkHost: null }))?.host).toBe("")
    expect(chromeFor(tenant({ linkHost: undefined }))?.host).toBe("")
  })

  it("passes the API's lettermark through, '' included", () => {
    expect(chromeFor(tenant({ lettermark: "AU" }))?.lettermark).toBe("AU")
    expect(chromeFor(tenant({ lettermark: "" }))?.lettermark).toBe("")
    // A cached response from before the field shipped.
    expect(chromeFor(tenant({ lettermark: undefined }))?.lettermark).toBe("")
  })

  it("falls back per field when the tenant has no short name or domain", () => {
    const chrome = chromeFor(
      tenant({ shortName: null, staffEmailDomain: null })
    )

    expect(chrome?.learningTitle).toBe("University of Lagos Learning")
    // The full name stands in, so a school that never set a short name reads
    // "Not on University of Lagos's plan" rather than "Not on 's plan".
    expect(chrome?.short).toBe("University of Lagos")
    expect(codePoints(chrome?.staffEmailPlaceholder ?? "")).toEqual(FALLBACK)
  })
})

describe("drawsHost", () => {
  it("draws the address line when the institution has one", () => {
    expect(drawsHost({ host: "unilag.qhub.qverselearning.org" })).toBe(true)
  })

  it("collapses the line with no primary domain (bundle 62 ruling 6e)", () => {
    expect(drawsHost({ host: "" })).toBe(false)

    const noDomain = chromeFor(tenant({ linkHost: null }))
    expect(noDomain !== null && drawsHost(noDomain)).toBe(false)
  })
})

describe("signInErrorLine", () => {
  const chrome = chromeFor(tenant())

  it("is empty for a resolved school with nothing to say", () => {
    expect(signInErrorLine("", chrome)).toBe("")
  })

  it("says the address belongs to no school when none resolved (6c)", () => {
    expect(signInErrorLine("", null)).toBe(SCHOOL_NOT_FOUND)
  })

  it("shows the card's own line first, school or not", () => {
    expect(signInErrorLine("Enter your work email.", chrome)).toBe(
      "Enter your work email."
    )
    expect(signInErrorLine("Enter your work email.", null)).toBe(
      "Enter your work email."
    )
  })

  // Code points extracted from README38:1335-1337 (bundle 62 ruling 6c) by
  // script, the line wrap collapsed to one space.
  it("is the ruled school-not-found line, code point for code point", () => {
    expect(codePoints(SCHOOL_NOT_FOUND)).toEqual([
      84, 104, 97, 116, 32, 97, 100, 100, 114, 101, 115, 115, 32, 100, 111, 101,
      115, 110, 39, 116, 32, 98, 101, 108, 111, 110, 103, 32, 116, 111, 32, 97,
      32, 115, 99, 104, 111, 111, 108, 32, 111, 110, 32, 81, 118, 101, 114, 115,
      101, 46, 32, 67, 104, 101, 99, 107, 32, 116, 104, 101, 32, 97, 100, 100,
      114, 101, 115, 115, 32, 121, 111, 117, 114, 32, 115, 99, 104, 111, 111,
      108, 32, 103, 97, 118, 101, 32, 121, 111, 117, 46,
    ])
  })
})

describe("SIGN_IN_TILE_INK", () => {
  it("is the accent SA38:54 draws on the white tile, never the navy", () => {
    // Extracted from SA38:54 by script (bundle 62 ruling 7 strikes #0E2A55).
    expect(SIGN_IN_TILE_INK).toBe("#1D5FBF")
  })
})

describe("drawsLettermark", () => {
  it("draws the tile when the institution has initials", () => {
    expect(drawsLettermark({ lettermark: "UL" })).toBe(true)
  })

  it("draws no empty tile, on any card", () => {
    // A name with no significant word, or a cached record from before the
    // field shipped: chromeFor gives "" for both.
    expect(drawsLettermark({ lettermark: "" })).toBe(false)

    const cached = chromeFor(tenant({ lettermark: undefined }))
    expect(cached !== null && drawsLettermark(cached)).toBe(false)
  })
})
