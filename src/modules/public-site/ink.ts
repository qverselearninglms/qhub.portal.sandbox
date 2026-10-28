/**
 * THE CANVAS'S NON-THEME COLOURS — the hexes that are not a school's brand.
 *
 * ===================================================================
 * WHY A SECOND COLOUR FILE BESIDE `theme.ts`
 * ===================================================================
 * `University Site.dc.html` paints with two kinds of colour and they have
 * different owners:
 *
 *   THE SCHOOL'S — `b.c.dark`, `b.c.deep`, `b.c.accent`, `b.c.soft`. Four
 *   hexes chosen by the operator, arriving as one theme id on the wire and
 *   resolved by `theme.ts`. Eight possible sets.
 *
 *   THE TEMPLATE'S — the greys and near-blacks below. Written as literals in
 *   the markup, identical for every school and every theme, and NOT settable
 *   by anyone: `#141B27` is the colour a section title is, full stop.
 *
 * The second kind is what this file holds. They are named so that a hex can
 * never be mistyped into a near-neighbour — `#1E2633`, `#141B27` and
 * `#3B4554` differ by a few digits and all read as "nearly black" — and so a
 * reviewer can count the distinct inks the canvas actually uses, which is
 * eleven.
 *
 * ===================================================================
 * NOTHING HERE IS A DECISION
 * ===================================================================
 * Every value carries the canvas line it was read from. No hex was rounded,
 * lightened, merged with a near-neighbour, or replaced with a platform token
 * — this page is explicitly NOT themed by `platform-tokens.css`, which is why
 * these are literals rather than `var(--…)`.
 *
 * `#fff` IS NOT IN THIS FILE. It appears on nearly every line of the canvas
 * and a constant for white would be read past rather than read; it is written
 * inline, exactly as the canvas writes it.
 *
 * The `rgba()` values are not here either, for a sharper reason: each one is
 * a one-off opacity on one element (`rgba(255,255,255,.82)` on the hero's
 * body text, `.55` on its news dates, `.2` on their borders) and lifting them
 * into shared names would invite a later reader to reuse one where the canvas
 * uses a different alpha. They stay at their call sites.
 */

/**
 * The body ink — `color:#1E2633` on the screen root (canvas:23).
 *
 * Also set explicitly on the header's nav links (canvas:43), the search and
 * menu icons (canvas:45, :48), the light-background carousel arrows
 * (canvas:111, :151) and the announcement and training card bodies
 * (canvas:122, :142).
 *
 * It is ALSO an inactive programme tab's label, but the literal is in the
 * model rather than the markup — canvas:130 draws `color:{{ t.fg }}` and
 * canvas:214 computes `fg: on ? "#fff" : "#1E2633"`. Cited at :214 so the
 * line named here is the line the hex is on.
 */
export const INK = "#1E2633"

/**
 * Headings and figures — `#141B27` (canvas:83, :102, :111, :113, :122, :129,
 * :142, :149).
 *
 * Darker than `INK` and used for every section title and card headline on a
 * light ground, plus the stats CTA's label where it sits on white.
 *
 * NOT the stats section's own title. canvas:99 declares NO colour and
 * inherits the `#fff` of the `b.c.dark` ground it sits on, which is why
 * `StatsSection` renders that one title with no colour of its own. An earlier
 * draft of this docblock claimed :99 "by inheritance"; the code was always
 * right and the claim was wrong.
 */
export const INK_STRONG = "#141B27"

/**
 * Body copy on white — `#5B6676` (canvas:84, :85).
 *
 * The about section's two paragraphs, and the offline card's sub-line
 * (canvas:25), which is not shipped.
 *
 * NOT the programmes group's empty line. That reads `#6B7585` (canvas:134),
 * which is `INK_MUTED` below — the two differ by one digit in one channel and
 * an earlier draft of this file attributed :134 here. The mechanical check
 * that every cited line actually contains the hex is what caught it.
 */
export const INK_SOFT = "#5B6676"

/**
 * Secondary copy — `#6B7585` (canvas:42, :113, :122, :134, :142).
 *
 * The header's small uppercase school name under the lettermark, the summary
 * line on a news story, an announcement and a training course, and the
 * programmes group's "No programmes in this group yet." line.
 */
export const INK_MUTED = "#6B7585"

/**
 * Dates and roles — `#8A93A1` (canvas:113, :122, :153).
 *
 * The faintest readable ink: a news story's date, an announcement's date, and
 * a testimonial's role line.
 */
export const INK_FAINT = "#8A93A1"

/**
 * Meta rows on a white card — `#3B4554` (canvas:142, :153).
 *
 * The training card's date-and-duration row, and the testimonial quote.
 */
export const INK_META = "#3B4554"

/**
 * The header's bottom rule — `border-bottom:1px solid #EEF1F5` (canvas:40).
 *
 * The lightest line on the page and the only one the header draws.
 */
export const RULE_HEADER = "#EEF1F5"

/**
 * The about section's offset frame — `1px solid #D3D9E2` (canvas:80).
 *
 * The outlined rectangle the photo sits over. Its dark-background twin is an
 * `rgba(255,255,255,.35)` and stays inline at canvas:104.
 */
export const RULE_FRAME = "#D3D9E2"

/**
 * The testimonial panel's border — `1px solid #E3E7EE` (canvas:150).
 */
export const RULE_PANEL = "#E3E7EE"

/**
 * THE GREY A PHOTO SLOT FALLS BACK TO ON A LIGHT SECTION — `#D8DDE5`.
 *
 * The base under `lite()`'s diagonal band (canvas:199) and the fill of an
 * inactive programme tab (canvas:214). Composed by `photo.ts` rather than
 * read directly by a section.
 */
export const PHOTO_GREY = "#D8DDE5"

/**
 * The scrim over a programme tile — `rgba(16,22,36,.52)` (canvas:132).
 *
 * Named because it is one digit away from the tile grid's own overlay,
 * `rgba(10,14,24,.5)` (canvas:74), and the two are NOT the same colour. Both
 * would otherwise be read as "the dark wash" and quietly unified.
 */
export const SCRIM_TILE = "rgba(10,14,24,.5)"
export const SCRIM_PROGRAMME = "rgba(16,22,36,.52)"
