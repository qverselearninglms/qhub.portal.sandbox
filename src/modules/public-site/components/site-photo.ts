/**
 * THESE TWO WRAPPED THE SAME LOGIC AS `photo.ts` AND DID NOT ESCAPE THE URL.
 *
 * Both functions built `url("<the url>")` by interpolating the address
 * straight into a CSS string, while `photo.ts` — written by the other half of
 * the same lift — runs it through `siteCssUrl()` first, for the reason its own
 * docblock gives. So the five sections that import from here (news,
 * announcements, programmes, training, testimonials) rendered a school's photo
 * addresses unescaped, and the upper sections did not. A `"` in a stored photo
 * path closed the CSS string early.
 *
 * They now DELEGATE. There is one implementation of the band, in `photo.ts`,
 * and the escaping comes with it. These keep their names and their
 * `CSSProperties` return so the five call sites — which spread the result —
 * are untouched; collapsing the two files properly is a separate, larger
 * change.
 */
import type { CSSProperties } from "react"

import { sitePhotoFill, sitePhotoFillLight } from "../photo"

/**
 * A PHOTO SLOT, AND WHAT IS DRAWN WHERE THERE IS NO PHOTO.
 *
 * ===================================================================
 * THE CANVAS'S TWO HELPERS, LIFTED
 * ===================================================================
 * `University Site.dc.html:198-199` builds every photo slot on the page
 * through one of two functions, and both return a `background` shorthand:
 *
 *   ph(img, tone)  — a filled slot is `url("…") center / cover no-repeat`;
 *                    an empty one is a 135° repeating band over `tone`, where
 *                    `tone` is a THEME colour (`C.deep`, `C.soft`, or one of
 *                    `tones[i % 4]` — see `siteTones()`).
 *
 *   lite(img)      — the same filled branch, and an empty one whose band is
 *                    dark-on-light over `#D8DDE5`, with no theme colour in it
 *                    at all.
 *
 * WHICH SECTION USES WHICH IS THE CANVAS'S CHOICE, not a reading: the hero
 * (`C.deep`), about and stats (`C.soft`), the tiles and the programme cards
 * (`tones[i % 4]`) and a testimonial's portrait (`C.soft`) are themed;
 * a news, announcement or training card's photo is `lite` (canvas:213).
 *
 * ===================================================================
 * THE EMPTY SLOT CARRIES NO CAPTION
 * ===================================================================
 * Both helpers compute a caption — "Hero photo", "Campus photo", "Photo" —
 * and return it as `ph` beside `phOn: false`. `phOn` is `false` on EVERY
 * branch of both functions, so the four `sc-if`s that would draw a caption
 * (canvas:56, :80, :104, :113) never open. The `hint-placeholder-val="{{ true }}"`
 * on three of them is the design tool's preview hint, not the computed value.
 * `drawn.ts`'s `PHOTO_CAPTIONS_NOT_DRAWN` records the same finding. So these
 * functions return a background and nothing else, and no caption string is
 * lifted anywhere.
 *
 * ===================================================================
 * THE URL IS THE SERVER'S, ALWAYS
 * ===================================================================
 * Callers pass `imgUrl`, which `SitePhoto::withUrls()` decorated. `img` is a
 * storage key and renders nothing. Nothing here joins a path to a host.
 */

/** The canvas's own truthiness test on a photo slot (`img ? … : …`). */

/**
 * A themed slot — canvas:198's `ph(img, tone)`.
 *
 * `tone` is a theme stop and is required, because every call site in the
 * canvas passes one: a default here would be a colour decision.
 */
export function sitePhotoBand(
  url: string | null | undefined,
  tone: string
): CSSProperties {
  return { background: sitePhotoFill(url, tone) }
}

/**
 * An unthemed slot — canvas:199's `lite(img)`.
 *
 * Its filled branch is `ph(img)`'s, which is why the two functions agree on a
 * photo and differ only on the absence of one.
 */
export function siteLitePhotoBand(
  url: string | null | undefined
): CSSProperties {
  return { background: sitePhotoFillLight(url) }
}
