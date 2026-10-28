"use client"

import { QUOTE_CLOSE, QUOTE_OPEN } from "../../drawn"
import type { SiteTheme } from "../../theme"
import type { TestimonialsData } from "../../types"
import { SITE_PAGE_SIZE, useSitePaging } from "../../hooks/useSitePaging"
import { SiteCarouselButtons } from "../SiteCarouselButtons"
import { sitePhotoBand } from "../site-photo"
import { INK_FAINTER, INK_META, INK_STRONG, LINE_CARD } from "../site-ink"

/**
 * `voices` — canvas:147-156.
 *
 * ONE testimonial at a time (canvas:215's `page(s.id, d.items, 1)`): a centred
 * uppercase title with no kicker, then a bordered card holding a 9:10 portrait
 * that overhangs the card top and bottom by 50px, an accent name badge pinned
 * over the portrait's right edge, and the quote beside it.
 *
 * `"use client"` for the arrows, for the reason `useSitePaging` gives.
 *
 * ===================================================================
 * THE THREE MEASUREMENTS THAT LOOK LIKE MISTAKES AND ARE NOT
 * ===================================================================
 *   `padding:30px 30px 30px 0` on the card (canvas:150) — no left padding at
 *   all, which is what lets the portrait's `margin-left:-14px` pull it over
 *   the border.
 *
 *   `margin:-50px 0 -50px -14px` on the portrait column (canvas:152) — the
 *   overhang. The section's own `overflow:hidden` (canvas:148) is what keeps
 *   it from adding page scroll.
 *
 *   `right:clamp(-70px, calc(380px - 100vw), 12px)` on the name badge
 *   (canvas:152) — a viewport-driven slide that moves the badge OUTSIDE the
 *   portrait on a wide screen and tucks it back in on a narrow one. Lifted
 *   verbatim, including the sign: the console's own lift of this canvas
 *   flattened it to `right: 12` (`SitePreview.tsx:1346`), which is correct for
 *   a narrow preview pane and would be wrong on a full-width public page.
 *
 * ===================================================================
 * THE ARROWS SIT ABOVE THE CARD, NOT IN THE HEADING
 * ===================================================================
 * canvas:151 positions them `absolute; right:22px; top:-58px` INSIDE the card
 * and carrying `background:#fff` — so they overlap the gap between the title
 * and the card's top border, which is why they alone of the four pairs need a
 * fill. This section therefore does not use the shared carousel heading row;
 * it draws its own title and places the pair itself.
 *
 * ===================================================================
 * THE EMPTY CASE
 * ===================================================================
 * canvas:215 falls back to `{ name: "", quote: "", role: "", img: null }` when
 * the page holds nothing, so the card is still drawn with a soft-tinted
 * portrait. The name badge, the quote and the role are each gated on having
 * something to say: an empty badge is a bare accent block 28px tall, and empty
 * quote marks are two stray glyphs.
 */
export function TestimonialsSection({
  data,
  theme,
}: {
  data: TestimonialsData
  theme: SiteTheme
}) {
  const items = data.items ?? []
  const { visible, previous, next } = useSitePaging(
    items,
    SITE_PAGE_SIZE.voices
  )
  const voice = visible[0]

  return (
    <div style={{ background: "#fff", overflow: "hidden" }}>
      <div
        style={{ maxWidth: 1200, margin: "0 auto", padding: "80px 24px 90px" }}
      >
        {data.title ? (
          <div
            style={{
              fontSize: "clamp(22px, 2.4vw, 30px)",
              fontWeight: 800,
              textTransform: "uppercase",
              textAlign: "center",
              color: INK_STRONG,
            }}
          >
            {data.title}
          </div>
        ) : null}
        <div
          style={{
            position: "relative",
            marginTop: 34,
            border: `1px solid ${LINE_CARD}`,
            borderRadius: 8,
            padding: "30px 30px 30px 0",
            display: "flex",
            flexWrap: "wrap",
            gap: 36,
            alignItems: "center",
          }}
        >
          <div
            style={{
              position: "absolute",
              right: 22,
              top: -58,
              display: "flex",
              gap: 8,
            }}
          >
            <SiteCarouselButtons
              background="#fff"
              onPrevious={previous}
              onNext={next}
            />
          </div>
          <div
            style={{
              flex: "0 1 380px",
              position: "relative",
              margin: "-50px 0 -50px -14px",
            }}
          >
            <div
              style={{
                aspectRatio: "9 / 10",
                borderRadius: 4,
                boxShadow: "0 18px 40px rgba(20,28,45,.18)",
                ...sitePhotoBand(voice?.imgUrl, theme.soft),
              }}
            />
            {voice?.name ? (
              <div
                style={{
                  position: "absolute",
                  right: "clamp(-70px, calc(380px - 100vw), 12px)",
                  top: 46,
                  background: theme.accent,
                  color: "#fff",
                  fontSize: 15,
                  fontWeight: 700,
                  padding: "14px 22px",
                  borderRadius: 4,
                  boxShadow: "0 10px 24px rgba(0,0,0,.15)",
                  whiteSpace: "nowrap",
                }}
              >
                {voice.name}
              </div>
            ) : null}
          </div>
          <div
            style={{
              flex: "1 1 360px",
              minWidth: 0,
              padding: "40px 0 0 40px",
            }}
          >
            {voice?.quote ? (
              <div style={{ fontSize: 16, lineHeight: 1.8, color: INK_META }}>
                {QUOTE_OPEN}
                {voice.quote}
                {QUOTE_CLOSE}
              </div>
            ) : null}
            {voice?.role ? (
              <div style={{ fontSize: 13, color: INK_FAINTER, marginTop: 14 }}>
                {voice.role}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}
