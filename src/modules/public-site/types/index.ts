/**
 * A SCHOOL'S PUBLIC WEBSITE, AS `GET /api/v1/site` SENDS IT — B114/b137.
 *
 * ===================================================================
 * THE TWO SHAPES, AND WHY `live: false` IS NOT AN ERROR
 * ===================================================================
 * `PublicSiteController::show()` answers exactly two bodies under one 200:
 *
 *   { data: { live: false, message: "This website isn't live yet." } }
 *   { data: { live: true, version, publishedAt, template, theme, logoPath,
 *             logoUrl, contact, socials, sections } }
 *
 * The unpublished answer is a 200 and not a 404 by explicit argument in that
 * controller — "the school's address DOES resolve, there is simply nothing on
 * it, and a 404 would be indistinguishable from a typo'd host". So it is a
 * STATE of the site and typed as one, beside the live shape, rather than
 * collapsed into the read's failure case.
 *
 * ===================================================================
 * TWO PROPERTIES OF `sections` THE SERVER ALREADY GUARANTEES
 * ===================================================================
 * `visibleSections()` filters on `visible === true` and `usort`s by
 * `position` BEFORE serialising, and neither key survives into the payload. So
 * a section on the wire is visible and the array is in render order — there is
 * nothing here to sort and no flag to check. A hidden section is not served at
 * all rather than served with a flag, which is why no `visible` field exists
 * on `PublicSiteSection` to be forgotten.
 *
 * ===================================================================
 * WHERE EACH `data` SHAPE COMES FROM
 * ===================================================================
 * NOT from the server, which validates `data` only as `required|array` and
 * persists it with `json_encode` (`TenantSiteService::updateSection()`), and
 * seeds it as `null`. The field set is the CANVAS'S:
 * `qhub_handoff/b137/website.js:15-27`'s `TYPES`, whose `fields` tuples and
 * `list` give every key below, and whose `seed()` (website.js:31-71) shows
 * each one filled. The same registry is already ported for the console at
 * `src/modules/platform-websites/types/index.ts` (`SECTION_TYPES`), and these
 * interfaces are the render-side reading of it.
 *
 * EVERY FIELD IS OPTIONAL AND NULLABLE, which is not defensive padding — it
 * is the wire. The server enforces no field set at all, so a school that has
 * never opened the builder publishes sections whose `data` is `{}`, and one
 * that cleared a photo publishes `img: null`. A non-optional field here would
 * be a claim the server does not make.
 *
 * ===================================================================
 * `imgUrl` IS A SIBLING, NEVER A REPLACEMENT
 * ===================================================================
 * `SitePhoto::withUrls()` adds `imgUrl` beside `img` at both levels it knows —
 * a section's own `data.img`, and `data.<listKey>[i].img` — and leaves the
 * stored path in place, because "the path is what publish() freezes and what
 * an orphan check compares". It uses `array_key_exists` and not `isset`
 * deliberately, so an UNFILLED slot (`img: null`) still comes back carrying
 * `imgUrl: null` rather than no key at all.
 *
 * SO NOTHING HERE BUILDS A URL. `imgUrl` is the address; `img` is a storage
 * key that renders nothing.
 */

/* ------------------------------------------------------- the section types */

/**
 * The twelve, with the exact string values `SitePage.php` declares.
 *
 * THE KEYS ARE THE CANVAS'S AND SIX OF THEM READ WRONG. `SitePage`'s own
 * docblock records that an earlier draft invented `top_bar`,
 * `programme_tiles`, `announcements`, `academic_programmes`,
 * `training_centre` and `testimonials` "because they read better", and had to
 * be reverted: `website.js` keys `TYPES` on exactly these strings. `topbar`,
 * `tiles`, `ann`, `progs`, `training` and `voices` are the wire values; the
 * readable labels are the console's business, not this module's.
 */
export const SITE_SECTION_TYPES = [
  "topbar",
  "header",
  "hero",
  "tiles",
  "about",
  "stats",
  "news",
  "ann",
  "progs",
  "training",
  "voices",
  "footer",
] as const

export type SiteSectionType = (typeof SITE_SECTION_TYPES)[number]

/**
 * The two `SitePage::ALWAYS_ON` holds, for the reason it gives: they carry
 * *Apply now* → the registration form and *Student login* → the LMS, and "a
 * school that could hide them could publish a site with no way to register".
 *
 * Stated here because the renderer draws those two links, and a build that
 * started treating the header as optional would drop them silently.
 */
export const ALWAYS_ON_SECTION_TYPES = ["header", "footer"] as const

export function isSiteSectionType(value: string): value is SiteSectionType {
  return (SITE_SECTION_TYPES as ReadonlyArray<string>).includes(value)
}

