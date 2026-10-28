"use client"

import { READ_MORE } from "../../drawn"
import type { SiteTheme } from "../../theme"
import type { NewsData } from "../../types"
import { SITE_PAGE_SIZE, useSitePaging } from "../../hooks/useSitePaging"
import { SiteCarouselHeader } from "../SiteCarouselHeader"
import { siteLitePhotoBand } from "../site-photo"
import { INK_FAINT, INK_FAINTER, INK_STRONG } from "../site-ink"

/**
 * `news` — canvas:109-116.
 *
 * Three stories at a time (canvas:213) on white, under the shared carousel
 * heading, each in a shadowed card with a 210px photo, a headline, a summary
 * and a footer row of date and "Read more →".
 *
 * ===================================================================
 * WHY THIS IS A CLIENT COMPONENT
 * ===================================================================
 * The arrows page the list (canvas:111's two `onClick`s over canvas:213's
 * `page(s.id, d.items, 3)`), and the list they change is this section's own
 * grid — so the state and the markup it selects cannot be split across a
 * server/client boundary. It is still server-RENDERED: the first page of
 * cards is in the HTML the visitor receives, and hydration attaches the two
 * handlers to arrows that are already drawn.
 *
 * ===================================================================
 * "Read more →" HAS NO DESTINATION EITHER
 * ===================================================================
 * Same finding as the section CTA (see `SiteCarouselHeader`): canvas:113
 * draws it `<a href="#">` and a story carries `t`, `text`, `d` and `img`
 * (`website.js:22`) — no url, and no per-story page anywhere in this product
 * to point one at. Drawn as the accent text it is, reported as a gap.
 *
 * ===================================================================
 * THE PHOTO IS THE `lite` BAND, NOT A THEMED ONE
 * ===================================================================
 * canvas:213 passes a news photo through `lite(n.img)` and not `ph(…)`, so an
 * empty slot is the dark-on-light band over `#D8DDE5` with no theme colour in
 * it. The card sits on white and the band is drawn to read on white.
 */
export function NewsSection({
  data,
  theme,
}: {
  data: NewsData
  theme: SiteTheme
}) {
  const items = data.items ?? []
  const { visible, previous, next } = useSitePaging(items, SITE_PAGE_SIZE.news)

  return (
    <div style={{ background: "#fff" }}>
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "80px 24px" }}>
        <SiteCarouselHeader
          kicker={data.kicker}
          title={data.title}
          btn={data.btn}
          accent={theme.accent}
          onPrevious={previous}
          onNext={next}
        />
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
            gap: 24,
            marginTop: 30,
          }}
        >
          {visible.map((item, index) => (
            <div
              key={index}
              style={{
                background: "#fff",
                borderRadius: 6,
                boxShadow: "0 6px 24px rgba(20,28,45,.10)",
                padding: 12,
                display: "flex",
                flexDirection: "column",
              }}
            >
              <div
                style={{
                  height: 210,
                  borderRadius: 4,
                  display: "flex",
                  alignItems: "flex-end",
                  padding: 10,
                  ...siteLitePhotoBand(item.imgUrl),
                }}
              />
              {item.t ? (
                <div
                  style={{
                    fontSize: 15,
                    fontWeight: 800,
                    lineHeight: 1.4,
                    marginTop: 16,
                    color: INK_STRONG,
                  }}
                >
                  {item.t}
                </div>
              ) : null}
              {item.text ? (
                <div
                  style={{
                    fontSize: 13,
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
                  marginTop: "auto",
                  paddingTop: 18,
                  fontSize: 12,
                }}
              >
                <span style={{ color: INK_FAINTER }}>{item.d}</span>
                <span
                  style={{
                    marginLeft: "auto",
                    color: theme.accent,
                    fontWeight: 600,
                  }}
                >
                  {READ_MORE}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
