import { describe, expect, it } from "vitest"

import {
  BRAND_SWATCHES,
  COLOUR_ERROR,
  FALLBACK_COLOUR,
  LOGO_ACCEPT,
  LOGO_NOTE,
  SVG_LOGO_REFUSED,
  MAX_LOGO_BYTES,
  colourUsable,
  logoButtonLabel,
  logoTile,
  logoIsSvg,
  logoTooBig,
  oversizeLogo,
  previewColour,
} from "@/modules/registration-form/components/branding-tab"
import type {
  RegistrationBrand,
  RegistrationDraft,
} from "@/modules/registration-form/types"

const brand = (over: Partial<RegistrationBrand> = {}) =>
  ({
    color: "#7A1F2B",
    logo: "registration-form-logos/kasu/abc.png",
    logoUrl:
      "http://localhost:8000/storage/registration-form-logos/kasu/abc.png",
    title: "Registration 2026/2027",
    welcome: "It takes about ten minutes.",
    helpEmail: "registry@kasu.edu.ng",
    ...over,
  }) as RegistrationBrand

const draft = (over: Partial<RegistrationBrand> = {}) =>
  ({
    slug: "kasu",
    school: "Kaduna State University",
    short: "KASU",
    brand: brand(over),
    footer: { notice: "Powered by Qverse Technologies" },
  }) as unknown as RegistrationDraft

describe("colourUsable", () => {
  it("accepts six hex digits with a hash", () => {
    expect(colourUsable("#1D5FBF")).toBe(true)
  })

  it("accepts either case", () => {
    expect(colourUsable("#1d5fbf")).toBe(true)
  })

  it("refuses a three-digit shorthand", () => {
    /* The column is loose on purpose — the design keeps the keystroke and
     * makes the bad value a publish BLOCK, not a refused write — so these
     * all STORE and all block. */
    expect(colourUsable("#abc")).toBe(false)
  })

  it("refuses a named colour and an rgb() value", () => {
    expect(colourUsable("cornflowerblue")).toBe(false)
    expect(colourUsable("rgb(29,95,191)")).toBe(false)
  })

  it("refuses six hex digits with no hash", () => {
    expect(colourUsable("1D5FBF")).toBe(false)
  })

  it("refuses eight digits, which is a hex colour with alpha", () => {
    expect(colourUsable("#1D5FBFAA")).toBe(false)
  })

  it("refuses an empty or absent colour", () => {
    expect(colourUsable("")).toBe(false)
    expect(colourUsable(undefined)).toBe(false)
  })
})

describe("previewColour", () => {
  it("paints with the stored colour when it can", () => {
    expect(previewColour(brand({ color: "#0E6B4F" }))).toBe("#0E6B4F")
  })

  it("falls back while the typed colour is unusable", () => {
    /* The fallback is a real colour and not a grey: the form keeps working
     * and looking like a form while the registrar is mid-edit. */
    expect(previewColour(brand({ color: "cornflowerblue" }))).toBe(
      FALLBACK_COLOUR
    )
    expect(FALLBACK_COLOUR).toBe("#1D5FBF")
  })

  it("falls back with no brand at all", () => {
    expect(previewColour(undefined)).toBe(FALLBACK_COLOUR)
  })
})

describe("logoButtonLabel", () => {
  it("offers to upload when there is none", () => {
    expect(logoButtonLabel(brand({ logo: null }))).toBe("Upload logo")
  })

  it("offers to replace when there is one", () => {
    expect(logoButtonLabel(brand())).toBe("Replace logo")
  })

  it("reads the stored path, not the derived address", () => {
    /* A form with a path but no resolvable address — storage:link not run —
     * still HAS a logo, and the button must say so. */
    expect(logoButtonLabel(brand({ logoUrl: null }))).toBe("Replace logo")
  })

  it("offers to upload with no brand at all", () => {
    expect(logoButtonLabel(undefined)).toBe("Upload logo")
  })
})

describe("logoTile", () => {
  it("paints the DERIVED address and not the stored path", () => {
    /* The canvas interpolates `B.logo` straight into CSS url(), because in the
     * canvas it is a data URL. In production it is a path, and painting it
     * would request a file that is not there. */
    const tile = logoTile(draft())

    expect(tile.address).toBe(
      "http://localhost:8000/storage/registration-form-logos/kasu/abc.png"
    )
    expect(tile.address).not.toBe("registration-form-logos/kasu/abc.png")
  })

  it("falls back to the lettermark with no logo", () => {
    expect(logoTile(draft({ logo: null, logoUrl: null }))).toEqual({
      address: null,
      lettermark: "KASU",
    })
  })

  it("shows the lettermark when the address could not be derived", () => {
    /* `storage:link` not run, or a stored value the API would not resolve —
     * the short name is the drawn fallback either way. */
    expect(logoTile(draft({ logoUrl: null })).address).toBeNull()
  })

  it("survives a draft with no brand on it", () => {
    /* The type declares `brand` required, so tsc permits `draft?.brand.x` —
     * which crashes the whole tab on a read that is mid-flight. */
    expect(logoTile({} as RegistrationDraft)).toEqual({
      address: null,
      lettermark: "",
    })
    expect(logoTile(undefined)).toEqual({ address: null, lettermark: "" })
  })
})