/* ---------------------------------------------------------- shared pieces */

/**
 * A photo slot, wherever one appears — nineteen of them, all keyed `img`
 * (`SitePhoto`'s class head counts them).
 */
export interface SitePhotoSlot {
  /** The stored storage key. Renders nothing; it is `imgUrl`'s input. */
  img?: string | null
  /** The address, decorated by the server. Null when the slot is empty. */
  imgUrl?: string | null
}

/**
 * ONE MENU ITEM — and it carries a label and no destination.
 *
 * `website.js:17`'s header list declares exactly one field,
 * `[["l", "Label", "text"]]`, and the canvas draws every nav item as
 * `<a href="#">` (`University Site.dc.html:43`). The same is true of the
 * footer's quick links (website.js:27, canvas:163). `href` is typed optional
 * because the shape is free-form JSON on the server and a later builder could
 * add one — NOT because anything sends it today. A renderer finding no `href`
 * draws the label without a link rather than inventing a destination.
 */
export interface SiteNavItem {
  l?: string | null
  href?: string | null
}

/* ----------------------------------------------- the twelve `data` shapes */

/**
 * `topbar` — no fields and no list (website.js:16).
 *
 * The phone, the email and the social links it draws are TOP-LEVEL payload
 * (`contact`, `socials`), not section data, which is why this is empty rather
 * than wrong.
 */
export type TopBarData = Record<string, never>

/** `header` — website.js:17. */
export interface HeaderData {
  nav?: ReadonlyArray<SiteNavItem> | null
}

/** `hero` — website.js:18. */
export interface HeroData extends SitePhotoSlot {
  title?: string | null
  text?: string | null
  btn?: string | null
  /** The rail's own label, drawn before "1/<n>" (canvas:63). */
  rail?: string | null
  /** The all-news link's label. The canvas defaults it — see `drawn.ts`. */
  more?: string | null
  news?: ReadonlyArray<SiteHeroNewsItem> | null
}

/** One card on the hero's news rail — website.js:18's `news` list. */
export interface SiteHeroNewsItem {
  /** Headline. */
  t?: string | null
  /** Date, free text. */
  d?: string | null
}

/** `tiles` — website.js:19. */
export interface TilesData {
  items?: ReadonlyArray<SiteTileItem> | null
}

export interface SiteTileItem extends SitePhotoSlot {
  label?: string | null
  /** One of `website.js:29`'s Solar line icon names. */
  icon?: string | null
}

/** `about` — website.js:20. */
export interface AboutData extends SitePhotoSlot {
  kicker?: string | null
  title?: string | null
  text?: string | null
  text2?: string | null
  btn?: string | null
}

/** `stats` — website.js:21. */
export interface StatsData extends SitePhotoSlot {
  kicker?: string | null
  title?: string | null
  text?: string | null
  text2?: string | null
  btn?: string | null
  items?: ReadonlyArray<SiteStatItem> | null
}

export interface SiteStatItem {
  /** The figure, as free text — "18,400", not a number. */
  n?: string | null
  label?: string | null
  icon?: string | null
}

/** `news` — website.js:22. */
export interface NewsData {
  kicker?: string | null
  title?: string | null
  btn?: string | null
  items?: ReadonlyArray<SiteNewsItem> | null
}

export interface SiteNewsItem extends SitePhotoSlot {
  /** Headline. */
  t?: string | null
  /** Summary. */
  text?: string | null
  /** Date, free text. */
  d?: string | null
}

/** `ann` — website.js:23. Same four keys as a news story, different drawing. */
export interface AnnouncementsData {
  kicker?: string | null
  title?: string | null
  btn?: string | null
  items?: ReadonlyArray<SiteAnnouncementItem> | null
}

export interface SiteAnnouncementItem extends SitePhotoSlot {
  t?: string | null
  text?: string | null
  d?: string | null
}

/** `progs` — website.js:24. */
export interface ProgrammesData {
  kicker?: string | null
  title?: string | null
  /** The three tab labels. A tab with no label is not drawn (canvas:214). */
  lv1?: string | null
  lv2?: string | null
  lv3?: string | null
  items?: ReadonlyArray<SiteProgrammeItem> | null
}

export interface SiteProgrammeItem extends SitePhotoSlot {
  name?: string | null
  /**
   * WHICH TAB — "1", "2" or "3", AS A STRING. website.js:24's field is
   * `["lv", "Tab (1, 2 or 3)", "text"]` and the canvas compares
   * `String(x.lv) === k` (canvas:214), so a value typed into a text box is
   * what arrives. Typed `string` here and compared as one.
   */
  lv?: string | null
  icon?: string | null
}

