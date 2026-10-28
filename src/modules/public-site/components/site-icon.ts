import type { CSSProperties } from "react"

/**
 * A SOLAR LINE ICON, DRAWN AS A MASK — canvas:33, :34, :45, :48, :74, :94,
 * :132, :142.
 *
 * Every icon on a school's page is drawn the same way: a box of a fixed size,
 * filled with a flat colour, with the SVG used as its mask. The canvas writes
 * the pair unprefixed and `-webkit-` prefixed, and both are kept — Safari
 * still needs the prefixed one, and a masked box with no mask is a solid
 * rectangle rather than a missing icon.
 *
 * THE PATH IS THE REPO'S, NOT THE CANVAS'S. The canvas writes
 * `url(assets/site-icons/<name>.svg)`, relative to its own bundle directory.
 * This repo serves the same thirty-three files from `public/site-icons/`, so
 * the production address is `/site-icons/<name>.svg` — which is also what the
 * console's own lift of this canvas resolves them to
 * (`platform-websites/components/SitePreview.tsx:53-54`). Verified by listing
 * that directory, not assumed.
 *
 * NOTHING IS ADDED. The canvas's masked spans carry four properties and no
 * `display` or `flex`, because each one is already a flex item of its parent
 * (canvas:33, :142 and :132 all nest them inside `display:flex` boxes). A
 * `display:inline-block` here would be a fifth property the drawing does not
 * have.
 *
 * `name` is a school's own stored value and is not validated here: a slot
 * whose icon was never chosen simply draws no box (the call sites gate on a
 * non-empty name), and one naming a file that is not in `public/site-icons`
 * draws an unmasked box. Neither is something this function can decide.
 */
export function siteIconMask(
  name: string,
  colour: string,
  size: number
): CSSProperties {
  const mask = `url(/site-icons/${name}.svg) center / contain no-repeat`

  return {
    width: size,
    height: size,
    background: colour,
    WebkitMask: mask,
    mask,
  }
}
