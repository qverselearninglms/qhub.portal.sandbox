import {
  APPLY_NOW,
  APPLY_NOW_HREF,
  copyrightLine,
  FOOTER_CONTACT,
  FOOTER_QUICK_LINKS,
  POWERED_BY,
  STUDENT_LOGIN,
  STUDENT_LOGIN_HREF,
} from "../../drawn"
import type { SiteTheme } from "../../theme"
import type {
  FooterData,
  PublicSiteContact,
  SiteSchoolIdentity,
} from "../../types"

/**
 * `footer` — canvas:158-168.
 *
 * Four columns on the theme's `deep` ground — the school's short name over its
 * about line, CONTACT, QUICK LINKS, and the two platform links — over a ruled
 * bar carrying the copyright and "Powered by Qverse".
 *
 * ===================================================================
 * A SERVER COMPONENT, AND THE ONLY ONE OF THESE SIX THAT IS
 * ===================================================================
 * Nothing in the footer has state: no arrows, no tabs, nothing paged. So it
 * carries no `"use client"` and ships no JavaScript at all — which matters
 * more here than anywhere else on the page, because `SitePage::ALWAYS_ON`
 * guarantees this section on every school's site and the two links inside it
 * are the platform's only guaranteed way in. They work with scripting off.
 *
 * ===================================================================
 * IT TAKES TWO PROPS BEYOND ITS OWN `data`, AND NEITHER IS OPTIONAL
 * ===================================================================
 * `contact` is TOP-LEVEL payload and not section data (canvas:162 reads
 * `b.phone` / `b.email` / `b.address`, which canvas:201 fills from
 * `D.contact`), so it is passed in rather than read from `data`.
 *
 * `identity` is the harder one: `GET /api/v1/site` DOES NOT CARRY THE
 * SCHOOL'S NAME. canvas:161 draws `b.short` and canvas:166 draws `b.school`,
 * and canvas:201 takes both from `st.school` / `st.short` — the design
 * prototype's own local store, which has no counterpart in the published
 * snapshot. `types/index.ts`'s `SiteSchoolIdentity` records the finding and
 * names the second read that answers it (`GET /tenant/public`, already cached
 * per host by `lib/tenant/branding.server.ts`). Both are required props here
 * so that composing the two reads is the caller's visible job and cannot be
 * forgotten into a blank footer heading.
 *
 * ===================================================================
 * THE TWO PLATFORM LINKS ARE REAL LINKS; THE QUICK LINKS MAY NOT BE
 * ===================================================================
 * *Apply now* → `/register` and *Student login* → `/learn`, both from
 * `drawn.ts`, which records where the ruling came from and why the canvas's
 * `target="_top"` is not ported. They are plain `<a href>` and not
 * `next/link`: the canvas draws anchors, these two cross out of the public
 * page into other route groups, and a prefetch of `/learn` from an
 * unauthenticated page would fetch a shell the visitor cannot see.
 *
 * A QUICK LINK is the footer's own counterpart of the header's nav: canvas:163
 * draws each `<a href="#">` and `website.js:27`'s `links` list declares one
 * field, `l` (a label). So a link with an `href` is drawn as an anchor and one
 * without is drawn as the label alone, which is the standing ruling on this
 * canvas's `href="#"` placeholders.
 */
export function FooterSection({
  data,
  theme,
  contact,
  identity,
}: {
  data: FooterData
  theme: SiteTheme
  /** Top-level `contact`, not section data. */
  contact: PublicSiteContact
  /** From `GET /tenant/public`; this payload has no school name. */
  identity: SiteSchoolIdentity
}) {
  const links = data.links ?? []

  const headingStyle = {
    fontSize: 12,
    fontWeight: 700,
    letterSpacing: ".08em",
    color: theme.accent,
  } as const

  return (
    <div style={{ background: theme.deep, color: "#fff" }}>
      <div
        style={{ maxWidth: 1200, margin: "0 auto", padding: "56px 24px 22px" }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
            gap: 36,
          }}
        >
          <div>
            <div style={{ fontSize: 24, fontWeight: 800 }}>
              {identity.short}
            </div>
            {data.about ? (
              <div
                style={{
                  fontSize: 13.5,
                  lineHeight: 1.7,
                  color: "rgba(255,255,255,.72)",
                  marginTop: 10,
                }}
              >
                {data.about}
              </div>
            ) : null}
          </div>

          <div>
            <div style={headingStyle}>{FOOTER_CONTACT}</div>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 8,
                marginTop: 12,
                fontSize: 13.5,
                color: "rgba(255,255,255,.85)",
              }}
            >
              {/*
               * Each gated on its own value. `address` has no publish blocker
               * at all (`PublicSiteContact` says so), so an unset one is a
               * real case and an ungated `<span>` would draw an 8px gap for a
               * line that says nothing.
               */}
              {contact.phone ? <span>{contact.phone}</span> : null}
              {contact.email ? <span>{contact.email}</span> : null}
              {contact.address ? <span>{contact.address}</span> : null}
            </div>
          </div>

          <div>
            <div style={headingStyle}>{FOOTER_QUICK_LINKS}</div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 8,
                marginTop: 12,
                fontSize: 13.5,
              }}
            >
              {links.map((link, index) =>
                link.l ? (
                  link.href ? (
                    <a
                      key={index}
                      href={link.href}
                      style={{ color: "rgba(255,255,255,.85)" }}
                    >
                      {link.l}
                    </a>
                  ) : (
                    <span
                      key={index}
                      style={{ color: "rgba(255,255,255,.85)" }}
                    >
                      {link.l}
                    </span>
                  )
                ) : null
              )}
            </div>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 10,
              alignItems: "flex-start",
            }}
          >
            <a
              href={APPLY_NOW_HREF}
              style={{
                fontSize: 13.5,
                fontWeight: 600,
                color: "#fff",
                background: theme.accent,
                padding: "11px 18px",
                borderRadius: 6,
              }}
            >
              {APPLY_NOW}
            </a>
            <a
              href={STUDENT_LOGIN_HREF}
              style={{
                fontSize: 13.5,
                fontWeight: 600,
                color: "#fff",
                border: "1.5px solid rgba(255,255,255,.6)",
                padding: "10px 17px",
                borderRadius: 6,
              }}
            >
              {STUDENT_LOGIN}
            </a>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            gap: 12,
            flexWrap: "wrap",
            marginTop: 40,
            paddingTop: 18,
            borderTop: "1px solid rgba(255,255,255,.14)",
            fontSize: 12.5,
            color: "rgba(255,255,255,.6)",
          }}
        >
          <span>{copyrightLine(identity.school)}</span>
          <span style={{ marginLeft: "auto" }}>{POWERED_BY}</span>
        </div>
      </div>
    </div>
  )
}
