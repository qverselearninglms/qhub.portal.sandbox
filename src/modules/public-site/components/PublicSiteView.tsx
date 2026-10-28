import type { ReactElement } from "react"

import { INK } from "../ink"
import { siteTheme, type SiteTheme } from "../theme"
import type {
  PublicSiteContact,
  PublicSiteLive,
  PublicSiteSection,
  PublicSiteSocials,
  SiteSchoolIdentity,
  SiteSectionType,
} from "../types"
import { AboutSection } from "./sections/AboutSection"
import { AnnouncementsSection } from "./sections/AnnouncementsSection"
import { FooterSection } from "./sections/FooterSection"
import { HeaderSection } from "./sections/HeaderSection"
import { HeroSection } from "./sections/HeroSection"
import { NewsSection } from "./sections/NewsSection"
import { ProgrammesSection } from "./sections/ProgrammesSection"
import { StatsSection } from "./sections/StatsSection"
import { TestimonialsSection } from "./sections/TestimonialsSection"
import { TilesSection } from "./sections/TilesSection"
import { TopBarSection } from "./sections/TopBarSection"
import { TrainingSection } from "./sections/TrainingSection"
import "./site-page.css"

/**
 * A SCHOOL'S PUBLISHED WEBSITE, WHOLE — `University Site.dc.html:23-172`.
 *
 * ===================================================================
 * THE PAGE IS THE SERVER'S LIST, IN THE SERVER'S ORDER
 * ===================================================================
 * The canvas's own loop is `<sc-for list="{{ blocks }}" as="b">` (canvas:28)
 * over `D.sections.filter(s => s.on)` (canvas:204) — every visible section, in
 * the order the snapshot holds them, each wrapped in one positioned block.
 *
 * BOTH OF THOSE JOBS ARE ALREADY DONE WHEN THE PAYLOAD ARRIVES.
 * `PublicSiteController::visibleSections()` filters on `visible === true` and
 * `usort`s by `position` before serialising, and neither key survives into the
 * response. So this component does NOT filter and does NOT sort: a hidden
 * section is not in the array to skip, and re-sorting on a field that is not
 * on the wire would be sorting on `undefined`. It maps.
 *
 * AND IT DOES NOT SPECIAL-CASE THE HEADER OR THE FOOTER. They are
 * `SitePage::ALWAYS_ON`, which is enforced where the operator edits — not
 * here. A renderer that injected a header when the payload carried none would
 * be drawing a section from no data, and one that asserted their presence
 * would turn a server-side bug into a blank page. It renders what arrives.
 *
 * ===================================================================
 * A TYPE NOTHING DRAWS COSTS THAT SECTION, NOT THE PAGE
 * ===================================================================
 * `narrowSection()` has already dropped every wire `type` outside
 * `SitePage::ORDER`, so in practice nothing reaches the switch below that it
 * cannot draw. The `default: return null` is still there, and it is not dead
 * weight: it is what makes a thirteenth section type added to
 * `SITE_SECTION_TYPES` — ahead of a component for it — cost that one block
 * instead of throwing inside a server component and taking the school's whole
 * front door with it. The same argument the schema makes for parsing one
 * section at a time.
 *
 * ===================================================================
 * THE THREE VALUES THAT ARE NOT SECTION DATA
 * ===================================================================
 * `contact`, `socials` and `logoUrl` are TOP-LEVEL payload and are drawn by
 * sections that carry none of them in their own `data`: the top bar draws the
 * phone, the email and the social badges (canvas:33-35, model at canvas:207),
 * the header draws the logo (canvas:41) and the footer draws the contact block
 * (canvas:162). The canvas hands them down the same way — they are on `base`
 * (canvas:201), merged into every block — so they are passed to the sections
 * that draw them rather than reached for inside one.
 *
 * `identity` IS THE FOURTH, AND IT IS NOT ON THIS PAYLOAD AT ALL. The school's
 * name and short name come from a second read; `types/index.ts`'s
 * `SiteSchoolIdentity` records why, and `identity.ts` composes it.
 */

/**
 * The class this page's own sheet is scoped to.
 *
 * Not a theme root like `.qhub-console` / `.qhub-learn` / `.qhub-portal`: it
 * carries no tokens and no colours, because a school's site is painted from
 * its own theme (`theme.ts`) and the canvas's own inks (`ink.ts`). It exists
 * so `site-page.css` can reach the one rule an inline style cannot express.
 */
export const SITE_ROOT_CLASS = "qhub-site"

