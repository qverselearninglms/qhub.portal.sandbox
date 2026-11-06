/**
 * The per-school website builder's data model — B114.
 *
 * ===================================================================
 * THE REGISTRIES BELOW ARE DESIGN'S, PORTED AND NOT AUTHORED
 * ===================================================================
 * `THEMES`, `SECTION_TYPES` and `ICONS` are transcribed from
 * `qhub_handoff/b137/website.js`, which is the canvas's own `window.QVSite`
 * data model. Every id, label, sub-line, field key, field kind, list key and
 * min/max comes from there. Nothing here is a visual or editorial decision:
 * the project disciplines forbid this file inventing one, and a label invented
 * here would drift the console away from the canvas it was drawn from.
 *
 * WHY THEY ARE DUPLICATED CLIENT-SIDE AT ALL, since the server holds the same
 * section list (`App\Modules\Site\Support\SitePage`): the server validates a
 * section's `data` only as `required|array` and persists it with
 * `json_encode`, so it enforces no field set, no list `max` and no icon name.
 * The editor needs the field set to draw the inspector and the caps to stop an
 * operator writing a list the canvas could never render. The server's `min` IS
 * enforced, but only as a publish blocker — see `SitePublishChecklist`.
 *
 * THE SERVER IS STILL THE AUTHORITY ON WHAT EXISTS. `GET .../site` answers
 * `themes` and `templates` as lists, and the surface draws THOSE rather than
 * the constants here, so a theme added server-side appears without a frontend
 * deploy. These constants supply what the wire does not carry: the human
 * labels, the palette swatches and the per-section field shapes.
 */

/** A field's editor, from website.js's third tuple element. */
export type FieldKind = "text" | "area" | "img" | "icon"

/** One editable field on a section: [key, label, kind] in website.js. */
export interface SectionField {
  key: string
  label: string
  kind: FieldKind
}

/** A repeating list on a section, with its own fields and its min–max. */
export interface SectionList {
  key: string
  label: string
  min: number
  max: number
  fields: ReadonlyArray<SectionField>
}

export interface SectionTypeSpec {
  label: string
  sub: string
  /** Header and footer. `alwaysOn` on the wire; the switch is withheld. */
  locked?: boolean
  fields: ReadonlyArray<SectionField>
  list?: SectionList
}

const f = (key: string, label: string, kind: FieldKind): SectionField => ({
  key,
  label,
  kind,
})

/**
 * The twelve section types, keyed as the server keys them
 * (`SitePage::ORDER`), with the canvas's labels and field sets.
 *
 * TWELVE, NOT THIRTEEN. B114's prose lists twelve numbered sections and
 * website.js's `TYPES` holds twelve entries. The count is written down because
 * an earlier reading of this bundle said thirteen and that number reached a
 * design request before it was checked.
 */
