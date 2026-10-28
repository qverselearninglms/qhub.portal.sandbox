import { PHOTO_GREY } from "./ink"

/**
 * HOW A PHOTO SLOT IS PAINTED — `University Site.dc.html:198-199`, and
 * nothing else.
 *
 * ===================================================================
 * THE CANVAS HAS TWO FILL HELPERS, NOT ONE
 * ===================================================================
 * Nineteen photo slots, two treatments, and which one a slot gets is decided
 * by the colour of the section it sits in:
 *
 *   canvas:198 — `ph(img, tone, label)`, for a slot on a DARK or
 *   theme-coloured ground. Its empty state is a white diagonal band over a
 *   caller-supplied theme tone. Used by the hero (:209), the tiles (:210),
 *   about (:211), stats (:212), the announcement cards' fallback (:213), the
 *   programme tiles (:214) and the testimonial photo (:215).
 *
 *   canvas:199 — `lite(img)`, for a slot on WHITE. Its empty state is a DARK
 *   diagonal band over a fixed grey, and it takes no tone at all because
 *   there is no theme colour behind it to tint. Used by the news, the
 *   announcement and the training cards (:213).
 *
 * They are not interchangeable and the alphas prove it: `ph()` draws
 * `rgba(255,255,255,.06)` bands, `lite()` draws `rgba(20,28,45,.05)` bands.
 * A section using the wrong one gets a band that is invisible against its own
 * background. Both live here so a renderer picks between them by name.
 *
 * ===================================================================
 * THE CAPTION ARGUMENT IS NOT ACCEPTED, BECAUSE IT IS NEVER DRAWN
 * ===================================================================
 * `ph()`'s third parameter is a placeholder caption — "Hero photo",
 * "Campus photo", "Photo" — returned as `ph` alongside `phOn: false`.
 *
 * `phOn` IS `false` ON EVERY BRANCH of both helpers, so the four `sc-if`s
 * that would draw a caption (canvas:56, :80, :104, :113) never open. The
 * `hint-placeholder-val="{{ true }}"` on three of them is the design tool's
 * preview hint, not the computed value. So these functions return the
 * `background` shorthand and take no caption: a parameter that cannot reach
 * the page would be a parameter a later reader starts rendering.
 *
 * `drawn.ts`'s `PHOTO_CAPTIONS_NOT_DRAWN` records the same finding from the
 * copy side.
 *
 * ===================================================================
 * THESE RETURN `background`, THE SHORTHAND, DELIBERATELY
 * ===================================================================
 * The canvas writes one declaration — `background:{{ b.img.bg }}` — and its
 * empty state is a GRADIENT LAYERED OVER A COLOUR, which is one shorthand
 * value with a comma in it and cannot be split into `backgroundImage` plus
 * `backgroundColor` without changing the paint order. So the shorthand is
 * what crosses this boundary.
 */

/**
 * The five characters that can end, or escape inside, a double-quoted CSS
 * string — mapped to their percent-encodings.
 *
 * `"` closes the string. `\` starts a CSS escape sequence and can consume the
 * closing quote. A raw newline, carriage return or form feed is invalid inside
 * a CSS string and terminates it at the parse error. Nothing else can get out
 * of `url("…")`: a `)` inside the quotes is ordinary text, and so is a `;`.
 */
const CSS_STRING_BREAKOUT: Readonly<Record<string, string>> = {
  '"': "%22",
  "\\": "%5C",
  "\n": "%0A",
  "\r": "%0D",
  "\f": "%0C",
}

/**
 * A URL on its way into a `url("…")` token.
 *
 * ESCAPED, AND NOT INTERPOLATED RAW. The canvas interpolates its own base64
 * data URLs straight in (`'url("' + img + '")'`), which is safe for a value
 * the design tool produced. Production's value is `imgUrl`, decorated by
 * `SitePhoto::withUrls()` from a stored path, and it lands inside a
 * double-quoted CSS string on an UNAUTHENTICATED page. A `"` in it closes
 * that string and the rest is parsed as CSS declarations.
 *
 * NOT `encodeURI`, WHICH WAS THE FIRST ATTEMPT AND WAS WRONG. `encodeURI`
 * escapes `%`, so an already-percent-encoded path is DOUBLE-encoded:
 * `/storage/a%20b.jpg` becomes `/storage/a%2520b.jpg`, which is a request for
 * a file named `a%20b.jpg` and a 404. Storage keys for uploads with a space
 * in the filename are exactly that shape, so this would have broken a real
 * school's photos while looking like a hardening measure. The test that
 * asserts a signed URL survives byte-identically is what caught it.
 *
 * So the replacement is the narrowest possible: the five characters above and
 * nothing else. Every character a URL legitimately needs — `%`, `:`, `/`,
 * `?`, `#`, `&`, `=`, `+`, `(`, `)`, `~`, and any already-encoded triplet —
 * passes through untouched, which means a well-formed address paints exactly
 * as the canvas's raw interpolation would paint it.
 *
 * This is not a visual decision: no address the server can legitimately
 * produce renders differently through it.
 */
export function siteCssUrl(url: string): string {
  return url.replace(
    /["\\\n\r\f]/g,
    (character) => CSS_STRING_BREAKOUT[character]
  )
}

/**
 * A PHOTO SLOT ON A THEME-COLOURED GROUND — canvas:198's `ph()`.
 *
 * Filled: the photo, `center / cover no-repeat`.
 *
 * Empty: a 135° band of `rgba(255,255,255,.06)` repeating every 28px with a
 * 14px gap, over `tone`. The tone is the CALLER'S — `C.deep` for the hero
 * (canvas:209), `C.soft` for about and stats (:211, :212), and
 * `siteTones(theme)[i % 4]` for the tiles, the announcement fallbacks and the
 * programme tiles (:210, :213, :214) — so it is a parameter here rather than
 * a theme lookup inside.
 */
export function sitePhotoFill(
  url: string | null | undefined,
  tone: string
): string {
  return url
    ? `url("${siteCssUrl(url)}") center / cover no-repeat`
    : `repeating-linear-gradient(135deg, rgba(255,255,255,.06) 0 14px, rgba(255,255,255,0) 14px 28px), ${tone}`
}

/**
 * A PHOTO SLOT ON WHITE — canvas:199's `lite()`.
 *
 * Filled: identical to `sitePhotoFill`'s filled branch, which is not a
 * coincidence — `lite()` DELEGATES on that branch (`img ? ph(img) : …`,
 * calling `ph` with no tone at all, which the filled branch never reads).
 *
 * Empty: a 135° band of `rgba(20,28,45,.05)` over `#D8DDE5`. Dark bands on a
 * light grey, the inverse of `sitePhotoFill`'s, and with no tone parameter
 * because the canvas gives it none.
 */
export function sitePhotoFillLight(url: string | null | undefined): string {
  return url
    ? `url("${siteCssUrl(url)}") center / cover no-repeat`
    : `repeating-linear-gradient(135deg, rgba(20,28,45,.05) 0 14px, rgba(20,28,45,0) 14px 28px), ${PHOTO_GREY}`
}
