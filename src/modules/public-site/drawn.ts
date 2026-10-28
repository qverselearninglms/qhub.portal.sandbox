/**
 * EVERY LITERAL STRING A SCHOOL'S PUBLIC PAGE RENDERS — lifted character for
 * character from `qhub_handoff/b137/University Site.dc.html`.
 *
 * ===================================================================
 * WHAT THIS FILE IS FOR
 * ===================================================================
 * This is the file a reviewer diffs against the canvas. Every value below
 * carries the canvas line it came from, so checking the lift is reading two
 * columns rather than searching twelve components for a string.
 *
 * NOTHING HERE WAS AUTHORED. No sentence was improved, no arrow was swapped
 * for an HTML entity, no capitalisation was normalised. `CONTACT` and
 * `QUICK LINKS` are upper case in the markup rather than text-transformed, so
 * they are upper case here; `Read more →` carries U+2192 and not `->`; the
 * carousel chevrons are U+2039 and U+203A and not `<`/`>`; the quote marks
 * around a testimonial are U+201C and U+201D and not `"`.
 *
 * A string the canvas does not draw is not in this file. If a surface needs
 * one, that is a design gap to raise, not a value to add here.
 */

/* ------------------------------------------------------- header and footer */

/**
 * The two links `SitePage::ALWAYS_ON` exists to guarantee — drawn twice each,
 * once in the header and once in the footer, with identical copy.
 *
 * canvas:46 and canvas:164 — "Student login"
 * canvas:47 and canvas:164 — "Apply now"
 */
export const APPLY_NOW = "Apply now"
export const STUDENT_LOGIN = "Student login"

/**
 * WHERE THOSE TWO POINT IN PRODUCTION.
 *
 * The canvas's own hrefs are prototype paths — canvas:201 sets
 * `applyHref: "Registration Form.dc.html" + regQ` and
 * `loginHref: "Student App.dc.html"`, which are the sibling files of the
 * design bundle and mean nothing in this app. The production destinations are
 * a RULING carried into this work, not a choice made in this file:
 *
 *   *Apply now* → `/register`, which already exists at
 *   `src/app/(registration)/register/page.tsx`. This link is the whole reason
 *   the go-live checklist can claim the registration form is on the website.
 *
 *   *Student login* → `/learn`, which is where the tenant root sends students
 *   today and what `SitePage`'s header docblock means by "the LMS".
 *
 * `target="_top"` IS NOT PORTED. The canvas carries it on both links
 * (canvas:46, :47, :164) because the design prototype renders inside a
 * preview iframe and the link has to break out of it. There is no iframe in
 * production, where it would only strip the browser's normal link behaviour.
 */
export const APPLY_NOW_HREF = "/register"
export const STUDENT_LOGIN_HREF = "/learn"

/**
 * The two header affordances that are icons with no visible text, so their
 * accessible name is the only copy they have.
 *
 * canvas:45 — `aria-label="Search"`
 * canvas:48 — `aria-label="Menu"`
 */
export const SEARCH_LABEL = "Search"
export const MENU_LABEL = "Menu"

/* ------------------------------------------------------------- the top bar */

/**
 * The four social badges, in the canvas's own order, with the one- or
 * two-letter mark each is drawn with and its accessible name.
 *
 * canvas:207:
 *   [["facebook", "f", "Facebook"], ["instagram", "ig", "Instagram"],
 *    ["linkedin", "in", "LinkedIn"], ["x", "x", "X"]]
 *
 * ORDER IS THE CANVAS'S AND IS LOAD-BEARING: the badges are drawn in this
 * sequence, filtered by which keys the school actually set
 * (`.filter(x => D.socials[x[0]])`), NOT in the order the `socials` object
 * happens to arrive in. A network the school has not set draws no badge.
 *
 * `x` is lower case in both the key and the mark, and `X` upper case as the
 * name — that is three separate strings in the canvas and they stay three.
 */
export const SOCIAL_BADGES: ReadonlyArray<{
  key: string
  mark: string
  name: string
}> = [
  { key: "facebook", mark: "f", name: "Facebook" },
  { key: "instagram", mark: "ig", name: "Instagram" },
  { key: "linkedin", mark: "in", name: "LinkedIn" },
  { key: "x", mark: "x", name: "X" },
]

/* ----------------------------------------------------------------- the hero */

/**
 * The label on the hero's all-news link WHEN THE SCHOOL HAS SET NONE.
 *
 * canvas:209 — `b.more = d.more || "All news"`. A falsy `more` falls back to
 * this; a set one is drawn as typed. This is the canvas's own default, which
 * is why it may be shipped at all.
 */
export const HERO_MORE_FALLBACK = "All news"

/**
 * The arrow after that link — canvas:63, `{{ b.more }} →`. U+2192.
 */
export const ARROW_RIGHT = "→"

/**
 * The rail counter, drawn as `{{ b.d.rail }} 1/{{ b.newsN }}` (canvas:63).
 *
 * THE "1" IS A LITERAL IN THE MARKUP and not a cursor: the hero's rail draws
 * every news card at once (canvas:65-67 is a grid, not a carousel) and the
 * white bar over the track is sized `100 / news.length` (canvas:209's
 * `railW`), so the counter always reads 1 of n. Reproduced as drawn rather
 * than "fixed" into a live index — a renderer that paginated the hero would
 * be designing.
 */
export const heroRailCounter = (newsCount: number): string => `1/${newsCount}`

/* ----------------------------------------------- buttons and carousel arrows */

/**
 * The chevron inside a section's primary button — canvas:61 (hero), canvas:86
 * (about), canvas:102 (stats). U+203A, in its own `<span>`.
 */