export const SECTION_TYPES: Readonly<Record<string, SectionTypeSpec>> = {
  topbar: {
    label: "Top bar",
    sub: "Phone, email and social links",
    fields: [],
  },
  header: {
    label: "Header & navigation",
    sub: "Logo, menu, Apply now and Student login",
    locked: true,
    fields: [],
    list: {
      key: "nav",
      label: "Menu items",
      min: 2,
      max: 7,
      fields: [f("l", "Label", "text")],
    },
  },
  hero: {
    label: "Hero & news",
    sub: "Headline over a photo, with a news rail",
    fields: [
      f("title", "Headline", "area"),
      f("text", "Text", "area"),
      f("btn", "Button", "text"),
      f("img", "Background photo", "img"),
      f("rail", "Rail label", "text"),
      f("more", "More news button", "text"),
    ],
    list: {
      key: "news",
      label: "News rail",
      min: 1,
      max: 4,
      fields: [f("t", "Headline", "area"), f("d", "Date", "text")],
    },
  },
  tiles: {
    label: "Programme tiles",
    sub: "Four photo tiles with icons",
    fields: [],
    list: {
      key: "items",
      label: "Tiles",
      min: 2,
      max: 4,
      fields: [
        f("label", "Label", "text"),
        f("img", "Photo", "img"),
        f("icon", "Icon", "icon"),
      ],
    },
  },
  about: {
    label: "About",
    sub: "Photo with text and a button",
    fields: [
      f("kicker", "Kicker", "text"),
      f("title", "Title", "text"),
      f("text", "Text", "area"),
      f("text2", "Second paragraph", "area"),
      f("btn", "Button", "text"),
      f("img", "Photo", "img"),
    ],
  },
  stats: {
    label: "Stats & why us",
    sub: "Four figures, then a photo with text",
    fields: [
      f("kicker", "Kicker", "text"),
      f("title", "Title", "text"),
      f("text", "Text", "area"),
      f("text2", "Second paragraph", "area"),
      f("btn", "Button", "text"),
      f("img", "Photo", "img"),
    ],
    list: {
      key: "items",
      label: "Figures",
      min: 2,
      max: 4,
      fields: [
        f("n", "Figure", "text"),
        f("label", "Label", "text"),
        f("icon", "Icon", "icon"),
      ],
    },
  },
  news: {
    label: "News",
    sub: "Three news cards with arrows",
    fields: [
      f("kicker", "Kicker", "text"),
      f("title", "Title", "text"),
      f("btn", "Button", "text"),
    ],
    list: {
      key: "items",
      label: "Stories",
      min: 1,
      max: 6,
      fields: [
        f("t", "Headline", "area"),
        f("text", "Summary", "area"),
        f("d", "Date", "text"),
        f("img", "Photo", "img"),
      ],
    },
  },
  ann: {
    label: "Announcements",
    sub: "Two-by-two cards with angled photos",
    fields: [
      f("kicker", "Kicker", "text"),
      f("title", "Title", "text"),
      f("btn", "Button", "text"),
    ],
    list: {
      key: "items",
      label: "Announcements",
      min: 1,
      max: 6,
      fields: [
        f("t", "Title", "text"),
        f("text", "Text", "area"),
        f("d", "Date", "text"),
        f("img", "Photo", "img"),
      ],
    },
  },
  progs: {
    label: "Academic programmes",
    sub: "Level tabs over a programme grid",
    fields: [
      f("kicker", "Kicker", "text"),
      f("title", "Title", "text"),
      f("lv1", "Tab 1", "text"),
      f("lv2", "Tab 2", "text"),
      f("lv3", "Tab 3", "text"),
    ],
    list: {
      key: "items",
      label: "Programmes",
      min: 1,
      max: 16,
      fields: [
        f("name", "Name", "text"),
        f("lv", "Tab (1, 2 or 3)", "text"),
        f("img", "Photo", "img"),
        f("icon", "Icon", "icon"),
      ],
    },
  },
  training: {
    label: "Training centre",
    sub: "Short courses with date and duration",
    fields: [
      f("kicker", "Kicker", "text"),
      f("title", "Title", "text"),
      f("btn", "Button", "text"),
    ],
    list: {
      key: "items",
      label: "Courses",
      min: 1,
      max: 6,
      fields: [
        f("t", "Title", "text"),
        f("text", "Summary", "area"),
        f("d", "Starts", "text"),
        f("dur", "Duration", "text"),
        f("img", "Photo", "img"),
      ],
    },
  },
  voices: {
    label: "Testimonials",
    sub: "A photo, a name tag and a quote",
    fields: [f("title", "Title", "text")],
    list: {
      key: "items",
      label: "Quotes",
      min: 1,
      max: 6,
      fields: [
        f("name", "Name", "text"),
        f("role", "Role", "text"),
        f("quote", "Quote", "area"),
        f("img", "Photo", "img"),
      ],
    },
  },
  footer: {
    label: "Footer",
    sub: "Contact, links and Powered by Qverse",
    locked: true,
    fields: [f("about", "About line", "area")],
    list: {
      key: "links",
      label: "Footer links",
      min: 0,
      max: 8,
      fields: [f("l", "Label", "text")],
    },
  },
}

/**
 * The eight curated palettes, with the hexes website.js gives them.
 *
 * Harmattan first because B114 calls it "the reference look". The four stops
 * are the canvas's own names: `dark` is the band, `deep` the darker band,
 * `accent` the one bright colour and `soft` the lighter band.
 */
