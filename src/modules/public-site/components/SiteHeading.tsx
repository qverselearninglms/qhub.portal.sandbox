import { INK_STRONG } from "./site-ink"

/**
 * A KICKER OVER AN UPPERCASE TITLE — the pair six sections draw.
 *
 * canvas:82-83 (about), :98-99 (stats), :111 (news), :120 (announcements),
 * :129 (programmes), :140 (training).
 *
 * ===================================================================
 * WHAT IS SHARED AND WHAT IS NOT
 * ===================================================================
 * The two type treatments are identical in all six: an 11.5px/700 kicker at
 * `.08em` in the theme's accent, and a `clamp(24px, 2.6vw, 32px)`/800
 * uppercase title. THREE things differ between the six and so are props, not
 * decisions made here:
 *
 *   `titleColor`  — `#141B27` on the four light sections (canvas:83, :111,
 *                   :129) and ABSENT on the two dark ones (canvas:99, :120,
 *                   :140), where the title inherits the section's own `#fff`.
 *                   Passing `null` omits the declaration rather than writing
 *                   white, so the inherit stays an inherit.
 *   `titleGap`    — `margin-top:8px` on about and stats, `6px` on the four
 *                   carousel/centred sections. A single value would move one
 *                   group by 2px.
 *   `titleTracking` — only about carries `letter-spacing:.01em` (canvas:83).
 *
 * RETURNS A FRAGMENT, NO WRAPPER. The box around the pair is different in
 * every section — `min-width:0` inside the news/announcements/training
 * heading row, `text-align:center` on programmes, nothing at all inside
 * about's and stats' text column — so each caller keeps its own, visible at
 * the call site, and this component owns only the two type scales.
 *
 * AN ABSENT STRING DRAWS NOTHING. Every field on this payload is optional and
 * nullable (see `types/index.ts`), and the canvas is written against its own
 * seeded fixture where all of them are filled. An empty kicker rendered
 * anyway would put an 11.5px empty line above the title and shift it down —
 * so a missing value is omitted rather than drawn blank. That is the one rule
 * applied throughout this module and it adds nothing to the drawing.
 *
 * SHARED ACROSS THE MODULE: about and stats may import this too.
 */
export function SiteHeading({
  kicker,
  title,
  accent,
  titleColor = INK_STRONG,
  titleGap,
  titleTracking,
}: {
  kicker: string | null | undefined
  title: string | null | undefined
  /** The theme's accent — the kicker's colour in all six (canvas:82 etc.). */
  accent: string
  /** `null` to inherit the section's own colour, as the dark sections do. */
  titleColor?: string | null
  /** `margin-top` on the title: 8 on about and stats, 6 on the other four. */
  titleGap: 6 | 8
  /** about's `letter-spacing:.01em`, and nothing anywhere else. */
  titleTracking?: string
}) {
  return (
    <>
      {kicker ? (
        <div
          style={{
            fontSize: 11.5,
            fontWeight: 700,
            letterSpacing: ".08em",
            color: accent,
          }}
        >
          {kicker}
        </div>
      ) : null}
      {title ? (
        <div
          style={{
            fontSize: "clamp(24px, 2.6vw, 32px)",
            fontWeight: 800,
            textTransform: "uppercase",
            letterSpacing: titleTracking,
            marginTop: titleGap,
            color: titleColor ?? undefined,
          }}
        >
          {title}
        </div>
      ) : null}
    </>
  )
}
