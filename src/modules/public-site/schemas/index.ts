import { z } from "zod"

import {
  isSiteSectionType,
  type PublicSite,
  type PublicSiteSection,
  type SiteSectionType,
} from "../types"

/**
 * PARSING `GET /api/v1/site` — and the one rule that shapes the whole file.
 *
 * ===================================================================
 * AN UNKNOWN SECTION TYPE IS DROPPED, NEVER THROWN
 * ===================================================================
 * A school's published version is FROZEN: `publish()` writes the whole page
 * into `tenant_site_versions.snapshot` and the public read renders that and
 * never the editable rows. So the sections this parser meets were written by
 * whatever build was deployed when the operator pressed Publish — which may
 * be a LATER one than the build doing the parsing, in either direction: a
 * thirteenth section type added server-side, or a web deploy rolled back
 * behind an API that already serves one.
 *
 * If an unknown type threw, that school's ENTIRE page would disappear —
 * including the header and the footer, which are the only two links the
 * platform guarantees (`SitePage::ALWAYS_ON`). One section this build cannot
 * draw must cost that section and nothing else. So `sections` is parsed as a
 * list of unknowns and narrowed one at a time, and anything that does not
 * narrow is skipped.
 *
 * THE SAME TOLERANCE DOES NOT EXTEND TO THE ENVELOPE. A body with no `live`
 * boolean is not a site at all, and guessing which of the two states it meant
 * is worse than failing: the caller turns a failed parse into null and the
 * page falls back, which is honest. Only the per-section layer is lenient.
 *
 * ===================================================================
 * AN EMPTY PHP ARRAY ARRIVES AS `[]`, NOT `{}`
 * ===================================================================
 * This is load-bearing and was verified against zod 4 rather than assumed:
 * `z.looseObject({}).safeParse([])` FAILS with `invalid_type`.
 *
 * Three fields on this payload can be empty PHP arrays, and `json_encode`
 * writes an empty array as `[]`:
 *
 *   `data` — `TenantSite::forThisSchool()` seeds every section with
 *            `'data' => null`, and `SitePhoto::withUrls((array) null)`
 *            returns `[]`. A school that published without opening the
 *            builder sends `"data": []` on all twelve sections.
 *   `socials` — `(array) ($site->socials ?? [])`, empty until one is set.
 *   `contact` — `$snapshot['contact'] ?? []`, for a snapshot written before
 *            the key existed.
 *
 * So each of those three is normalised: an empty array means the empty
 * object. A NON-empty array is left alone and fails the object parse, because
 * a populated list where an object belongs is a real shape mismatch rather
 * than PHP's encoding of emptiness.
 */

/* --------------------------------------------------------------- the pieces */

/**
 * PHP's empty array, read as the empty object.
 *
 * `z.preprocess` and not `.catch()`: a catch would swallow every parse failure
 * on the field, and the only failure being corrected here is this one.
 */
const phpEmptyArrayAsObject = (value: unknown): unknown =>
  Array.isArray(value) && value.length === 0 ? {} : value

/**
 * Every text field on this payload is optional AND nullable, for the reason
 * the types file gives: the server validates `data` as `required|array` and
 * nothing else, so a missing key and a null key are both real.
 */
const text = z.string().nullish()

/** A photo slot: the stored key, and the address the server decorated it with. */
const photoSlot = {
  img: text,
  imgUrl: text,
}

/**
 * `looseObject` throughout, so a key this build does not know rides along
 * instead of failing the school's page — the section-level reading of the
 * same rule the type union gets.
 */
const navItemSchema = z.looseObject({
  l: text,
  /** Not sent today. See `SiteNavItem` for why it is typed at all. */
  href: text,
})

/**
 * A list field, read defensively on two axes.
 *
 * NULLISH, because a section whose list has never been edited has no key for
 * it. And each ENTRY is caught rather than required: one malformed item in a
 * school's news list must not take the section with it, for the same reason
 * an unknown section type must not take the page.
 *
 * AND AN ABSENT LIST BECOMES `[]` RATHER THAN STAYING ABSENT. This is the
 * argument `SitePhoto::withUrls()` makes for using `array_key_exists` over
 * `isset` — "the difference between a consistent shape and a surprising one".
 * A missing key, a null and an empty list all mean the same thing to a
 * renderer, and leaving three spellings of it on the parsed object would put a
 * nullish guard in front of every `.map()` on the page, where exactly one of
 * them would eventually be forgotten. The TYPES stay optional-and-nullable
 * because that is what the WIRE carries; this is what the parse guarantees
 * after reading it.
 */
const listOf = <T extends z.ZodType>(item: T) =>
  z
    .array(item.nullish())
    .nullish()
    .transform((rows) =>
      (rows ?? []).filter((row): row is z.output<T> => row != null)
    )

/* ------------------------------------------- the twelve per-section schemas */

const topBarDataSchema = z.looseObject({})

const headerDataSchema = z.looseObject({
  nav: listOf(navItemSchema),
})

const heroDataSchema = z.looseObject({
  title: text,
  text: text,
  btn: text,
  rail: text,
  more: text,
  ...photoSlot,
  news: listOf(z.looseObject({ t: text, d: text })),
})

const tilesDataSchema = z.looseObject({
  items: listOf(z.looseObject({ label: text, icon: text, ...photoSlot })),
})

const aboutDataSchema = z.looseObject({
  kicker: text,
  title: text,
  text: text,
  text2: text,
  btn: text,
  ...photoSlot,
})

const statsDataSchema = z.looseObject({
  kicker: text,
  title: text,
  text: text,
  text2: text,
  btn: text,
  ...photoSlot,
  items: listOf(z.looseObject({ n: text, label: text, icon: text })),
})

