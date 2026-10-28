import { BUTTON_CHEVRON } from "../../drawn"
import { INK_STRONG } from "../../ink"
import { sitePhotoFill } from "../../photo"
import type { SiteTheme } from "../../theme"
import type { StatsData } from "../../types"
import { isSiteIconName, siteIconStyle } from "../SiteIcon"

/**
 * STATS AND WHY US — `University Site.dc.html:92-106`, model at canvas:212.
 *
 * ===================================================================
 * TWO BLOCKS IN ONE SECTION, 84px APART
 * ===================================================================
 * `website.js:21` calls it "Four figures, then a photo with text" and that is
 * literally the drawing: a grid of stat cards, then `margin-top:84px`, then
 * the mirror of the about section's photo-and-text row. One section type, two
 * layouts, one set of `kicker`/`title`/`text`/`text2`/`btn` fields that
 * belong to the SECOND block only.
 *
 * ===================================================================
 * THE CARDS ARE `soft` ON A `dark` GROUND — BOTH FROM THE SAME PALETTE
 * ===================================================================
 * canvas:92 paints the section `b.c.dark` and canvas:94 paints each card
 * `s.c.soft`, where `s.c` is the WHOLE THEME attached to every item by
 * canvas:212's `withC()`. So a card is the lighter sibling of the ground
 * behind it, with a `rgba(255,255,255,.28)` hairline — not a tinted overlay
 * and not a token.
 *
 * `withC` is a canvas mechanism for getting the palette into a loop that only
 * has the item in scope. This component has the theme already, so the colours
 * are read from it directly: `s.c.soft` is `theme.soft` and `s.c.accent` is
 * `theme.accent`, by construction.
 *
 * ===================================================================
 * FOUR DETAILS THAT DIFFER FROM THE ABOUT SECTION'S MIRROR
 * ===================================================================
 * The lower block is the about row flipped, and the flip is not only the
 * padding:
 *
 *   the frame    `right:0; top:0; left:30px; bottom:30px` and a
 *                `rgba(255,255,255,.35)` border, not `#D3D9E2`
 *   the photo    `aspect-ratio:16 / 10`, not `4 / 3`
 *   the shadow   `0 18px 40px rgba(0,0,0,.25)`, not `rgba(20,28,45,.16)`
 *   the title    NO `letter-spacing` (canvas:99 omits the `.01em` that
 *                canvas:83 carries) and NO colour, so it inherits the
 *                section's `#fff`
 *
 * The button inverts too: white ground, `#141B27` label (canvas:102), against
 * the accent-on-white of about's. A shared CTA across the two would have to
 * take both as parameters and would still not catch the missing letter
 * spacing, so each is written where it is drawn.
 *
 * The 4px card radius is also not the 6px every other card on the page uses
 * (canvas:94 against :104, :113, :122) and is reproduced as drawn.
 */
export function StatsSection({
  data,
  theme,
}: {
  data: StatsData
  theme: SiteTheme
}) {
  const items = data.items ?? []

  return (
    <div style={{ background: theme.dark, color: "#fff" }}>
      <div
        style={{
          maxWidth: 1200,
          margin: "0 auto",
          padding: "72px 24px 84px",
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: 22,
          }}
        >
          {items.map((item, i) => (
            <div
              key={i}
              style={{
                background: theme.soft,
                border: "1px solid rgba(255,255,255,.28)",
                borderRadius: 4,
                padding: "28px 18px 24px",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 8,
                textAlign: "center",
              }}
            >
              {/* canvas:94 interpolates the name unconditionally; drawn only
               * when there is one, as on the tiles. */}
              {isSiteIconName(item.icon) && (
                <span style={siteIconStyle(item.icon, theme.accent, 44)} />
              )}
              {/*
               * `n` is FREE TEXT, not a number — website.js:21's field is
               * `["n", "Figure", "text"]`, so "18,400" and "92%" arrive as
               * typed and nothing here formats them.
               */}
              <div
                style={{
                  fontSize: 36,
                  fontWeight: 800,
                  letterSpacing: "-0.02em",
                  lineHeight: 1.1,
                }}
              >
                {item.n}
              </div>
              <div style={{ fontSize: 13.5, color: "rgba(255,255,255,.82)" }}>
                {item.label}
              </div>
            </div>
          ))}
        </div>

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 56,
            alignItems: "center",
            marginTop: 84,
          }}
        >
          <div style={{ flex: "1 1 400px", minWidth: 0 }}>
            <div
              style={{
                fontSize: 11.5,
                fontWeight: 700,
                letterSpacing: ".08em",
                color: theme.accent,
              }}
            >
              {data.kicker}
            </div>
            <div
              style={{
                fontSize: "clamp(24px, 2.6vw, 32px)",
                fontWeight: 800,
                textTransform: "uppercase",
                marginTop: 8,
              }}
            >
              {data.title}
            </div>
            <div
              style={{
                fontSize: 14.5,
                lineHeight: 1.75,
                color: "rgba(255,255,255,.8)",
                marginTop: 16,
              }}
            >
              {data.text}
            </div>
            <div
              style={{
                fontSize: 14.5,
                lineHeight: 1.75,
                color: "rgba(255,255,255,.8)",
                marginTop: 12,
              }}
            >
              {data.text2}
            </div>
            {/* canvas:102 — `<a href="#">`, no href field on the wire. */}
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                marginTop: 24,
                background: "#fff",
                color: INK_STRONG,
                fontSize: 13.5,
                fontWeight: 600,
                padding: "11px 18px",
                borderRadius: 6,
              }}
            >
              {data.btn} <span>{BUTTON_CHEVRON}</span>
            </span>
          </div>

          <div
            style={{
              flex: "1 1 440px",
              position: "relative",
              padding: "18px 18px 0 0",
            }}
          >
            <div
              style={{
                position: "absolute",
                right: 0,
                top: 0,
                left: 30,
                bottom: 30,
                border: "1px solid rgba(255,255,255,.35)",
                borderRadius: 6,
              }}
            />
            <div
              style={{
                position: "relative",
                aspectRatio: "16 / 10",
                borderRadius: 6,
                background: sitePhotoFill(data.imgUrl, theme.soft),
                boxShadow: "0 18px 40px rgba(0,0,0,.25)",
                display: "flex",
                alignItems: "flex-end",
                padding: 14,
              }}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
