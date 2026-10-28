import type { CSSProperties } from "react"

import {
  APPLY_NOW,
  APPLY_NOW_HREF,
  MENU_LABEL,
  SEARCH_LABEL,
  STUDENT_LOGIN,
  STUDENT_LOGIN_HREF,
} from "../../drawn"
import { INK, INK_MUTED, RULE_HEADER } from "../../ink"
import { siteCssUrl } from "../../photo"
import type { SiteTheme } from "../../theme"
import type { HeaderData, SiteSchoolIdentity } from "../../types"
import { SiteIcon } from "../SiteIcon"

/**
 * THE HEADER — `University Site.dc.html:40-50`, model at canvas:208.
 *
 * ===================================================================
 * THE SECTION `SitePage::ALWAYS_ON` EXISTS FOR
 * ===================================================================
 * This is one of the two sections an operator cannot hide, and the reason is
 * in this file: *Apply now* and *Student login* are drawn here, and a school
 * that could hide them "could publish a site with no way to register".
 *
 * BOTH HREFS ARE RULINGS, NOT CHOICES. The canvas points them at its own
 * sibling prototypes (`"Registration Form.dc.html" + regQ`,
 * `"Student App.dc.html"`, canvas:201), which mean nothing in this app. The
 * production destinations — `/register` and `/learn` — are fixed in
 * `drawn.ts` with the argument for each, and imported rather than written
 * here so the header and the footer cannot drift apart on them.
 *
 * `target="_top"` is not ported; `drawn.ts` says why.
 *
 * ===================================================================
 * THE SCHOOL'S NAME IS NOT ON THIS PAYLOAD
 * ===================================================================
 * The lettermark and the small uppercase line beside it are the short name
 * and the full name, and `GET /site` carries NEITHER — the canvas reads them
 * from the builder's own local store (`st.school`, `st.short`,
 * website.js:78). They arrive here as `identity`, which the page composes
 * from the second read `types/index.ts` records (`GET /tenant/public`'s
 * `name` and `shortName`). Taking them as a prop rather than reaching for a
 * fetch keeps this a drawing.
 *
 * ===================================================================
 * THE NAV HAS LABELS AND NO DESTINATIONS
 * ===================================================================
 * `website.js:17` gives a menu item exactly one field, `["l", "Label"]`, and
 * canvas:43 draws every one as `<a href="#">`. So a configured nav item has
 * nothing to point at, and this renders the label as a `<span>` rather than
 * as a link to the top of the page. `SiteNavItem.href` is read if a later
 * builder ever sends one — that is the ruling carried into this work: render
 * what the data gives, and never invent a destination.
 *
 * ===================================================================
 * THE SEARCH AND MENU GLYPHS ARE DRAWN AS DRAWN — INERT
 * ===================================================================
 * canvas:45 and :48 are labelled `<span>`s with no `href` and no handler.
 * There is no search page in the bundle and no drawn mobile menu for the
 * hamburger to open, so they are reproduced as the inert labelled glyphs they
 * are. Promoting either to a `<button>` would be shipping a control with
 * nothing behind it; hiding them would be deleting drawn content. Reported as
 * a design gap instead.
 */

/**
 * canvas:43 — a nav item's type, identical whether or not it is a link.
 *
 * One object for both branches so the `<a>` and the `<span>` cannot drift:
 * the only difference between them is that one is clickable.
 */
const NAV_ITEM: CSSProperties = {
  fontSize: 14,
  fontWeight: 600,
  color: INK,
  textDecoration: "none",
}

export function HeaderSection({
  data,
  theme,
  identity,
  logoUrl,
}: {
  data: HeaderData
  theme: SiteTheme
  identity: SiteSchoolIdentity
  logoUrl: string | null
}) {
  const nav = data.nav ?? []

  return (
    <div
      style={{ background: "#fff", borderBottom: `1px solid ${RULE_HEADER}` }}
    >
      <div
        style={{
          maxWidth: 1200,
          margin: "0 auto",
          padding: "14px 24px",
          display: "flex",
          alignItems: "center",
          gap: 24,
          flexWrap: "wrap",
        }}
      >
        {logoUrl ? (
          /*
           * canvas:41. The logo is a background image on a sized box, with
           * the school's name as its `aria-label`.
           *
           * `role="img"` IS ADDED, and it is the one semantic the canvas does
           * not write. `aria-label` on a bare `<div>` is dropped by assistive
           * technology, so without a role the label the canvas authored
           * reaches nobody and the school's own name is missing from the top
           * of its page. The role makes the drawn label work; it changes
           * nothing visual. Whether this should be an `<img>` with alt text
           * instead is a question for Claude Design, and is reported.
           */
          <div
            role="img"
            aria-label={identity.school}
            style={{
              width: 160,
              height: 46,
              background: `url("${siteCssUrl(logoUrl)}") left center / contain no-repeat`,
            }}
          />
        ) : (
          /* canvas:42 — the lettermark, when the school has uploaded no logo. */
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                position: "relative",
                fontSize: 28,
                fontWeight: 800,
                letterSpacing: "-0.02em",
                color: theme.dark,
                lineHeight: 1,
              }}
            >
              {identity.short}
              {/* The accent rule under the short name. */}
              <span
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  bottom: -5,
                  height: 3,
                  background: theme.accent,
                  borderRadius: 2,
                }}
              />
            </div>
            <div
              style={{
                fontSize: 9.5,
                fontWeight: 600,
                letterSpacing: ".06em",
                color: INK_MUTED,
                lineHeight: 1.3,
                maxWidth: 120,
                textTransform: "uppercase",
              }}
            >
              {identity.school}
            </div>
          </div>
        )}

        <nav
          style={{
            flex: "1 1 auto",
            display: "flex",
            justifyContent: "center",
            gap: 26,
            flexWrap: "wrap",
          }}
        >
          {nav.map((item, i) =>
            item.href ? (
              <a key={i} href={item.href} style={NAV_ITEM}>
                {item.l}
              </a>
            ) : (
              <span key={i} style={NAV_ITEM}>
                {item.l}
              </span>
            )
          )}
        </nav>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <SiteIcon
            name="magnifer"
            color={INK}
            size={20}
            label={SEARCH_LABEL}
          />
          <a
            href={STUDENT_LOGIN_HREF}
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: theme.dark,
              border: `1.5px solid ${theme.dark}`,
              padding: "8px 14px",
              borderRadius: 6,
              whiteSpace: "nowrap",
              textDecoration: "none",
            }}
          >
            {STUDENT_LOGIN}
          </a>
          <a
            href={APPLY_NOW_HREF}
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: "#fff",
              background: theme.accent,
              padding: "9.5px 15px",
              borderRadius: 6,
              whiteSpace: "nowrap",
              textDecoration: "none",
            }}
          >
            {APPLY_NOW}
          </a>
          <SiteIcon
            name="hamburger-menu"
            color={INK}
            size={26}
            label={MENU_LABEL}
          />
        </div>
      </div>
    </div>
  )
}