/**
 * The twelve sections in their drawn order, and which two cannot be hidden.
 *
 * `SECTION_TYPES`' own key order is this order, and relying on that implicitly
 * works until somebody re-sorts the object alphabetically for tidiness — at
 * which point every surface that reads it draws a school's page in the wrong
 * sequence and nothing fails. Stated once, here, so there is something to
 * compare against.
 *
 * `SitePage::ORDER` and `SitePage::ALWAYS_ON` are the server's copies, and
 * `website.js` marks the same two `locked: true`. The hideable set is what
 * `setSectionVisible()` enforces and what `siteHiddenSections` is validated
 * against: ORDER minus ALWAYS_ON, which INCLUDES the top bar — that one is
 * merely pinned in place (`isPinned()`) and may be switched off.
 */
export const SECTION_ORDER: ReadonlyArray<string> = [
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
]

/**
 * The header and the footer, which carry *Apply now* → the registration form
 * and *Student login* → the LMS. A page without them cannot be published, so
 * they are structural rather than switched on.
 */
export const ALWAYS_ON_SECTIONS: ReadonlyArray<string> = ["header", "footer"]

/** The ten an operator may switch off, in drawn order. */
export const HIDEABLE_SECTIONS: ReadonlyArray<string> = SECTION_ORDER.filter(
  (type) => !ALWAYS_ON_SECTIONS.includes(type)
)

export interface SiteTheme {
  id: string
  name: string
  dark: string
  deep: string
  accent: string
  soft: string
}

export const THEMES: ReadonlyArray<SiteTheme> = [
  {
    id: "harmattan",
    name: "Harmattan",
    dark: "#2E3F73",
    deep: "#1C2748",
    accent: "#F28C28",
    soft: "#3C4F88",
  },
  {
    id: "savanna",
    name: "Savanna",
    dark: "#1F4D3A",
    deep: "#123224",
    accent: "#D9A521",
    soft: "#2B6049",
  },
  {
    id: "crimson",
    name: "Crimson",
    dark: "#6B1E2E",
    deep: "#45121D",
    accent: "#E0B04A",
    soft: "#80303F",
  },
  {
    id: "royal",
    name: "Royal",
    dark: "#1F3FA0",
    deep: "#132868",
    accent: "#F5C518",
    soft: "#2F52B5",
  },
  {
    id: "lagoon",
    name: "Lagoon",
    dark: "#0F5560",
    deep: "#08363D",
    accent: "#F07C5A",
    soft: "#1D6A76",
  },
  {
    id: "regent",
    name: "Regent",
    dark: "#4B2A7B",
    deep: "#2F1A50",
    accent: "#E9B949",
    soft: "#5D3B90",
  },
  {
    id: "slate",
    name: "Slate",
    dark: "#2B3440",
    deep: "#191F27",
    accent: "#3BA776",
    soft: "#3A4553",
  },
  {
    id: "kola",
    name: "Kola",
    dark: "#5A3A22",
    deep: "#3A2414",
    accent: "#E07B39",
    soft: "#6E4A2F",
  },
]

export const themeById = (id: string): SiteTheme =>
  THEMES.find((t) => t.id === id) ?? THEMES[0]

/** The Solar line icons the picker offers, in website.js's order. */
export const ICONS: ReadonlyArray<string> = [
  "square-academic-cap-2",
  "diploma",
  "global",
  "users-group-rounded",
  "library",
  "clock-circle",
  "chart-2",
  "case-round",
  "test-tube",
  "pallete-2",
  "scale",
  "stethoscope",
  "monitor",
  "calculator",
  "leaf",
  "buildings-2",
  "book-bookmark",
  "notebook",
  "cup-star",
  "earth",
  "code",
  "document-text",
  "calendar",
]

/*
 * ===================================================================
 * THE WIRE SHAPE — every key verified against TenantSiteService::show()
 * ===================================================================
 * All of it camelCase, and `GET .../site` is the response body of EVERY
 * mutation too: update, visibility, updateSection, reorder, publish,
 * copyToDraft, setLogo and removeLogo all `return $this->show($tenant)`. That
 * is why the mutations below replace the cached read rather than invalidating
 * it — the answer IS the new state, so there is no second round trip and no
 * window where the surface draws the old draft.
 */

