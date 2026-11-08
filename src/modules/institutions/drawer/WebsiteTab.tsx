"use client"

import { SITE_BLOCK_LABEL } from "@/modules/institutions/wizardAdmin"
import { DrawerPaneHeader } from "@/modules/institutions/drawer/DrawerPaneHeader"
import { EmbeddedScreen } from "@/modules/institutions/drawer/EmbeddedScreen"
import { WebsiteBuilder } from "@/modules/platform-websites/components/WebsiteBuilder"
import {
  websitesRouteFor,
  WEBSITE_PANE_OPEN_FULL_SCREEN,
  WEBSITE_PANE_PURPOSE,
} from "@/modules/platform-websites/signpost"

/**
 * THE DRAWER'S WEBSITE PANE — B132 §3, in full.
 *
 * ===================================================================
 * §3's PATTERN IS FOUR THINGS AND THIS PANE SHIPPED THREE
 * ===================================================================
 * "Pattern: both now follow the Settlements / Academic calendar signpost:
 * title, one-line purpose, 'Open full screen ↗', THEN THE EMBEDDED SCREEN."
 * The screen was missing. §3 says so twice over — its closing note explains
 * that the canvas blocks "read as empty" precisely because "the 322/323
 * characters were only the iframe, and the wrapper with heading and purpose
 * line was missing". §3 added the wrapper AROUND the screen; it did not
 * replace it.
 *
 * What stood here instead was a status card, and the docblock it carried
 * argued the embed away on two grounds. Both are answered:
 *
 *   - "The builder is a console ROUTE, not a drawer pane … it is an editor
 *     with a live preview beside it." The canvas disagrees: `MI:3429` draws
 *     this tab as `<iframe src="{{ dSiteSrc }}" style="width:100%;
 *     height:calc(100vh - 230px)">`, which is the whole builder, and it draws
 *     Programmes, Academic calendar, Settlements, Fees & contract and the
 *     registration form in exactly the same shape. `EmbeddedScreen` is that
 *     box, natively.
 *   - "Mounting it in both places would be two surfaces holding one draft,
 *     where a save in either silently stales the other." They are ONE
 *     surface: both read `websiteKeys.site(tenantId)`, so there is a single
 *     cache entry and a publish in either replaces it. The retired pane said
 *     as much itself — "the same query key the builder reads, so opening the
 *     full-screen view after this pane does not re-fetch what is already in
 *     hand". They are also never mounted together: the drawer and the route
 *     are different pages.
 *
 * ===================================================================
 * THE STATUS CARD IS RETIRED, NOT MOVED
 * ===================================================================
 * It drew `SiteIdentity` with the composed "Campus · {Theme} theme" headline
 * (B167 §1). The builder draws `SiteIdentity` too, with the school's name,
 * and keeping both would put two status pills one above the other — which is
 * the exact thing `WebsiteBuilder`'s own comment forbids: "two copies of a
 * status pill is two answers to 'is this school's site live' and the one an
 * operator glances at would be the one to go stale."
 *
 * B167 §1 ruled which headline the SIGNPOST shows while the signpost was the
 * entire pane. With the screen embedded the pane has the builder's own header,
 * and `siteHeadline()` keeps its other caller. Nothing about the full-screen
 * route changes.
 *
 * ===================================================================
 * THE LINK STAYS
 * ===================================================================
 * Embedding does not retire "Open full screen ↗" — B94 §12 puts it on drawer
 * tabs and nowhere else, and the drawer is 95vw with a 236px menu taken out of
 * it, so an operator doing real work on a site still wants the whole width.
 * It carries the school, so they are not asked to find it in a typeahead.
 */
export function WebsiteTab({ tenantId }: { tenantId: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <DrawerPaneHeader
        title={SITE_BLOCK_LABEL}
        purpose={WEBSITE_PANE_PURPOSE}
        href={websitesRouteFor(tenantId)}
        openLabel={WEBSITE_PANE_OPEN_FULL_SCREEN}
      />

      <EmbeddedScreen label="Website">
        {/*
          `embedded` is the canvas's `embed` flag (`Website Builder.dc.html:157`)
          and it governs the preview frame's height: 720 here, and
          `window.innerHeight - 200` on the full-screen route. The drawer's own
          box is `calc(100vh - 230px)`, so the route's figure would size the
          frame to a viewport this pane does not have.
        */}
        <WebsiteBuilder tenantId={tenantId} embedded />
      </EmbeddedScreen>
    </div>
  )
}
