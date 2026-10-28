"use client"

import { READ_MORE } from "../../drawn"
import type { SiteTheme } from "../../theme"
import type { AnnouncementsData } from "../../types"
import { SITE_PAGE_SIZE, useSitePaging } from "../../hooks/useSitePaging"
import { SiteCarouselHeader } from "../SiteCarouselHeader"
import { siteLitePhotoBand } from "../site-photo"
import { INK, INK_FAINT, INK_FAINTER, INK_STRONG } from "../site-ink"

/**
 * `ann` — canvas:118-125.
 *
 * Four announcements at a time (canvas:213) on the theme's `dark` ground, in
 * wide white cards split 58/42 between copy and a photo panel whose left edge
 * is cut away by a `clip-path` and crossed by a skewed white bar.
 *
 * `"use client"` for the arrows, for the reason `NewsSection` gives.
 *
 * ===================================================================
 * THE CARD'S GEOMETRY IS THE CANVAS'S, VERBATIM
 * ===================================================================
 * `clip-path:polygon(22% 0, 100% 0, 100% 100%, 0 100%)` on the photo panel
 * and, inside it, a 6px `#fff` bar at `left:14%`, full height, with
 * `transform:skewX(-12deg)` (canvas:122). The two angles are independent —
 * the polygon's diagonal and the bar's skew are different values in the
 * markup and are not derived from one another — so both are transcribed
 * rather than computed.
 *
 * `minmax(min(420px, 100%), 1fr)` is also as drawn: the inner `min()` is what
 * keeps a 420px minimum from overflowing a phone, and dropping it would send
 * the grid wider than the viewport.
 *
 * ===================================================================
 * AN EMPTY PHOTO PANEL DRAWS THE `lite` BAND — AND A DEAD BRANCH SAYS
 * OTHERWISE
 * ===================================================================
 * canvas:213 ends with an announcements-only override:
 *
 *     if (b.isAnn) b.items = b.items.map((n, i) => Object.assign(n,
 *       { img: n.img.phOn || !d.items[i] ? ph(null, tones[i % 4], "") : n.img }));
 *
 * which would tint an empty panel with the per-index theme tone instead of
 * `lite`'s grey. ITS CONDITION CANNOT BE TRUE. `phOn` is `false` on every
 * branch of both `ph()` and `lite()` (canvas:198-199), and `d.items[i]` is
 * indexed by a position WITHIN the current page's slice, so it is always
 * present in the full list the slice came from. Both disjuncts are
 * permanently false, and what the canvas DRAWS is `n.img` — the `lite` band
 * from the line above.
 *
 * So the `lite` band is what ships, because reproducing what the canvas draws
 * is the rule. The dead branch is reported as a design gap for Claude Design
 * to settle: it reads like an intent that the per-index tone should win here,
 * and if it should, this is a one-line change to `sitePhotoBand(item.imgUrl,
 * siteTones(theme)[index % 4])`.
 */
export function AnnouncementsSection({
  data,
  theme,
}: {
  data: AnnouncementsData
  theme: SiteTheme
}) {
  const items = data.items ?? []
  const { visible, previous, next } = useSitePaging(items, SITE_PAGE_SIZE.ann)

  return (
    <div style={{ background: theme.dark, color: "#fff" }}>
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "80px 24px" }}>
        <SiteCarouselHeader
          kicker={data.kicker}
          title={data.title}
          btn={data.btn}
          accent={theme.accent}
          onDark
          onPrevious={previous}
          onNext={next}
        />
        <div
          style={{
            display: "grid",
            gridTemplateColumns:
              "repeat(auto-fit, minmax(min(420px, 100%), 1fr))",
            gap: 24,
            marginTop: 30,
          }}
        >
          {visible.map((item, index) => (
            <div
              key={index}
              style={{
                background: "#fff",
                color: INK,
                borderRadius: 6,
                overflow: "hidden",
                display: "flex",
                minHeight: 180,
                boxShadow: "0 10px 30px rgba(0,0,0,.18)",
              }}
            >
              <div
                style={{
                  flex: "1 1 58%",
                  minWidth: 0,
                  padding: "20px 18px 16px 22px",
                  display: "flex",
                  flexDirection: "column",
                }}
              >
                {item.t ? (
                  <div
                    style={{
                      fontSize: 15,
                      fontWeight: 800,
                      lineHeight: 1.35,
                      color: INK_STRONG,
                    }}
                  >
                    {item.t}
                  </div>
                ) : null}
                {item.text ? (
                  <div
                    style={{
                      fontSize: 12.5,
                      lineHeight: 1.6,
                      color: INK_FAINT,
                      marginTop: 8,
                    }}
                  >
                    {item.text}
                  </div>
                ) : null}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 24,
                    marginTop: "auto",
                    paddingTop: 14,
                    fontSize: 12,
                  }}
                >
                  <span style={{ color: theme.accent, fontWeight: 600 }}>
                    {READ_MORE}
                  </span>
                  <span style={{ color: INK_FAINTER }}>{item.d}</span>
                </div>
              </div>
              <div
                style={{
                  flex: "0 0 42%",
                  position: "relative",
                  clipPath: "polygon(22% 0, 100% 0, 100% 100%, 0 100%)",
                  ...siteLitePhotoBand(item.imgUrl),
                }}
              >
                <div
                  style={{
                    position: "absolute",
                    left: "14%",
                    top: 0,
                    bottom: 0,
                    width: 6,
                    background: "#fff",
                    transform: "skewX(-12deg)",
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
