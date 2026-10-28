import { SOCIAL_BADGES } from "../../drawn"
import type { PublicSiteContact, PublicSiteSocials } from "../../types"
import type { SiteTheme } from "../../theme"
import { SiteIcon } from "../SiteIcon"

/**
 * THE TOP BAR — `University Site.dc.html:32-36`, model at canvas:207.
 *
 * ===================================================================
 * THE ONLY SECTION WHOSE CONTENT IS NOT ITS OWN `data`
 * ===================================================================
 * `TopBarData` is `Record<string, never>`: `website.js:16` declares
 * `fields: []` and no list, so the section carries nothing. Everything it
 * draws — the phone, the email, the four social links — is TOP-LEVEL
 * payload (`contact`, `socials` on `GET /site`), which is why this component
 * takes those two and no `data` prop at all. A `data` parameter here would be
 * a parameter that can only ever be `{}`.
 *
 * ===================================================================
 * THE BADGE ORDER IS THE CANVAS'S, NOT THE PAYLOAD'S
 * ===================================================================
 * canvas:207 builds the badges from a fixed four-entry array and FILTERS it
 * by which keys the school set:
 *
 *     [["facebook","f","Facebook"], ["instagram","ig","Instagram"],
 *      ["linkedin","in","LinkedIn"], ["x","x","X"]]
 *       .filter(x => D.socials[x[0]])
 *
 * So the sequence is Facebook, Instagram, LinkedIn, X regardless of the order
 * the `socials` object arrives in, and a network the school has not set draws
 * no badge. Iterating `Object.entries(socials)` instead would order the
 * badges by whatever the operator happened to fill in first and would draw a
 * badge for an unknown network with no mark to put in it. `drawn.ts`'s
 * `SOCIAL_BADGES` holds the array; the filter is below.
 *
 * The marks are LITERALS and not derived: `in` for LinkedIn and `ig` for
 * Instagram are two characters that no rule produces from the network name.
 */
export function TopBarSection({
  theme,
  contact,
  socials,
}: {
  theme: SiteTheme
  contact: PublicSiteContact
  socials: PublicSiteSocials
}) {
  return (
    <div style={{ background: theme.deep, color: "#fff" }}>
      <div
        style={{
          maxWidth: 1200,
          margin: "0 auto",
          padding: "9px 24px",
          display: "flex",
          alignItems: "center",
          gap: 22,
          flexWrap: "wrap",
          fontSize: 12.5,
        }}
      >
        <span style={{ display: "flex", alignItems: "center", gap: 7 }}>
          <SiteIcon name="phone" color={theme.accent} size={15} />
          {contact.phone}
        </span>
        <span style={{ display: "flex", alignItems: "center", gap: 7 }}>
          <SiteIcon name="letter" color={theme.accent} size={15} />
          {contact.email}
        </span>
        <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          {SOCIAL_BADGES.filter((badge) => socials[badge.key]).map((badge) => (
            <a
              key={badge.key}
              href={socials[badge.key]}
              aria-label={badge.name}
              style={{
                width: 24,
                height: 24,
                borderRadius: 99,
                border: "1px solid rgba(255,255,255,.55)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 10,
                fontWeight: 700,
                /*
                 * The canvas's helmet sheet resets every anchor —
                 * `a { color:inherit; text-decoration:none }` (canvas:18) —
                 * and a badge relies on it for its white glyph. That sheet is
                 * the page shell's to port; carrying the two declarations
                 * inline here means the badge is right whether or not the
                 * shell has them, and they are the canvas's own values.
                 */
                color: "inherit",
                textDecoration: "none",
              }}
            >
              {badge.mark}
            </a>
          ))}
        </div>
      </div>
    </div>
  )
}
