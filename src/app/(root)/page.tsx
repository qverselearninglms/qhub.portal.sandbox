import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { getTenantBranding } from "@/lib/tenant/branding.server"
import { PublicSiteView } from "@/modules/public-site/components/PublicSiteView"
import { siteSchoolIdentity } from "@/modules/public-site/identity"
import { getPublicSite } from "@/modules/public-site/services/public-site.server"
import { isPublicSiteLive } from "@/modules/public-site/types"

/**
 * AN INSTITUTION'S OWN ADDRESS — its published website, or its students'
 * sign-in.
 *
 * Only tenant hosts get here — the proxy sends every path on the platform host
 * to /platform before any page renders.
 *
 * ===================================================================
 * WHAT CHANGED, AND WHAT THE OLD DOCBLOCK SAID
 * ===================================================================
 * This page used to say "An institution's own address has no homepage: none
 * has been designed". That was true of the template site that stood here,
 * which stated rankings and testimonials no institution on the platform ever
 * made, and it is no longer true of anything: B114/b137 designed a school's
 * public website (`University Site.dc.html`), an operator can build and
 * publish one from the console, and `GET /api/v1/site` serves the frozen
 * snapshot. Until this page read it, publishing turned two go-live checklist
 * rows green and produced a page no visitor could reach.
 *
 * ===================================================================
 * NOT LIVE STILL REDIRECTS, AND THAT IS A RULING
 * ===================================================================
 * The canvas draws an offline card for this case (canvas:24-26: the school's
 * name over "This website isn't live yet. Check back soon.") and it is
 * DELIBERATELY NOT RENDERED.
 *
 * It carries no links at all. Every school on the platform is unpublished
 * today, and this root is how their students reach sign-in — so drawing that
 * card would replace every existing school's entry point with a dead end that
 * cannot be navigated away from. The redirect stays until a published site
 * takes its place, school by school. `drawn.ts`'s `OFFLINE_WITHHELD` holds the
 * string, exported for one purpose: a test asserts it is never rendered.
 *
 * A FAILED READ TAKES THE SAME BRANCH, for a different reason.
 * `getPublicSite()` answers null for an unrecognised host, an unreachable API
 * or a body this build cannot parse. None of those is a statement about the
 * school, and none of them has a drawing — so the page falls back to the
 * behaviour it had before it could read a site at all, which is a working door
 * rather than an error page on a school's front step.
 *
 * ===================================================================
 * TWO READS, AND WHY
 * ===================================================================
 * `GET /site` carries no school name (`SiteSchoolIdentity` in the module's
 * types says where the canvas gets one and why this payload cannot).
 * `getTenantBranding()` serves it, is host-resolved the same way and is cached
 * at the same 60 seconds, so composing the two costs nothing per visitor and
 * cannot show one school's name over another's page.
 */

/**
 * THE SCHOOL'S OWN NAME, AND NOTHING ELSE.
 *
 * No description, no OG block, no tagline. The canvas carries no metadata of
 * any kind — no title, no social card, no share image — so every one of those
 * would be copy authored here for a page whose copy is a school's own.
 * `TenantBranding` does carry a `tagline`, which is tempting and is not taken:
 * nothing in the bundle says the tagline is this page's description, and a
 * school's tagline written into its `<meta name="description">` is an
 * editorial decision about what the school says to a search engine. Reported
 * as a design gap.
 *
 * AN EMPTY ANSWER INHERITS THE ROOT LAYOUT'S TITLE rather than inventing one.
 * When the branding read fails there is no name to put here, and
 * `src/app/layout.tsx`'s own metadata stands.
 */
export async function generateMetadata(): Promise<Metadata> {
  const branding = await getTenantBranding()

  return branding?.name ? { title: branding.name } : {}
}

export default async function TenantRootPage() {
  const site = await getPublicSite()

  if (site === null || !isPublicSiteLive(site)) {
    redirect("/learn")
  }

  /*
   * READ AFTER the site, not beside it: a school with nothing published never
   * needs its name, and the redirect above is the common case today. Both
   * reads are cached per host, so the ordering costs a request neither way.
   */
  const branding = await getTenantBranding()

  return <PublicSiteView site={site} identity={siteSchoolIdentity(branding)} />
}