describe("the logo's size cap", () => {
  it("is the canvas's 300 KB", () => {
    expect(MAX_LOGO_BYTES).toBe(300 * 1024)
  })

  it("passes a file on the line and refuses one over it", () => {
    expect(logoTooBig(300 * 1024)).toBe(false)
    expect(logoTooBig(300 * 1024 + 1)).toBe(true)
  })

  it("reports the size in whole kilobytes, as the canvas rounds", () => {
    expect(oversizeLogo(512 * 1024)).toBe(
      "That logo is 512 KB. Upload one under 300 KB."
    )
    /* 301.5 KB rounds, not truncates. */
    expect(oversizeLogo(308736)).toContain("302 KB")
    /* B113.1's shape: a full stop and an instruction, not a dash. */
    expect(oversizeLogo(308736)).toBe(
      "That logo is 302 KB. Upload one under 300 KB."
    )
    expect(oversizeLogo(308736)).not.toContain("—")
  })
})

describe("the note, the picker and the one format that is refused", () => {
  /**
   * THE NOTE AND THE ENDPOINT AGREE (B111 §5 · B112 §8). The note named SVG
   * while the endpoint refused it; Design settled it on the side of the
   * behaviour — "A note that promises a format the next click refuses is the
   * defect" — and re-cut the canvas.
   *
   * THESE THREE ASSERTIONS ARE ONE FACT: what the words say, what the picker
   * offers, and what the guard refuses all name the same two formats. If
   * rasterising is approved, all three change together.
   */
  it("names PNG and JPG in the note, the picker and the refusal", () => {
    expect(LOGO_NOTE).toBe(
      "PNG or JPG, square works best, up to 300 KB. Without one, the short name is shown."
    )
    expect(LOGO_NOTE).not.toContain("SVG")
    expect(LOGO_ACCEPT).toBe("image/png,image/jpeg")
  })

  it("refuses an SVG by name rather than by MIME type", () => {
    expect(SVG_LOGO_REFUSED).toBe(
      "SVG logos aren't accepted. Upload a PNG or JPG."
    )
  })

  /**
   * BOTH SIGNALS, BECAUSE EITHER CAN BE THE ONLY ONE. A picker filtered to
   * "All files" yields a .svg whose `type` the browser may report as
   * image/svg+xml OR as "" depending on the platform, so the extension is
   * checked too — and a file renamed to .png still carries the SVG MIME type.
   */
  it("spots an SVG by its type or by its extension", () => {
    expect(logoIsSvg({ name: "crest.svg", type: "image/svg+xml" })).toBe(true)
    expect(logoIsSvg({ name: "crest.svg", type: "" })).toBe(true)
    expect(logoIsSvg({ name: "crest.SVG", type: "" })).toBe(true)
    expect(logoIsSvg({ name: "crest.png", type: "image/svg+xml" })).toBe(true)
  })

  it("passes the two formats the endpoint stores", () => {
    expect(logoIsSvg({ name: "crest.png", type: "image/png" })).toBe(false)
    expect(logoIsSvg({ name: "crest.jpg", type: "image/jpeg" })).toBe(false)
    /* Not a false positive on a name that merely contains the letters. */
    expect(logoIsSvg({ name: "svg-crest.png", type: "image/png" })).toBe(false)
  })
})

describe("BRAND_SWATCHES", () => {
  it("offers the canvas's six, in its order", () => {
    expect(BRAND_SWATCHES).toEqual([
      "#1D5FBF",
      "#0E6B4F",
      "#7A1F2B",
      "#4B2E83",
      "#B05A12",
      "#1F2937",
    ])
  })

  it("offers only colours the form can actually use", () => {
    /* A swatch that failed `colourUsable` would be a one-press publish
     * block. */
    for (const swatch of BRAND_SWATCHES) {
      expect(colourUsable(swatch)).toBe(true)
    }
  })

  it("leads with the colour the form falls back to", () => {
    expect(BRAND_SWATCHES[0]).toBe(FALLBACK_COLOUR)
  })

  it("has a sentence for a colour outside them", () => {
    expect(COLOUR_ERROR).toContain("#1D5FBF")
    expect(COLOUR_ERROR).toContain("keeps the last valid colour")
  })
})