/** `status` — the three states B114's pill draws. */
export type SiteStatus =
  | "DRAFT_NOT_LIVE"
  | "LIVE_WITH_UNPUBLISHED_CHANGES"
  | "LIVE"

export interface SiteSection {
  type: string
  position: number
  visible: boolean
  /** Header and footer. The server's `ALWAYS_ON`; no show/hide switch. */
  alwaysOn: boolean
  /** The top bar, which stays first and is not reordered. */
  pinned: boolean
  data: Record<string, unknown>
}

export interface SiteContact {
  phone: string | null
  email: string | null
  address: string | null
}

export interface SiteDomain {
  instant: { host: string | null; enabled: boolean }
  custom: { host: string; status: string; cname: string } | null
  status: string
}

/** A publish blocker or a publish warning, computed BY THE SERVER. */
export interface SiteChecklistItem {
  level: "block" | "warn"
  text: string
}

export interface SiteVersion {
  version: number
  live: boolean
  publishedAt: string | null
  publishedByName: string | null
}

export interface Site {
  template: string
  templates: ReadonlyArray<string>
  theme: string
  themes: ReadonlyArray<string>
  logoPath: string | null
  logoUrl: string | null

  /**
   * The school's short name, which the logo plate PRINTS when there is no
   * logo — `Website Builder.dc.html:93`.
   *
   * The CONFIRMED one when the tenant has it, and otherwise the same initials
   * `RegistrationFormDefaults::shortNameFor()` derives for the publish
   * checklist's own no-logo warning. Served rather than abbreviated here, so
   * the console and that warning cannot disagree about the same school.
   */
  shortName: string

  /**
   * The school's name, which the builder's header PRINTS as its headline —
   * `Website Builder.dc.html:30`, 14/600.
   *
   * B167 §1 settled a question this field is the whole of: the canvas draws
   * the school's name there, and the shipped header composed "Campus ·
   * {Theme} theme" instead because this read served no name at all. The
   * ruling keeps the composed line for the institution drawer's Website
   * signpost — the drawer header already names the school — and gives the
   * builder the name. One field, two headlines.
   *
   * NEVER EMPTY. `tenants.name` is nullable, and the server falls back to the
   * slug rather than to an empty headline; `shortName` cannot stand in for it
   * because its own fallback derives initials FROM the name.
   */
  schoolName: string

  contact: SiteContact
  socials: Record<string, string>
  liveVersion: number | null
  status: SiteStatus
  draftSavedAt: string | null

  /**
   * Whether the draft differs from what is live — the boolean `status` is
   * composed FROM, served beside it.
   *
   * SERVED, NOT DERIVED HERE, for the reason `checklist` below is: parsing
   * `"LIVE_WITH_UNPUBLISHED_CHANGES"` back into a boolean would make this a
   * second authority on one fact and would break the moment the pill is
   * re-worded. `TenantSiteService` answers it from `draft_dirty`, and its own
   * note says why neither a timestamp comparison nor a snapshot diff works.
   *
   * FALSE BEFORE THE FIRST PUBLISH, even on a dirty draft: with nothing live
   * there is nothing to differ from, which is what the canvas's own guard
   * asks first (`if (L && !changed)`).
   */
  hasUnpublishedChanges: boolean
  sections: ReadonlyArray<SiteSection>
  domain: SiteDomain
  /**
   * The server computes this, so the client MUST NOT recompute it.
   * `SitePublishChecklist` owns the five blockers and three warnings B114
   * specifies, including the per-list `min` the section registry above
   * deliberately does not enforce. A second implementation here would be a
   * second authority on whether a school's site may go live.
   */
  checklist: ReadonlyArray<SiteChecklistItem>
  versions: ReadonlyArray<SiteVersion>
}

/** The settings PUT's body. `template` is absent: the server accepts no such key. */
export interface SiteSettingsPayload {
  theme?: string
  phone?: string | null
  email?: string | null
  address?: string | null
  socials?: Record<string, string>
}
