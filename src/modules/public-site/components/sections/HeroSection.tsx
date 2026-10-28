import {
  ARROW_RIGHT,
  BUTTON_CHEVRON,
  HERO_MORE_FALLBACK,
  heroRailCounter,
} from "../../drawn"
import { sitePhotoFill } from "../../photo"
import type { SiteTheme } from "../../theme"
import type { HeroData, SiteSectionType } from "../../types"

/**
 * THE HERO AND ITS NEWS RAIL — `University Site.dc.html:54-69`, model at
 * canvas:209.
 *
 * ===================================================================
 * THE RAIL IS NOT A CAROUSEL, AND THE "1" IS A LITERAL
 * ===================================================================
 * canvas:65-67 is a `grid-template-columns:repeat(auto-fit, minmax(210px,
 * 1fr))` holding EVERY news card at once — there is no paging state, no
 * arrows and no transform. The counter above it reads `{{ b.d.rail }}
 * 1/{{ b.newsN }}` with the 1 written into the markup, and the white bar over
 * the track is sized `100 / news.length` (canvas:209's `railW`), so it covers
 * the first of n slots permanently.
 *
 * So the whole rail is STATIC, which is why this is a server component with no
 * interactivity to declare. A renderer that made the counter follow a cursor
 * would be designing a carousel the bundle does not contain. `drawn.ts`'s
 * `heroRailCounter` carries the same finding from the copy side.
 *
 * ===================================================================
 * THE FIRST CARD'S BORDER IS 1.5px AND THE REST ARE 1px
 * ===================================================================
 * canvas:209: `brd: i === 0 ? "1.5px solid " + C.accent : "1px solid
 * rgba(255,255,255,.2)"`. Two differences, not one — the accent AND the half
 * pixel. The console's own preview of this canvas
 * (`platform-websites/components/SitePreview.tsx`) renders the first card at
 * `1px` and the others at `rgba(255,255,255,.22)`; both are drifts from the
 * canvas and neither is copied here. The canvas is the authority.
 *
 * ===================================================================
 * THE HEIGHT: THE CANVAS'S FALLBACK IS SHIPPED, ITS MEASUREMENT IS NOT
 * ===================================================================
 * canvas:209 computes `min-height: calc(100vh - <chrome>px)` so the hero
 * fills the viewport below whatever sits above it, and it gets `<chrome>` two
 * ways:
 *
 *   MEASURED — `componentDidMount` installs a `ResizeObserver` on
 *   `[data-sec="topbar"]` and `[data-sec="header"]`, sums their real heights
 *   and re-renders (canvas:184-187).
 *
 *   DERIVED — until that lands, and whenever it cannot run, 42px for a top
 *   bar above the hero and 75px for a header above it.
 *
 * ONLY THE DERIVED VALUE IS PORTED. It is computed from the data, which this
 * component has, and it needs no client. The measurement needs a
 * `ResizeObserver`, a mount effect and a state round trip — which is a
 * `"use client"` boundary and a layout shift on the first paint of a page
 * whose entire job is to load fast for anonymous traffic. Carrying it would
 * be a mechanism decision, not a lift, so it is reported as not lifted rather
 * than approximated.
 *
 * The two constants are exported so a test can assert them against
 * canvas:209 without re-deriving the sum.
 */

/** canvas:209 — the top bar's assumed height when one sits above the hero. */
export const TOP_BAR_CHROME_PX = 42

/** canvas:209 — the header's assumed height when one sits above the hero. */
export const HEADER_CHROME_PX = 75

/**
 * What `100vh` has to give back, from the section types ABOVE the hero.
 *
 * Takes the types rather than the sections because that is all the sum reads,
 * and because the server has already dropped every hidden section — so the
 * canvas's own `.filter(x => x.on)` (canvas:209) has nothing left to do and
 * every type handed in is one that renders.
 */
export function heroChromeHeight(
  typesAbove: ReadonlyArray<SiteSectionType>
): number {
  return (
    (typesAbove.includes("topbar") ? TOP_BAR_CHROME_PX : 0) +
    (typesAbove.includes("header") ? HEADER_CHROME_PX : 0)
  )
}

