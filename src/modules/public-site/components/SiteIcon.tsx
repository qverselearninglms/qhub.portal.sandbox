import type { CSSProperties } from "react"

/**
 * A MASKED SVG ICON — the one drawing primitive the canvas repeats across
 * seven sections.
 *
 * ===================================================================
 * IT IS A MASK AND NOT AN `<img>`, AND THAT IS WHY IT IS SHARED
 * ===================================================================
 * Every icon on a school's page is drawn the same way (canvas:33, :34, :45,
 * :48, :74, :94, :132, :142):
 *
 *     <span style="width:Npx; height:Npx; background:COLOUR;
 *       -webkit-mask:url(assets/site-icons/NAME.svg) center / contain no-repeat;
 *       mask:url(assets/site-icons/NAME.svg) center / contain no-repeat;">
 *
 * The SVG is a STENCIL: it contributes its shape and none of its colour, and
 * the visible colour is the element's own `background`. That is the whole
 * reason the same file can be the accent orange in the top bar, white on a
 * programme tile and near-black in the header without eight copies of each
 * asset. Reproducing it per call site would be eight chances to drop the
 * `-webkit-` line, which is the one that carries Safari.
 *
 * BOTH PROPERTIES ARE WRITTEN, in the canvas's order. `-webkit-mask` is not
 * legacy padding here: Safari shipped the unprefixed `mask` shorthand late
 * enough that a prefix-free mask is a blank page on an older iOS, and this is
 * the one surface in the product reached by browsers nobody chose.
 *
 * ===================================================================
 * WHERE THE FILES ARE — AND THE ONE PATH THAT CHANGED IN THE LIFT
 * ===================================================================
 * The canvas writes `assets/site-icons/NAME.svg`, a path relative to the
 * design bundle. Production serves the same files from `public/site-icons/`,
 * so the URL is ROOT-RELATIVE: `/site-icons/NAME.svg`. This is the only value
 * in the lift that is deliberately not the canvas's literal, and it is not a
 * visual decision — it is the same asset at the address this app serves it
 * from. `src/modules/platform-websites/components/SitePreview.tsx:53-54`
 * already resolves it exactly this way for the console's preview, so the two
 * surfaces read one copy of each file.
 *
 * ===================================================================
 * NO `display`, NO `flex` — BECAUSE EVERY CALL SITE IS A FLEX CHILD
 * ===================================================================
 * A `<span>` is inline by default and an inline box IGNORES width and height,
 * so these spans only have a size because their parent is `display:flex` and
 * blockifies them. That holds at all eight canvas call sites without
 * exception: the top bar's two contact rows (:33, :34), the header's icon
 * cluster (:45, :48), the tile anchor (:74), the stat card (:94), the
 * programme badge (:132) and the training card's meta row (:142) are each a
 * flex container.
 *
 * So no `display:inline-block` is added. It would be invisible in all eight
 * places and would silently license a ninth call site in a block context,
 * where the canvas's own markup would have failed and told someone.
 */

/**
 * WHICH NAMES MAY REACH A `url()` TOKEN.
 *
 * `icon` is free-form text on the wire — `website.js:24`'s field is
 * `["icon", "Icon", "icon"]` and the server validates section `data` as
 * `required|array` and nothing more, so whatever the builder wrote arrives
 * here. Interpolated raw, a name containing `)` or `;` would close the
 * `url()` token and the rest would be parsed as CSS declarations on a public
 * page.
 *
 * The allowlist is the shape of the asset filenames themselves —
 * `square-academic-cap-2`, `clock-circle`, `hamburger-menu` — so every one of
 * `website.js:29`'s twenty-three icons and all four chrome icons (`phone`,
 * `letter`, `magnifer`, `hamburger-menu`, which are NOT in that list) pass,
 * and nothing else does.
 *
 * It is NOT a check against `ICONS` itself. That list covers only the
 * operator-selectable set; checking against it would refuse the four icons
 * the template draws on its own.
 */
const ICON_NAME = /^[a-z0-9-]+$/

/**
 * Whether a wire value names an icon this page will draw.
 *
 * Exported because the CANVAS DRAWS NO EMPTY STATE for an icon slot: at
 * canvas:74, :94 and :132 the mask URL is interpolated unconditionally, so an
 * unset `icon` becomes `url(assets/site-icons/.svg)` — a request that 404s
 * and leaves the element masked to nothing or, depending on the browser, as a
 * solid block of the mask colour. Neither is drawn anywhere in the bundle.
 *
 * A section therefore tests the name and draws the icon only when it has one,
 * which is the same shape as "render the photo placeholder only when there is
 * no photo URL". The gap — what an icon-less tile should look like — is
 * reported rather than filled in.
 */
export function isSiteIconName(
  value: string | null | undefined
): value is string {
  return typeof value === "string" && ICON_NAME.test(value)
}

/**
 * The mask style for one icon, as a style object a call site can spread.
 *
 * SPREADABLE RATHER THAN FIXED, because three call sites need to add
 * `position:relative` to the same span: the tile icon sits over the tile's
 * scrim (canvas:74) and the programme badge's glyph sits inside a positioned
 * pill (canvas:132). Those are the section's own stacking concerns, not this
 * primitive's, so they are added at the call site rather than accepted here
 * as a flag.
 */
export function siteIconStyle(
  name: string,
  color: string,
  size: number
): CSSProperties {
  const mask = `url(/site-icons/${name}.svg) center / contain no-repeat`

  return {
    width: size,
    height: size,
    background: color,
    WebkitMask: mask,
    mask,
  }
}

/**
 * One icon.
 *
 * `label` IS DRAWN ONLY WHERE THE CANVAS DRAWS IT — twice, on the header's
 * search and menu glyphs (`aria-label="Search"`, `aria-label="Menu"`,
 * canvas:45 and :48). The other six icons carry no label and are left
 * unlabelled: an empty `<span>` with no role and no name is already absent
 * from the accessibility tree, which is correct for a glyph beside the text
 * it decorates — the phone number next to the phone icon is the name.
 *
 * No `role` is added to the two that do carry a label. `aria-label` on a
 * generic element is ignored by assistive technology, so those two labels do
 * not currently reach anyone — but the elements are also not controls in the
 * canvas (no `href`, no handler), and giving them a role or a destination
 * would be inventing the control that is missing. The gap is reported
 * instead.
 */
export function SiteIcon({
  name,
  color,
  size,
  label,
}: {
  name: string
  color: string
  size: number
  label?: string
}) {
  return <span aria-label={label} style={siteIconStyle(name, color, size)} />
}