/**
 * canvas:23 — `font-family:Geist, sans-serif`.
 *
 * The canvas loads Geist from Google Fonts in its own helmet (canvas:11-13).
 * This app loads the same family through `next/font/google` in
 * `src/app/layout.tsx`, which exposes it as `--font-geist`, so production
 * spells the same face with that variable in front of the canvas's own stack —
 * exactly as `SessionWarningDialog.tsx:55` spells `Geist Mono`. Same font,
 * loaded the way this app loads it; the literal is kept behind the variable so
 * the stack still reads as the canvas wrote it.
 *
 * NOT the console's `SITE_FONT` (`SitePreview.tsx:40`), which falls back to the
 * system UI face because the console does not load the webfont at all and says
 * so. The member app does load it.
 */
const SITE_FONT = "var(--font-geist), Geist, sans-serif"

/**
 * One block, dispatched on its type.
 *
 * Every component's props are its own; nothing is spread. The hero is the only
 * one that needs to know anything about its neighbours — `typesAbove`, which
 * is what its `calc(100vh - <chrome>px)` subtracts (canvas:209) — and it takes
 * the types rather than the sections because that is all it reads.
 */
function SiteSection({
  section,
  typesAbove,
  theme,
  identity,
  logoUrl,
  contact,
  socials,
}: {
  section: PublicSiteSection
  typesAbove: ReadonlyArray<SiteSectionType>
  theme: SiteTheme
  identity: SiteSchoolIdentity
  logoUrl: string | null
  contact: PublicSiteContact
  socials: PublicSiteSocials
}): ReactElement | null {
  switch (section.type) {
    case "topbar":
      return <TopBarSection theme={theme} contact={contact} socials={socials} />
    case "header":
      return (
        <HeaderSection
          data={section.data}
          theme={theme}
          identity={identity}
          logoUrl={logoUrl}
        />
      )
    case "hero":
      return (
        <HeroSection
          data={section.data}
          theme={theme}
          typesAbove={typesAbove}
        />
      )
    case "tiles":
      return <TilesSection data={section.data} theme={theme} />
    case "about":
      return <AboutSection data={section.data} theme={theme} />
    case "stats":
      return <StatsSection data={section.data} theme={theme} />
    case "news":
      return <NewsSection data={section.data} theme={theme} />
    case "ann":
      return <AnnouncementsSection data={section.data} theme={theme} />
    case "progs":
      return <ProgrammesSection data={section.data} theme={theme} />
    case "training":
      return <TrainingSection data={section.data} theme={theme} />
    case "voices":
      return <TestimonialsSection data={section.data} theme={theme} />
    case "footer":
      return (
        <FooterSection
          data={section.data}
          theme={theme}
          contact={contact}
          identity={identity}
        />
      )
    default:
      return null
  }
}

/**
 * The whole page.
 *
 * Takes the LIVE shape only. The not-live state is not a variant of this
 * component and never reaches it: the root decides between them, and the
 * canvas's drawn offline card (canvas:24-26) is deliberately withheld — see
 * `drawn.ts`'s `OFFLINE_WITHHELD` and the root page for the argument.
 *
 * A SERVER COMPONENT, with no `"use client"`. Four of the twelve sections
 * declare their own boundary because they carry the canvas's paging arrows;
 * the page around them is static markup and is rendered on the server, which
 * is the whole point on a surface that anonymous traffic lands on cold.
 */
export function PublicSiteView({
  site,
  identity,
}: {
  site: PublicSiteLive
  identity: SiteSchoolIdentity
}) {
  const theme = siteTheme(site.theme)

  return (
    <div
      className={SITE_ROOT_CLASS}
      style={{
        /* canvas:23, in order. */
        fontFamily: SITE_FONT,
        color: INK,
        background: "#fff",
        minHeight: "100vh",
      }}
    >
      {site.sections.map((section, index) => (
        /*
         * canvas:29 — the positioned block every section sits in.
         *
         * `data-sec` IS KEPT and the outline is NOT. The canvas's wrapper also
         * carries `outline:{{ b.ol }}; outline-offset:-3px`, which is the
         * BUILDER'S selection indicator: `ol` is `"3px dashed " + C.accent`
         * only when `draft && S.sel === s.id` and `"none"` otherwise
         * (canvas:205). There is no draft and no selection on a published
         * page, so the value would be the constant `"none"` — an inline
         * outline that defeats the browser's focus ring on everything inside
         * it, which the repo's two focus-ring sweeps hold at zero and the
         * brief forbids outright.
         *
         * KEYED BY INDEX, deliberately: the wire carries no section id (the
         * canvas's `b.id` is the builder's own `uid()`), and a snapshot may
         * legitimately hold two sections of one type. The list is static per
         * render, so the index is the position and nothing reorders under it.
         */
        <div
          key={index}
          data-sec={section.type}
          style={{ position: "relative" }}
        >
          <SiteSection
            section={section}
            typesAbove={site.sections
              .slice(0, index)
              .map((above) => above.type)}
            theme={theme}
            identity={identity}
            logoUrl={site.logoUrl}
            contact={site.contact}
            socials={site.socials}
          />
        </div>
      ))}
    </div>
  )
}
