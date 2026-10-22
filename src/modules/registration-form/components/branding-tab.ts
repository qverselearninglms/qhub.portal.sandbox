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
 * THE LOGO NOTE NAMES WHAT THE ENDPOINT ACCEPTS (B111 §5 · B112 §8)
 * ===================================================================
 * The note promised SVG and the endpoint refuses it, because a script-bearing
 * document served from this origin under `/storage/` is stored XSS against
 * every registrar and student who loads the form. That gap went back and
 * forth: the clause was dropped, then restored on the rule that drawn copy is
 * not ours to edit, and Design has now settled it — "Show the sentence that
 * matches what the endpoint actually does … A note that promises a format the
 * next click refuses is the defect." The canvas was re-cut to match.
 *
 * SO THE NOTE DROPS SVG AND AN SVG IS REFUSED BY NAME, and that is now
 * SETTLED rather than provisional: the user ruled against rasterising on
 * 2026-10-22. The reasoning is in DEFERRED_BACKLOG.md — a fixed 512px raster
 * is a quality ceiling on every logo, conversion can lose text or elements
 * silently, and `LogoRasteriser` needs an extension a new host may not have.
 *
 * SO THIS COPY IS FINAL unless that is revisited, and the shape to build then
 * is the original SVG in private storage with the PNG served — which closes
 * the stored-XSS route without discarding the vector.
 */

export const LOGO_HEADING = "Logo"
export const BRAND_COLOUR_HEADING = "Brand colour"
export const WORDS_HEADING = "Words"
export const HOW_IT_LOOKS_HEADING = "How it looks to students"

export const FORM_TITLE_LABEL = "Form title"
export const WELCOME_LABEL = "Welcome text (first step only)"
export const HELP_EMAIL_LABEL = "Help email"
export const REMOVE_LOGO_LABEL = "Remove"

/** The logo note, VERBATIM (canvas `:199`, re-cut by B112 §8). */
export const LOGO_NOTE =
  "PNG or JPG, square works best, up to 300 KB. Without one, the short name is shown."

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
 *
 * RE-CUT BY B113.1 to the house shape: a full stop and an instruction,
 * where it was a dash and a clause. The rounding is unchanged, and it is the
 * canvas's — 301.5 KB rounds rather than truncating, so a file just over the
 * cap is not reported as being exactly at it.
 */
export function oversizeLogo(bytes: number): string {
  return `That logo is ${Math.round(bytes / 1024)} KB. Upload one under 300 KB.`
}

/** Whether a chosen file is within the cap. */
export function logoTooBig(bytes: number): boolean {
  return bytes > MAX_LOGO_BYTES
}

/**
 * What an SVG is refused with (B112 §8, the not-approved branch).
 *
 * RULING-SOURCED, NOT DRAWN: the canvas words the note but draws no refusal,
 * because its own picker never offered SVG in the first place. The sentence is
 * §8's prose, and it is the half that cannot mislead — it names the two
 * formats that work.
 *
 * WHY A CLIENT GATE AT ALL, when `LOGO_ACCEPT` already narrows the picker:
 * `accept` is a filter, not a guarantee. A registrar who switches the file
 * dialog to "All files", or drops a file, reaches the endpoint — which refuses
 * it with a validation message of its own that names MIME types rather than
 * formats.
 */
export const SVG_LOGO_REFUSED =
  "SVG logos aren't accepted. Upload a PNG or JPG."

/** Whether a chosen file is the one format the endpoint will not store. */
export function logoIsSvg(file: { name: string; type: string }): boolean {
  return file.type === "image/svg+xml" || /\.svg$/i.test(file.name)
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
