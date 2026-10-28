import { BUTTON_CHEVRON } from "../../drawn"
import { INK_SOFT, INK_STRONG, RULE_FRAME } from "../../ink"
import { sitePhotoFill } from "../../photo"
import type { SiteTheme } from "../../theme"
import type { AboutData } from "../../types"

/**
 * THE ABOUT SECTION — `University Site.dc.html:79-88`, model at canvas:211.
 *
 * ===================================================================
 * THE OFFSET FRAME IS TWO BOXES, AND THE OFFSET IS ASYMMETRIC
 * ===================================================================
 * canvas:80 draws an outlined rectangle and lays the photo over it, shifted
 * down and right:
 *
 *   the column   `padding:18px 0 0 18px`   — makes room for the shift
 *   the frame    `left:0; top:0; right:30px; bottom:30px`  — inset on two sides
 *   the photo    `position:relative`, `aspect-ratio:4 / 3`
 *
 * So the outline peeks out above and to the LEFT of the photo and is covered
 * on the other two sides. The stats section draws the mirror image of this
 * (`padding:18px 18px 0 0`, `right:0; left:30px`), which is why neither is
 * refactored into a shared frame: the numbers differ per side and a shared
 * component with a `side` flag would hide that.
 *
 * `aspect-ratio:4 / 3` here against `16 / 10` in stats, both with the same
 * 6px radius and the same `0 18px 40px` shadow geometry at different alphas —
 * `.16` on white, `.25` on the dark ground.
 *
 * ===================================================================
 * THE PHOTO BOX KEEPS ITS FLEX AND PADDING THOUGH IT HAS NO CONTENT
 * ===================================================================
 * `display:flex; align-items:flex-end; padding:14px` exists on canvas:80 to
 * bottom-align the placeholder caption inside it — and that caption is never
 * drawn (`phOn` is `false` on every branch; see `photo.ts`). The three
 * declarations are kept anyway: they are drawn attributes of a box whose size
 * they do not change, and removing them would make the next reader diff this
 * file against the canvas and find a difference to explain.
 *
 * ===================================================================
 * TWO PARAGRAPHS, AND THE SECOND IS NOT OPTIONAL-BY-ABSENCE
 * ===================================================================
 * canvas:84 and :85 are two separate divs with different top margins — 16px
 * then 12px — so `text2` is a drawn element and not a continuation. When the
 * school has set none, the div renders empty and contributes its margin,
 * which is what the canvas does; collapsing it would be tightening a layout
 * the design chose.
 *
 * ===================================================================
 * THE TITLE'S MARGIN IS 8px HERE, NOT 6px
 * ===================================================================
 * canvas:83 — `margin-top:8px` under the kicker. The same kicker-and-title
 * pair appears in five sections and the margin is NOT constant: 8px in about
 * and stats (canvas:83, :99), 6px in news, announcements, training and
 * programmes (canvas:111, :120, :129, :140). The console's preview shares one
 * `Heading` at 6px for all five; that is a drift, and it is why this pair is
 * written per section rather than shared across the two halves of the lift.
 */
export function AboutSection({
  data,
  theme,
}: {
  data: AboutData
  theme: SiteTheme
}) {
  return (
    <div style={{ background: "#fff" }}>
      <div
        style={{
          maxWidth: 1200,
          margin: "0 auto",
          padding: "84px 24px",
          display: "flex",
          flexWrap: "wrap",
          gap: 56,
          alignItems: "center",
        }}
      >
        <div
          style={{
            flex: "1 1 440px",
            position: "relative",
            padding: "18px 0 0 18px",
          }}
        >
          <div
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              right: 30,
              bottom: 30,
              border: `1px solid ${RULE_FRAME}`,
              borderRadius: 6,
            }}
          />
          <div
            style={{
              position: "relative",
              aspectRatio: "4 / 3",
              borderRadius: 6,
              background: sitePhotoFill(data.imgUrl, theme.soft),
              boxShadow: "0 18px 40px rgba(20,28,45,.16)",
              display: "flex",
              alignItems: "flex-end",
              padding: 14,
            }}
          />
        </div>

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
              letterSpacing: ".01em",
              marginTop: 8,
              color: INK_STRONG,
            }}
          >
            {data.title}
          </div>
          <div
            style={{
              fontSize: 14.5,
              lineHeight: 1.75,
              color: INK_SOFT,
              marginTop: 16,
            }}
          >
            {data.text}
          </div>
          <div
            style={{
              fontSize: 14.5,
              lineHeight: 1.75,
              color: INK_SOFT,
              marginTop: 12,
            }}
          >
            {data.text2}
          </div>
          {/*
           * canvas:86 — `<a href="#">`. `website.js:20` gives about no href
           * field, so there is no destination; drawn as a labelled block for
           * the reason `HeroSection` sets out, and reported as a design gap.
           */}
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              marginTop: 24,
              background: theme.accent,
              color: "#fff",
              fontSize: 13.5,
              fontWeight: 600,
              padding: "11px 18px",
              borderRadius: 6,
            }}
          >
            {data.btn} <span>{BUTTON_CHEVRON}</span>
          </span>
        </div>
      </div>
    </div>
  )
}