/** `training` — website.js:25. */
export interface TrainingData {
  kicker?: string | null
  title?: string | null
  btn?: string | null
  items?: ReadonlyArray<SiteTrainingItem> | null
}

export interface SiteTrainingItem extends SitePhotoSlot {
  t?: string | null
  text?: string | null
  /** "Starts" in the builder's label; free text. */
  d?: string | null
  /** Duration — "12 weeks". */
  dur?: string | null
}

/** `voices` — website.js:26. */
export interface TestimonialsData {
  title?: string | null
  items?: ReadonlyArray<SiteTestimonialItem> | null
}

export interface SiteTestimonialItem extends SitePhotoSlot {
  name?: string | null
  role?: string | null
  quote?: string | null
}

/** `footer` — website.js:27. */
export interface FooterData {
  /** The about line under the short name. */
  about?: string | null
  links?: ReadonlyArray<SiteNavItem> | null
}

/* -------------------------------------------------------- the section union */

export type PublicSiteSection =
  | { type: "topbar"; data: TopBarData }
  | { type: "header"; data: HeaderData }
  | { type: "hero"; data: HeroData }
  | { type: "tiles"; data: TilesData }
  | { type: "about"; data: AboutData }
  | { type: "stats"; data: StatsData }
  | { type: "news"; data: NewsData }
  | { type: "ann"; data: AnnouncementsData }
  | { type: "progs"; data: ProgrammesData }
  | { type: "training"; data: TrainingData }
  | { type: "voices"; data: TestimonialsData }
  | { type: "footer"; data: FooterData }

/** The `data` of whichever section it is. */
export type PublicSiteSectionData = PublicSiteSection["data"]

/* ----------------------------------------------------------- the two bodies */

/**
 * The top bar's and footer's contact block.
 *
 * All three NULLABLE: the snapshot writes `$site->phone`, `$site->email` and
 * `$site->address` straight through and those columns are nullable. The
 * publish checklist BLOCKS on a missing phone or an invalid email, so a live
 * site has both in practice — but `address` has no blocker at all, and a
 * renderer that assumed one would print "null" in the footer.
 */
export interface PublicSiteContact {
  phone?: string | null
  email?: string | null
  address?: string | null
}

/**
 * The social links, keyed by network.
 *
 * `facebook`, `instagram`, `linkedin` and `x` are the four the canvas draws,
 * in that order (canvas:207), and it draws only the ones with a truthy value.
 * Typed as an open record because the column is free-form `array` on the
 * server (`TenantSite`'s `socials` cast) and the console writes whatever keys
 * it is given — an unknown network arrives here rather than failing a parse,
 * and the renderer ignores it because the canvas draws no badge for it.
 */
export type PublicSiteSocials = Record<string, string>

/** The school has published nothing. A state, not a failure. */
export interface PublicSiteNotLive {
  live: false
  /** `PublicSiteController::NOT_LIVE`, which is B114's own sentence. */
  message: string
}

/** The latest published version, frozen. */
export interface PublicSiteLive {
  live: true
  version: number
  /** ISO-8601, or null on a version written with no timestamp. */
  publishedAt: string | null
  /** `campus` is the only one that exists (`SitePage::TEMPLATE_DEFAULT`). */
  template: string | null
  /** One of `SitePage::THEMES`. Resolved through `theme.ts`, never read raw. */
  theme: string | null
  /** The stored key. `logoUrl` is the address. */
  logoPath: string | null
  logoUrl: string | null
  contact: PublicSiteContact
  socials: PublicSiteSocials
  /** Visible only, in position order, unknown types already dropped. */
  sections: ReadonlyArray<PublicSiteSection>
}

export type PublicSite = PublicSiteNotLive | PublicSiteLive

export function isPublicSiteLive(site: PublicSite): site is PublicSiteLive {
  return site.live
}

/**
 * THE PAYLOAD DOES NOT CARRY THE SCHOOL'S NAME.
 *
 * The canvas draws the school's full name and its short name in four places —
 * the lettermark when there is no logo (canvas:42), the footer's heading
 * (canvas:161), the footer's copyright (canvas:166) and the header's logo
 * `aria-label` (canvas:41) — and takes all of them from `st.school` /
 * `st.short`, which is the BUILDER'S OWN local store (website.js:78), not the
 * published snapshot. `GET /site` has no field for either.
 *
 * `GET /tenant/public` does: `getTenantBranding()` serves `name` and
 * `shortName` and is already cached per host. A renderer needs both reads.
 * Recorded here rather than guessed at, so the second read is a deliberate
 * composition and not something a later stage discovers mid-lift.
 */
export type SiteSchoolIdentity = {
  /** The full name — `TenantBranding.name`. */
  school: string
  /** The short name — `TenantBranding.shortName`. */
  short: string
}