export function HeroSection({
  data,
  theme,
  typesAbove,
}: {
  data: HeroData
  theme: SiteTheme
  /** The section types this hero is rendered beneath, in payload order. */
  typesAbove: ReadonlyArray<SiteSectionType>
}) {
  const news = data.news ?? []

  /* canvas:209 — `Math.round(100 / Math.max(1, d.news.length)) + "%"`. The
   * `Math.max` is what stops a rail with no cards dividing by zero. */
  const railWidth = Math.round(100 / Math.max(1, news.length))

  return (
    <div
      style={{
        position: "relative",
        /* The hero's empty photo slot tints with `C.deep`, not `soft`. */
        background: sitePhotoFill(data.imgUrl, theme.deep),
        color: "#fff",
        minHeight: `calc(100vh - ${heroChromeHeight(typesAbove)}px)`,
        display: "flex",
      }}
    >
      {/* canvas:55 — the left-to-right scrim that makes the copy readable. */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(90deg, rgba(10,14,24,.88) 0%, rgba(10,14,24,.62) 45%, rgba(10,14,24,.25) 100%)",
        }}
      />
      <div
        style={{
          position: "relative",
          flex: 1,
          width: "100%",
          maxWidth: 1200,
          margin: "0 auto",
          padding: "56px 24px 36px",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div style={{ flex: 1, display: "flex", alignItems: "center" }}>
          <div style={{ maxWidth: 560 }}>
            <div
              style={{
                fontSize: "clamp(24px, 3vw, 36px)",
                fontWeight: 800,
                lineHeight: 1.18,
                letterSpacing: "-0.015em",
                textWrap: "balance",
              }}
            >
              {data.title}
            </div>
            <div
              style={{
                fontSize: 14.5,
                lineHeight: 1.65,
                color: "rgba(255,255,255,.82)",
                marginTop: 14,
              }}
            >
              {data.text}
            </div>
            {/*
             * canvas:61 — the hero's primary button, drawn as
             * `<a href="#">`. `website.js:18` gives the hero no href field at
             * all, so there is no destination in the data to put here and a
             * `#` would be a link that scrolls to the top of the page. Drawn
             * as the labelled block it is, with the canvas's own measurements,
             * and reported as a design gap.
             */}
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                marginTop: 22,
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

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            paddingTop: 40,
            fontSize: 12,
            color: "rgba(255,255,255,.7)",
          }}
        >
          <span>
            {data.rail} {heroRailCounter(news.length)}
          </span>
          {/* canvas:63 — the all-news link, also `href="#"`. Same gap. */}
          <span
            style={{
              marginLeft: "auto",
              color: "#fff",
              fontWeight: 600,
              fontSize: 12.5,
            }}
          >
            {/* canvas:209 falls back with `||`, so an empty string falls back
             * too. Reproduced as `||` and not `??`. */}
            {data.more || HERO_MORE_FALLBACK} {ARROW_RIGHT}
          </span>
        </div>

        {/* canvas:64 — the hairline track with the first slot filled. */}
        <div
          style={{
            position: "relative",
            height: 1,
            background: "rgba(255,255,255,.28)",
            margin: "10px 0 14px",
          }}
        >
          <div
            style={{
              position: "absolute",
              left: 0,
              top: -1,
              height: 3,
              width: `${railWidth}%`,
              background: "#fff",
              borderRadius: 2,
            }}
          />
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
            gap: 14,
          }}
        >
          {news.map((item, i) => (
            <div
              key={i}
              style={{
                border:
                  i === 0
                    ? `1.5px solid ${theme.accent}`
                    : "1px solid rgba(255,255,255,.2)",
                background: "rgba(255,255,255,.04)",
                borderRadius: 6,
                padding: "18px 18px 16px",
                minHeight: 156,
                display: "flex",
                flexDirection: "column",
              }}
            >
              <div style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.4 }}>
                {item.t}
              </div>
              <div
                style={{
                  marginTop: "auto",
                  paddingTop: 12,
                  fontSize: 11.5,
                  color: "rgba(255,255,255,.55)",
                }}
              >
                {item.d}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