const newsDataSchema = z.looseObject({
  kicker: text,
  title: text,
  btn: text,
  items: listOf(z.looseObject({ t: text, text: text, d: text, ...photoSlot })),
})

const announcementsDataSchema = z.looseObject({
  kicker: text,
  title: text,
  btn: text,
  items: listOf(z.looseObject({ t: text, text: text, d: text, ...photoSlot })),
})

const programmesDataSchema = z.looseObject({
  kicker: text,
  title: text,
  lv1: text,
  lv2: text,
  lv3: text,
  items: listOf(
    z.looseObject({ name: text, lv: text, icon: text, ...photoSlot })
  ),
})

const trainingDataSchema = z.looseObject({
  kicker: text,
  title: text,
  btn: text,
  items: listOf(
    z.looseObject({ t: text, text: text, d: text, dur: text, ...photoSlot })
  ),
})

const testimonialsDataSchema = z.looseObject({
  title: text,
  items: listOf(
    z.looseObject({ name: text, role: text, quote: text, ...photoSlot })
  ),
})

const footerDataSchema = z.looseObject({
  about: text,
  links: listOf(navItemSchema),
})

/**
 * One schema per wire type, keyed exactly as `SitePage.php` keys them.
 *
 * `Record<SiteSectionType, …>` and not a loose object: adding a member to
 * `SITE_SECTION_TYPES` without a schema here is a typecheck failure, which is
 * the only mechanism that keeps the union and the parser from drifting apart.
 */
export const SITE_SECTION_DATA_SCHEMAS: Readonly<
  Record<SiteSectionType, z.ZodType>
> = {
  topbar: topBarDataSchema,
  header: headerDataSchema,
  hero: heroDataSchema,
  tiles: tilesDataSchema,
  about: aboutDataSchema,
  stats: statsDataSchema,
  news: newsDataSchema,
  ann: announcementsDataSchema,
  progs: programmesDataSchema,
  training: trainingDataSchema,
  voices: testimonialsDataSchema,
  footer: footerDataSchema,
}

/* ----------------------------------------------------- narrowing a section */

/**
 * The envelope every section carries, whatever its type.
 *
 * `data` is read as `unknown` here and parsed by the per-type schema in the
 * step below, because a discriminated union would have to know the type to
 * pick a member — and an unrecognised discriminant is exactly the case this
 * file exists to survive.
 */
const rawSectionSchema = z.looseObject({
  type: z.string(),
  data: z.preprocess(phpEmptyArrayAsObject, z.unknown()),
})

/**
 * One wire section, or null to drop it.
 *
 * Three ways a section is dropped, all silent and all deliberate:
 *   - it is not an object with a string `type` (not a section);
 *   - its `type` is not one of `SitePage::ORDER` (a later build's section);
 *   - its `data` does not parse (a shape this build cannot draw).
 *
 * Silent because the alternative is a console error on a visitor's page that
 * no visitor can act on. A section that cannot be drawn is simply absent, and
 * the rest of the school's page renders.
 */
export function narrowSection(value: unknown): PublicSiteSection | null {
  const raw = rawSectionSchema.safeParse(value)

  if (!raw.success) return null
  if (!isSiteSectionType(raw.data.type)) return null

  const data = SITE_SECTION_DATA_SCHEMAS[raw.data.type].safeParse(raw.data.data)

  if (!data.success) return null

  // The union is keyed by the same literal that chose the schema, so this pair
  // is consistent by construction — which the cast records rather than claims.
  return { type: raw.data.type, data: data.data } as PublicSiteSection
}

/* --------------------------------------------------------- the two bodies */

export const publicSiteNotLiveSchema = z.looseObject({
  live: z.literal(false),
  message: z.string(),
})

export const publicSiteLiveSchema = z.looseObject({
  live: z.literal(true),
  version: z.number().int(),
  publishedAt: z.string().nullable(),
  template: z.string().nullable(),
  theme: z.string().nullable(),
  logoPath: z.string().nullable(),
  logoUrl: z.string().nullable(),
  contact: z.preprocess(
    phpEmptyArrayAsObject,
    z.looseObject({ phone: text, email: text, address: text })
  ),
  socials: z.preprocess(
    phpEmptyArrayAsObject,
    z.record(z.string(), z.string())
  ),
  /**
   * Narrowed per entry, so one section this build cannot draw costs that
   * section and not the page. Already visible-only and already in position
   * order when it arrives — `visibleSections()` does both server-side — so
   * there is nothing to filter or sort here.
   */
  sections: z
    .array(z.unknown())
    .nullish()
    .transform((rows) =>
      (rows ?? [])
        .map(narrowSection)
        .filter((section): section is PublicSiteSection => section !== null)
    ),
})

/**
 * Either shape. A union and not a `live`-keyed branch by hand, so a body that
 * is neither fails rather than being read as the less alarming of the two.
 */
export const publicSiteSchema = z.union([
  publicSiteNotLiveSchema,
  publicSiteLiveSchema,
])

/** `{ data: … }`, which is the envelope every read in this API uses. */
export const publicSiteResponseSchema = z.looseObject({
  data: publicSiteSchema,
})

/**
 * The parsed site, or null.
 *
 * Returns the TYPES' shape rather than zod's inference: the two agree, and the
 * types file is the one a renderer reads.
 */
export function parsePublicSiteResponse(body: unknown): PublicSite | null {
  const parsed = publicSiteResponseSchema.safeParse(body)

  return parsed.success ? (parsed.data.data as PublicSite) : null
}
