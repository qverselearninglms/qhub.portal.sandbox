import { SCRIM_TILE } from "../../ink"
import { sitePhotoFill } from "../../photo"
import { siteTones, type SiteTheme } from "../../theme"
import type { TilesData } from "../../types"
import { isSiteIconName, siteIconStyle } from "../SiteIcon"

/**
 * THE PROGRAMME TILES — `University Site.dc.html:73-75`, model at canvas:210.
 *
 * ===================================================================
 * A FULL-BLEED GRID, WITH NO WRAPPER AND NO PADDING
 * ===================================================================
 * Every other section on the page centres its content in a `max-width:1200px`
 * column. This one does not: canvas:73 is a bare grid and each tile runs edge
 * to edge, which is what makes the band of photos read as one strip under the
 * hero. There is no `max-width`, no `margin:0 auto` and no padding to add,
 * and adding any would be a layout decision.
 *
 * ===================================================================
 * THE EMPTY-PHOTO TINT CYCLES, AND `dark` IS IN IT TWICE
 * ===================================================================
 * canvas:210 tints a tile with no photo using `tones[i % 4]`, where
 * canvas:197's sequence is `[C.dark, C.soft, C.deep, C.dark]`. Four entries
 * from three colours, with `dark` at both ends — so tiles one and four share
 * a tint and tile two is the light one. `theme.ts`'s `siteTones` holds the
 * sequence; cycling three distinct colours instead would put `soft` where the
 * drawing puts `dark`.
 *
 * The console's preview of this canvas tints every tile with `c.soft`
 * (`SitePreview.tsx`'s single `tint`). That is a drift from the canvas and is
 * not followed.
 *
 * ===================================================================
 * A TILE IS DRAWN AS A LINK AND HAS NOWHERE TO GO
 * ===================================================================
 * canvas:74 is an `<a href="#">` wrapping the whole 280px tile.
 * `website.js:19` gives a tile three fields — `label`, `img`, `icon` — and no
 * href, so there is no destination on the wire. Rendered as a `<div>`: an
 * `<a href="#">` would be a 280px target that scrolls the visitor to the top
 * of the page, and a tile is the largest such target on the surface.
 *
 * The canvas's `text-decoration:none` is its anchor reset and is not carried,
 * because there is no anchor left to reset. Reported as a design gap: these
 * tiles are the page's main navigation and need real destinations.
 */
export function TilesSection({
  data,
  theme,
}: {
  data: TilesData
  theme: SiteTheme
}) {
  const items = data.items ?? []
  const tones = siteTones(theme)

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
      }}
    >
      {items.map((item, i) => (
        <div
          key={i}
          style={{
            position: "relative",
            height: 280,
            background: sitePhotoFill(item.imgUrl, tones[i % 4]),
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 16,
            color: "#fff",
          }}
        >
          <div
            style={{ position: "absolute", inset: 0, background: SCRIM_TILE }}
          />
          {/*
           * canvas:74 interpolates the icon name unconditionally. A tile with
           * no icon would request `/site-icons/.svg`, so the glyph is drawn
           * only when there is a name — the same shape as drawing the photo
           * placeholder only when there is no photo. `SiteIcon` explains the
           * allowlist.
           */}
          {isSiteIconName(item.icon) && (
            <span
              style={{
                position: "relative",
                ...siteIconStyle(item.icon, "#fff", 70),
              }}
            />
          )}
          <span
            style={{
              position: "relative",
              fontSize: 14.5,
              fontWeight: 800,
              letterSpacing: ".04em",
              textTransform: "uppercase",
              textAlign: "center",
              padding: "0 16px",
            }}
          >
            {item.label}
          </span>
        </div>
      ))}
    </div>
  )
}
