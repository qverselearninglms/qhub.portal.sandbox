"use client"

import Link from "next/link"
import { useQuery } from "@tanstack/react-query"

import { envelopeMessage } from "@/lib/api-error"
import { SITE_BLOCK_LABEL } from "@/modules/institutions/wizardAdmin"
import { SiteIdentity } from "@/modules/platform-websites/components/SiteIdentity"
import { websiteKeys } from "@/modules/platform-websites/hooks/query-keys"
import { platformWebsitesService } from "@/modules/platform-websites/services/platform-websites.service"
import {
  websitesRouteFor,
  WEBSITE_PANE_OPEN_FULL_SCREEN,
  WEBSITE_PANE_PURPOSE,
} from "@/modules/platform-websites/signpost"

/**
 * THE DRAWER'S WEBSITE PANE — B132 §3, which rules it a SIGNPOST.
 *
 * ===================================================================
 * WHERE THE CANVAS'S IFRAME GOES, AND WHY THAT IS NOT A GAP
 * ===================================================================
 * §3's fourth element is an `<iframe src="{{ dSiteSrc }}">`, because on a
 * canvas the only way to show another drawn screen is to frame its file.
 * Production has translated that element on every signposted tab before this
 * one: Settlements and Academic calendar are NATIVE panes built against the
 * API, and neither ships an iframe.
 *
 * This tab does not follow them, and the difference is B137 §3:64 — "Website
 * builder | Console: Qverse sets it up at onboarding and edits it after". The
 * builder is a console ROUTE, not a drawer pane: it is an editor with a live
 * preview beside it, and the drawer is 95vw with a 236px menu already taken
 * out of that. Mounting it in both places would be two surfaces holding one
 * draft, where a save in either silently stales the other.
 *
 * So the embed becomes the link, which is what "Open full screen ↗" was for —
 * and B94 §12 puts that link on drawer tabs and nowhere else, which is exactly
 * here. It carries the school, so an operator who arrived by opening one
 * institution is not then asked to find it in a typeahead.
 *
 * ===================================================================
 * AND THE PANE IS NOT DRAWN EMPTY, WHICH §3 ALSO FORBIDS
 * ===================================================================
 * It draws the three facts its own purpose line promises — what the site is,
 * its address, and whether it is live — through `SiteIdentity`, which is the
 * left of B114's own header card and is shared with the builder rather than
 * restated. Nothing here is new copy: a signpost that invented a sentence
 * would be a sentence nobody drew, on a surface whose whole job is to point at
 * one that was.
 */
export function WebsiteTab({ tenantId }: { tenantId: number }) {
  /*
   * The same query key the builder reads, so opening the full-screen view
   * after this pane does not re-fetch what is already in hand — and a publish
   * there invalidates this.
   */
  const site = useQuery({
    queryKey: websiteKeys.site(tenantId),
    queryFn: () => platformWebsitesService.show(tenantId),
    enabled: Number.isFinite(tenantId) && tenantId > 0,
  })

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          gap: 10,
          flexWrap: "wrap",
        }}
      >
        <div style={{ fontSize: 15, fontWeight: 600 }}>{SITE_BLOCK_LABEL}</div>

        <div style={{ fontSize: 12, color: "var(--txt3)" }}>
          {WEBSITE_PANE_PURPOSE}
        </div>

        <Link
          href={websitesRouteFor(tenantId)}
          style={{
            marginLeft: "auto",
            fontSize: 12,
            whiteSpace: "nowrap",
            color: "var(--accent)",
          }}
        >
          {WEBSITE_PANE_OPEN_FULL_SCREEN}
        </Link>
      </div>

      <div
        style={{
          background: "var(--card)",
          border: "1px solid var(--line)",
          borderRadius: 10,
          boxShadow: "var(--shadow-card)",
          padding: "12px 14px",
          display: "flex",
          alignItems: "center",
          gap: 12,
          flexWrap: "wrap",
          minHeight: 58,
        }}
      >
        {site.data ? (
          <SiteIdentity site={site.data} />
        ) : (
          /*
           * A refusal is said in the SERVER's words, the way every other tab
           * in this drawer says one: `sites.view` is a grant an operator may
           * not hold, and "could not load" would send them looking for a
           * broken page instead of for a permission.
           *
           * AND NEITHER SENTENCE IS DESIGN'S — noted late, on the day the fee
           * collection pane copied this slot. `Website Builder.dc.html` stores
           * in `localStorage` and draws no loading or refused state, so there
           * was nothing to lift; both are authored here and are the only copy
           * on this pane Design did not write.
           */
          <span style={{ fontSize: 12.5, color: "var(--txt3)" }}>
            {site.isError
              ? envelopeMessage(site.error, "This school's site is unreadable.")
              : "Reading this school's site…"}
          </span>
        )}
      </div>
    </div>
  )
}
