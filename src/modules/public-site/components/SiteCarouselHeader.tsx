"use client"

import { SiteCarouselButtons } from "./SiteCarouselButtons"
import { SiteHeading } from "./SiteHeading"
import { INK_STRONG } from "./site-ink"

/**
 * THE HEADING ROW NEWS, ANNOUNCEMENTS AND TRAINING SHARE — canvas:111, :120
 * and :140.
 *
 * Those three lines are character-identical apart from two values: the title
 * inherits `#fff` on the two dark sections and is `#141B27` on news, and the
 * arrows take a `#fff` edge instead of `#1E2633`. Both follow from the same
 * `onDark`, so the row is one component rather than three copies that can
 * drift a pixel apart.
 *
 * ===================================================================
 * THE SECTION CTA IS NOT A LINK, BECAUSE NOTHING SAYS WHERE IT GOES
 * ===================================================================
 * The canvas draws it `<a href="#">` (canvas:111, :120, :140) and the section
 * payload carries `kicker`, `title`, `btn` and `items` — a LABEL and no
 * destination (`website.js:22-25`; see `NewsData` and friends). `href="#"` in
 * production is a live control that jumps the visitor to the top of the page,
 * which is worse than no control, and inventing a target would be designing a
 * route. So the label is drawn in the button's own box as a `<span>`, and
 * "where the section CTA points" is reported as a design gap.
 *
 * The console's own lift of this canvas reached the same shape for the same
 * reason (`platform-websites/components/SitePreview.tsx:785-797`).
 *
 * `"use client"`: the row carries the arrows, whose handlers are functions.
 */
export function SiteCarouselHeader({
  kicker,
  title,
  btn,
  accent,
  onDark,
  onPrevious,
  onNext,
}: {
  kicker: string | null | undefined
  title: string | null | undefined
  /** `d.btn` — the CTA's label. Nothing is drawn when the school set none. */
  btn: string | null | undefined
  accent: string
  onDark?: boolean
  onPrevious: () => void
  onNext: () => void
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "flex-end",
        gap: 16,
        flexWrap: "wrap",
      }}
    >
      <div style={{ minWidth: 0 }}>
        <SiteHeading
          kicker={kicker}
          title={title}
          accent={accent}
          titleColor={onDark ? null : INK_STRONG}
          titleGap={6}
        />
      </div>
      <div
        style={{
          marginLeft: "auto",
          display: "flex",
          gap: 8,
          alignItems: "center",
        }}
      >
        {btn ? (
          <span
            style={{
              background: accent,
              color: "#fff",
              fontSize: 13,
              fontWeight: 600,
              padding: "10px 18px",
              borderRadius: 6,
            }}
          >
            {btn}
          </span>
        ) : null}
        <SiteCarouselButtons
          onDark={onDark}
          onPrevious={onPrevious}
          onNext={onNext}
        />
      </div>
    </div>
  )
}
