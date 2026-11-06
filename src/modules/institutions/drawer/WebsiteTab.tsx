"use client"

import Link from "next/link"
import { useQuery } from "@tanstack/react-query"

import { SITE_BLOCK_LABEL } from "@/modules/institutions/wizardAdmin"
import {
  READ_FAILED_BUTTON,
  readState,
} from "@/modules/platform-fee-collection/drawn"
import {
  SiteIdentity,
  siteHeadline,
} from "@/modules/platform-websites/components/SiteIdentity"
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

  // §6a's three states, resolved once rather than at the slot.
  const paneState = readState(site.error, site.isError)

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
          <SiteIdentity site={site.data} headline={siteHeadline(site.data)} />
        ) : (
          /*
           * §6a's THREE READ STATES, and they are Design's now.
           *
           * The two sentences that stood here recorded themselves as "the only
           * copy on this pane Design did not write". B139 §6a draws all three
           * — a loading line, a refusal naming the grant to ask a platform
           * owner for, and a retry for anything else — and names `sites.view`
           * as one of its two grant labels, which is this pane's.
           *
           * `readState` lives in the fee-collection module because that is
           * where §6a wrote it down; it is not fee-collection-specific, and a
           * second copy here would be a second answer to the same question.
           */
          <span style={{ fontSize: 12.5, color: "var(--txt3)" }}>
            {paneState.text}
            {paneState.retry && (
              <button
                type="button"
                onClick={() => void site.refetch()}
                style={{
                  marginLeft: 8,
                  fontSize: 12.5,
                  fontFamily: "inherit",
                  color: "var(--accent)",
                  background: "transparent",
                  border: "none",
                  padding: 0,
                  cursor: "pointer",
                }}
              >
                {READ_FAILED_BUTTON}
              </button>
            )}
          </span>
        )}
      </div>
    </div>
  )
}
