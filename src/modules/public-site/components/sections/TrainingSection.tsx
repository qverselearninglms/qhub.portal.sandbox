"use client"

import type { SiteTheme } from "../../theme"
import type { TrainingData } from "../../types"
import { SITE_PAGE_SIZE, useSitePaging } from "../../hooks/useSitePaging"
import { SiteCarouselHeader } from "../SiteCarouselHeader"
import { siteIconMask } from "../site-icon"
import { siteLitePhotoBand } from "../site-photo"
import { INK, INK_FAINT, INK_META, INK_STRONG } from "../site-ink"

/**
 * `training` — canvas:138-145.
 *
 * Three courses at a time (canvas:213) on the theme's `dark` ground, in white
 * cards. The card is the news card with two differences the canvas makes
 * deliberately: its photo is 200px rather than 210 and carries no inner
 * padding at all, and its footer is a meta row of two icon-and-text pairs —
 * a start date and a duration — instead of a date and a link.
 *
 * `"use client"` for the arrows, for the reason `NewsSection` gives.
 *
 * ===================================================================
 * THE TWO ICONS, AND THE COLOUR THEY TAKE
 * ===================================================================
 * `calendar.svg` and `clock-circle.svg` (canvas:142), each a 16px mask filled
 * with `n.c.dark` — the THEME's dark stop, not the row's own `#3B4554` text
 * colour. That is the one place on the page where an icon and the text beside
 * it are deliberately different colours, so the two values are passed
 * separately rather than one inherited from the other.
 *
 * Both files are present at `public/site-icons/`, verified by listing it.
 *
 * ===================================================================
 * THERE IS NO "Read more" HERE
 * ===================================================================
 * A training card draws `t`, `text`, `d` and `dur` (`website.js:25`) and no
 * link of any kind — the canvas gives the section's own CTA and nothing per
 * card. Nothing is added to match the news card.
 */
export function TrainingSection({
  data,
  theme,
}: {
  data: TrainingData
  theme: SiteTheme
}) {
  const items = data.items ?? []
  const { visible, previous, next } = useSitePaging(
    items,
    SITE_PAGE_SIZE.training
  )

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
                color: INK,
                borderRadius: 6,
                padding: 12,
                display: "flex",
                flexDirection: "column",
              }}
            >
              <div
                style={{
                  height: 200,
                  borderRadius: 4,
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
                  gap: 22,
                  marginTop: "auto",
                  paddingTop: 18,
                  fontSize: 12.5,
                  color: INK_META,
                }}
              >
                {item.d ? (
                  <span
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 7,
                    }}
                  >
                    <span style={siteIconMask("calendar", theme.dark, 16)} />
                    {item.d}
                  </span>
                ) : null}
                {item.dur ? (
                  <span
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 7,
                    }}
                  >
                    <span
                      style={siteIconMask("clock-circle", theme.dark, 16)}
                    />
                    {item.dur}
                  </span>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
