/**
 * THE CANVAS'S OWN INK — the colours a school's page draws that are NOT
 * theme-derived, each with the line it was read from.
 *
 * ===================================================================
 * WHY THESE ARE NOT `platform-tokens.css`
 * ===================================================================
 * Every console surface in this repo paints from the platform tokens. A
 * school's public website does not: `theme.ts` carries the four per-school
 * stops, and these nine are the greys and inks `University Site.dc.html`
 * writes as literal hexes beside them, on sections of every theme. They are
 * not a palette anybody chose here — they are transcribed, and the comment on
 * each one names where.
 *
 * SHARED ON PURPOSE. The same hexes appear across the header, the hero, about,
 * stats, news, announcements, programmes, training, testimonials and the
 * footer, so they live in one file rather than twelve. Any section component
 * in this module may import from here.
 */

/** canvas:23 body colour, :43 nav link, :111 / :151 arrow edge, :122 / :214. */
export const INK = "#1E2633"

/** canvas:83 / :102 / :113 / :122 / :129 / :142 / :149 — titles and headlines. */
export const INK_STRONG = "#141B27"

/** canvas:84 / :85 — about's two paragraphs. (And :25's withheld card.) */
export const INK_SOFT = "#5B6676"

/** canvas:42 / :113 / :122 / :134 / :142 — card body copy and empty states. */
export const INK_FAINT = "#6B7585"

/** canvas:113 / :122 / :153 — dates and a testimonial's role line. */
export const INK_FAINTER = "#8A93A1"

/** canvas:142 / :153 — the training card's meta row and the quote itself. */
export const INK_META = "#3B4554"

/** canvas:40 — the header's bottom rule. */
export const LINE_HEADER = "#EEF1F5"

/** canvas:80 — the offset frame behind about's photo. */
export const LINE_FRAME = "#D3D9E2"

/** canvas:150 — the testimonial card's border. */
export const LINE_CARD = "#E3E7EE"

/**
 * canvas:199 / :214 — the base under the untinted placeholder band, and an
 * unselected programme tab.
 *
 * Exported for the tab, which sets it directly; a photo slot reaches it
 * through `siteLitePhotoBand()` rather than naming it again.
 */
export const BAND_LITE = "#D8DDE5"