export const BUTTON_CHEVRON = "›"

/**
 * The paging arrows on the four sections that have them — news (canvas:111),
 * announcements (canvas:120), training (canvas:140) and testimonials
 * (canvas:151). U+2039 and U+203A, each with an `aria-label`.
 *
 * The canvas draws these as `<div onClick=…>`. They are REAL BUTTONS in the
 * lift: this repo's clickable-elements sweep walks all of `src/modules` and
 * `src/app` and holds clickable `<div>`s to a named list. A `<div>` here would
 * also be a control a keyboard cannot reach, on the one page in the product
 * that no visitor can sign in to ask for help with.
 */
export const PREVIOUS_LABEL = "Previous"
export const NEXT_LABEL = "Next"
export const PREVIOUS_CHEVRON = "‹"
export const NEXT_CHEVRON = "›"

/* -------------------------------------------------------- news and announcements */

/**
 * The per-card link on a news story (canvas:113) and on an announcement
 * (canvas:122). One string, drawn in both places, arrow included — U+2192.
 */
export const READ_MORE = "Read more →"

/* ------------------------------------------------------ academic programmes */

/**
 * The count under a level tab — canvas:214,
 * `n: n + " programme" + (n === 1 ? "" : "s")`, drawn inside parentheses by
 * canvas:130 (`({{ t.n }})`).
 *
 * The singular/plural split is the canvas's. The parentheses are the markup's
 * and belong to whatever draws the tab, so they are not baked in here.
 */
export const programmeCount = (n: number): string =>
  `${n} programme${n === 1 ? "" : "s"}`

/**
 * What a level tab with no programmes behind it says — canvas:134.
 *
 * Drawn when the selected tab's filtered list is empty (`b.emptyOn =
 * !b.items.length`, canvas:214), and NOT when the section has no programmes
 * at all: the publish checklist blocks that case before it can go live
 * (`SitePage::LISTS`' `progs` minimum is 1).
 */
export const NO_PROGRAMMES = "No programmes in this group yet."

/* -------------------------------------------------------------- testimonials */

/**
 * The quote marks around a testimonial — canvas:153, `“{{ b.v.quote }}”`.
 * U+201C and U+201D, in the markup rather than CSS `quotes`, so they are
 * content and belong here.
 */
export const QUOTE_OPEN = "“"
export const QUOTE_CLOSE = "”"

/* -------------------------------------------------------------- the footer */

/**
 * The two column headings — canvas:162 and canvas:163.
 *
 * UPPER CASE IN THE MARKUP. Neither span carries `text-transform`, unlike the
 * section titles around them, so these two are literally upper case and are
 * lifted that way.
 */
export const FOOTER_CONTACT = "CONTACT"
export const FOOTER_QUICK_LINKS = "QUICK LINKS"

/**
 * The platform's own byline — canvas:166. Not the school's copy and not
 * configurable; `website.js:27` names the footer "Contact, links and Powered
 * by Qverse".
 */
export const POWERED_BY = "Powered by Qverse"

/**
 * The copyright line — canvas:166, `© 2026 {{ b.school }}`.
 *
 * THE YEAR IS HARD-CODED IN THE CANVAS. It is reproduced as a literal rather
 * than computed from the clock, because substituting `new Date()` would make
 * this the one string on the page that the canvas does not determine — and on
 * 1 January it would change what every school's footer says with no design
 * decision behind it. Raised as a design gap instead.
 */
export const COPYRIGHT_YEAR = "2026"

export const copyrightLine = (school: string): string =>
  `© ${COPYRIGHT_YEAR} ${school}`

/* ------------------------------------------------------ deliberately withheld */

/**
 * THE OFFLINE CARD IS DRAWN AND IS NOT SHIPPED.
 *
 * canvas:24-26 draws a full-height card reading the school's name and then
 * "This website isn't live yet. Check back soon." — the public face of
 * `PublicSiteController::NOT_LIVE`.
 *
 * IT CARRIES NO LINKS AT ALL. Every school on the platform is unpublished
 * today, and a tenant's root is how its students reach sign-in, so rendering
 * this card would replace every existing school's entry point with a dead
 * end. The root keeps its `redirect("/learn")` for the not-live case.
 *
 * Recorded here rather than deleted so the next reader of this file can see
 * the card was weighed and withheld, not missed. The string is exported for
 * one reason only: a test can assert it is not rendered.
 */
export const OFFLINE_WITHHELD = "This website isn't live yet. Check back soon."

/**
 * THE PHOTO-PLACEHOLDER CAPTIONS ARE COMPUTED AND NEVER DRAWN.
 *
 * `canvas:198`'s `ph()` helper takes a caption — "Hero photo" (canvas:209),
 * "Campus photo" (canvas:211, :212), "Photo" (canvas:199's `lite`) — and
 * returns it as `ph`, which `canvas:56`, `:80`, `:104` and `:113` draw inside
 * `<sc-if value="{{ b.img.phOn }}">`.
 *
 * `phOn` IS `false` ON BOTH BRANCHES of `ph()` and in `lite()`. Several of
 * those `sc-if`s carry `hint-placeholder-val="{{ true }}"`, which is the
 * design tool's preview hint and not the computed value — so the captions
 * show in the canvas's own preview and never in its output. An empty photo
 * slot draws the tinted diagonal band and nothing else.
 *
 * Listed, with no export of the captions themselves, because the pattern is
 * exactly how a lift ships a string the design does not render.
 */
export const PHOTO_CAPTIONS_NOT_DRAWN = true
