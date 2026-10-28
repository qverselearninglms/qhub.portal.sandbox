import { describe, expect, it } from "vitest"

import { sitePhotoFill, sitePhotoFillLight } from "../photo"
import { siteLitePhotoBand, sitePhotoBand } from "./site-photo"

/**
 * A SCHOOL'S PHOTO ADDRESS REACHES A CSS STRING, AND IT HAS TO BE ESCAPED.
 *
 * These two helpers built `url("<the address>")` by interpolating it raw,
 * while `photo.ts` — written by the other half of the same lift — ran it
 * through `siteCssUrl()` first. Five sections import from here (news,
 * announcements, programmes, training, testimonials) and rendered a school's
 * photos unescaped; the upper sections did not. A `"` in a stored path closed
 * the CSS string early:
 *
 *   url("/s/a.jpg";x")   ->  the quote ends the string, `;` ends the
 *                            declaration, and `x"…` begins another one.
 *
 * THE SUITE WAS GREEN THROUGHOUT. `photo.ts`'s escaping had its own test and
 * passed; nothing asserted it for the path these five sections actually took.
 * That is the hole this file fills, so the next person who adds a sixth
 * section cannot reopen it quietly.
 */

const TONE = "#123456"

/** Addresses the server legitimately produces, which must pass untouched. */
const WELL_FORMED = [
  "/s/a.jpg",
  "/storage/sites/7/hero-2026.png",
  "https://cdn.example/x/y.png?sig=abc%20def&k=1&t=~2",
  "https://cdn.example/a(1)/b.jpg#frag",
]

/** The characters that close a CSS string, and what they must become. */
const HOSTILE: ReadonlyArray<readonly [string, string]> = [
  ['/s/a.jpg";x', "/s/a.jpg%22;x"],
  ["/s/a\\b.jpg", "/s/a%5Cb.jpg"],
  ["/s/a\nb.jpg", "/s/a%0Ab.jpg"],
]

describe("a well-formed address is untouched", () => {
  it("renders byte-identically through both helpers", () => {
    for (const url of WELL_FORMED) {
      expect(sitePhotoBand(url, TONE).background).toBe(
        `url("${url}") center / cover no-repeat`
      )
      expect(siteLitePhotoBand(url).background).toBe(
        `url("${url}") center / cover no-repeat`
      )
    }
  })
})

describe("an address that could close the string is escaped", () => {
  it.each(HOSTILE)("escapes %j", (raw, escaped) => {
    expect(sitePhotoBand(raw, TONE).background).toBe(
      `url("${escaped}") center / cover no-repeat`
    )
    expect(siteLitePhotoBand(raw).background).toBe(
      `url("${escaped}") center / cover no-repeat`
    )
  })

  /*
   * The property that matters, stated once rather than per character: after
   * the opening `url("`, no bare quote may appear before the closing one.
   */
  it("leaves no bare quote inside the url()", () => {
    for (const [raw] of HOSTILE) {
      // `background` is typed Background<string | number>, so narrow first.
      const inside = String(sitePhotoBand(raw, TONE).background).slice(
        'url("'.length,
        -'") center / cover no-repeat'.length
      )

      expect(inside).not.toContain('"')
      expect(inside).not.toContain("\\")
      expect(inside).not.toContain("\n")
    }
  })
})

describe("one implementation, not two", () => {
  /*
   * These wrap `photo.ts` rather than repeating it, which is how the escaping
   * arrives. Asserted as equality so a future edit that re-inlines the
   * template string here — and drops the escaping again — reddens.
   */
  it("delegates to photo.ts for every input", () => {
    for (const url of [
      ...WELL_FORMED,
      ...HOSTILE.map(([raw]) => raw),
      null,
      undefined,
      "",
    ]) {
      expect(sitePhotoBand(url, TONE)).toEqual({
        background: sitePhotoFill(url, TONE),
      })
      expect(siteLitePhotoBand(url)).toEqual({
        background: sitePhotoFillLight(url),
      })
    }
  })

  it("keeps the empty slot's drawn band, which has no url in it", () => {
    for (const empty of [null, undefined, ""]) {
      expect(sitePhotoBand(empty, TONE).background).toContain(TONE)
      expect(sitePhotoBand(empty, TONE).background).not.toContain("url(")
      expect(siteLitePhotoBand(empty).background).not.toContain("url(")
    }
  })
})
