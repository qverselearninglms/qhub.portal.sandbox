import type { RegistrationBrand, RegistrationDraft } from "../types"

/**
 * THE BRANDING TAB — S9A.5, canvas `:186-223`, view model `out.br`.
 *
 * Four cards: the logo, the brand colour, the words, and a live "How it looks
 * to students" panel.
 *
 * ===================================================================
 * THE CANVAS'S NAMES ARE NOT THE WIRE'S
 * ===================================================================
 * Its brand object calls two of the three text fields `intro` and `contact`;
 * the column map, the snapshot and the PATCH rules say `welcome` and
 * `helpEmail`. Every branding rule is `sometimes`, so sending the canvas's
 * names would be a 200 with nothing written — the quietest possible failure.
 *
 * ===================================================================
 * THE LOGO NOTE NO LONGER PROMISES SVG
 * ===================================================================
 * The drawn note is "PNG, JPG or SVG, square works best, up to 300 KB.
 * Without one, the short name is shown." The upload endpoint refuses SVG —
 * a script-bearing document served from this origin under `/storage/` is
 * stored XSS against every registrar and student who loads the form — so the
 * drawn sentence would promise a format the next click refuses.
 *
 * The clause is dropped and nothing else is touched. That IS an edit to drawn
 * copy, and the alternative was telling the registrar something false, which
 * is worse. The proper fix restores the sentence rather than keeping this
 * one: rasterise the SVG on upload and store the PNG, which is what
 * `LogoRasteriser` already does for email logos. Requested of Design, with
 * that option named.
 */

export const LOGO_HEADING = "Logo"
export const BRAND_COLOUR_HEADING = "Brand colour"
export const WORDS_HEADING = "Words"
export const HOW_IT_LOOKS_HEADING = "How it looks to students"

export const FORM_TITLE_LABEL = "Form title"
export const WELCOME_LABEL = "Welcome text (first step only)"
export const HELP_EMAIL_LABEL = "Help email"
export const REMOVE_LOGO_LABEL = "Remove"

/**
 * The logo note, VERBATIM (canvas `:199`).
 *
 * IT NAMES SVG AND THE ENDPOINT REFUSES SVG, because one served from this
 * origin under `/storage/` is stored XSS. I first dropped the clause, which
 * was wrong: drawn copy is not mine to edit, and a mismatch between the words
 * and the behaviour is a question about the BEHAVIOUR.
 *
 * So the words stand and the gap is escalated with the fix that closes it —
 * rasterise the SVG on upload and store the PNG, which `LogoRasteriser`
 * already does for email logos ("SVG logos are NOT sent to email ... the
 * sender rasterises to PNG at upload"). That makes the sentence true rather
 * than re-cutting it.
 */
export const LOGO_NOTE =
  "PNG, JPG or SVG, square works best, up to 300 KB. Without one, the short name is shown."

/** What the file input offers, matching what the endpoint accepts. */
export const LOGO_ACCEPT = "image/png,image/jpeg"

/** The canvas's own cap, checked here as well as at the endpoint. */
export const MAX_LOGO_BYTES = 300 * 1024

/** Why the footer cannot be changed. */
export const FOOTER_LOCKED_NOTE =
  'The "Powered by Qverse Technologies" footer is on every form and can\'t be removed or restyled.'

/** The six offered colours, in the canvas's order. */
export const BRAND_SWATCHES = [
  "#1D5FBF",
  "#0E6B4F",
  "#7A1F2B",
  "#4B2E83",
  "#B05A12",
  "#1F2937",
]

/** What the form falls back to while the typed colour is not a hex colour. */
export const FALLBACK_COLOUR = "#1D5FBF"

/** The sentence under an unusable colour. */
export const COLOUR_ERROR =
  "Use a hex colour like #1D5FBF — the form keeps the last valid colour until then."

/**
 * Whether a colour is one the form can use.
 *
 * SIX HEX DIGITS WITH A HASH, EXACTLY — the canvas's own
 * `/^#[0-9a-f]{6}$/i`. The column is deliberately loose (widened to 40
 * characters, `nullable` so a cleared box is not refused) because the design
 * keeps the keystroke and makes the invalid colour a publish BLOCK
 * (`BRAND_COLOUR_INVALID`) rather than a rejected write. So "cornflowerblue",
 * "rgb(29,95,191)" and a three-digit `#abc` all store and all block.
 */
export function colourUsable(colour: string | undefined): boolean {
  return /^#[0-9a-f]{6}$/i.test(colour ?? "")
}

/** The colour the preview paints with — the typed one, or the fallback. */
export function previewColour(brand: RegistrationBrand | undefined): string {
  return colourUsable(brand?.color)
    ? (brand?.color ?? FALLBACK_COLOUR)
    : FALLBACK_COLOUR
}

/** "Upload logo" until there is one, then "Replace logo". */
export function logoButtonLabel(brand: RegistrationBrand | undefined): string {
  return (brand?.logo ?? null) === null ? "Upload logo" : "Replace logo"
}

/**
 * What a logo that is too big is reported as — the canvas's own sentence,
 * with its own rounding.
 */
export function oversizeLogo(bytes: number): string {
  return `That logo is ${Math.round(bytes / 1024)} KB — keep it under 300 KB`
}

/** Whether a chosen file is within the cap. */
export function logoTooBig(bytes: number): boolean {
  return bytes > MAX_LOGO_BYTES
}

export type LogoTile = {
  /** The address to paint, or null to show the lettermark instead. */
  address: string | null
  /** The letters shown when there is no logo — the school's short name. */
  lettermark: string
}

/**
 * The logo tile, which the canvas draws twice: once in the Logo card and
 * once in the student preview.
 *
 * IT READS `logoUrl`, NOT `logo`. The stored value is a path — the canvas's
 * own `logoCss` interpolates `B.logo` straight into CSS `url(...)` because in
 * the canvas it IS a data URL, and in production it is not. The API derives
 * the address beside the path for exactly this.
 */
export function logoTile(draft: RegistrationDraft | undefined): LogoTile {
  return {
    /*
     * `brand?.` AND NOT `brand.`. The type declares `brand` required and the
     * API always sends it, so tsc is satisfied either way — and a draft read
     * that is mid-flight, or any caller holding a narrower object, then
     * crashes the whole tab on a property of undefined. The optional chain
     * costs nothing and this is exactly what it is for.
     */
    address: draft?.brand?.logoUrl ?? null,
    lettermark: draft?.short ?? "",
  }
}
