import type { CSSProperties } from "react"

import { BAND_LITE } from "./site-ink"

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
const filled = (url: string | null | undefined): url is string =>
  typeof url === "string" && url.length > 0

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
  return {
    background: filled(url)
      ? `url("${url}") center / cover no-repeat`
      : `repeating-linear-gradient(135deg, rgba(255,255,255,.06) 0 14px, rgba(255,255,255,0) 14px 28px), ${tone}`,
  }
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
  return {
    background: filled(url)
      ? `url("${url}") center / cover no-repeat`
      : `repeating-linear-gradient(135deg, rgba(20,28,45,.05) 0 14px, rgba(20,28,45,0) 14px 28px), ${BAND_LITE}`,
  }
}
