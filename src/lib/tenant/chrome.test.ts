import { describe, expect, it } from "vitest"

import {
  chromeFor,
  drawsLettermark,
  learningTitle,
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
// script, the line wrap collapsed to one space.
const FALLBACK = [
  121, 111, 117, 64, 121, 111, 117, 114, 32, 115, 99, 104, 111, 111, 108, 39,
  115, 32, 100, 111, 109, 97, 105, 110,
]

describe("staffEmailPlaceholder", () => {
  it("puts the address on the institution's domain rule", () => {
    // IP37:66 draws "you@unilag.edu.ng" for the unilag fixture.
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

  it("carries the name, link host, lettermark, title and placeholder", () => {
    expect(chromeFor(tenant())).toEqual({
      school: "University of Lagos",
      host: "unilag.qhub.qverselearning.org",
      lettermark: "UL",
      learningTitle: "UNILAG Learning",
      staffEmailPlaceholder: "you@unilag.edu.ng",
    })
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
    expect(codePoints(chrome?.staffEmailPlaceholder ?? "")).toEqual(FALLBACK)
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
