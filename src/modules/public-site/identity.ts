import type { TenantBranding } from "@/lib/tenant/types"

import type { SiteSchoolIdentity } from "./types"

/**
 * THE SCHOOL'S NAME, WHICH `GET /api/v1/site` DOES NOT CARRY.
 *
 * ===================================================================
 * THE GAP THIS CLOSES
 * ===================================================================
 * The canvas draws the school's full name and its short name in four places —
 * the lettermark when there is no logo (canvas:42), the small uppercase line
 * beside it (canvas:42), the footer's heading (canvas:161) and the footer's
 * copyright (canvas:166) — plus the logo's `aria-label` (canvas:41). It reads
 * all five from `st.school` / `st.short`, which is the BUILDER'S own
 * localStorage (`website.js:78`, defaulting to "Kaduna State University" /
 * "KASU"), not the published snapshot.
 *
 * `PublicSiteController::show()` has no field for either, and the snapshot it
 * freezes has none. `GET /tenant/public` does — `TenantBranding.name` and
 * `TenantBranding.shortName` — and `getTenantBranding()` already reads it,
 * host-resolved and cached per host at the same 60 seconds. So the renderer
 * composes two reads, and this is the one-way mapping between them.
 *
 * ===================================================================
 * WHY THE FALLBACK IS THE EMPTY STRING AND NOT A WORD
 * ===================================================================
 * Three things can be missing, and all three are real:
 *
 *   THE WHOLE READ — `getTenantBranding()` answers null for an unreachable
 *   API. The site itself was read successfully, so the page is drawn; the two
 *   names are absent for one render and come back on the next.
 *
 *   `shortName` — optional on `TenantBranding` and nullable on the server. A
 *   school that has never set one has no short name to draw.
 *
 *   `name` — always served in practice, mapped the same way for symmetry.
 *
 * An absent name draws nothing, because every alternative is authored copy:
 *
 *   NOT `lettermark`, which `TenantBranding` also carries. It is initials
 *   computed by the API, and the canvas's `short` is the operator's own typed
 *   short name ("KASU") — the thing `website.js:91`'s checklist warns is
 *   "shown in its place" of a logo. Substituting one for the other is a data
 *   decision nobody made.
 *
 *   NOT the console's "LOGO" placeholder (`SitePreview.tsx:280`). That string
 *   is authored for an OPERATOR looking at a preview of their own draft, where
 *   a hole would read as a bug; on a school's public page it would be the
 *   school's identity replaced by the word LOGO.
 *
 * The elements that draw these values collapse when they are empty — the
 * footer heading and the lettermark render nothing, and the copyright reads
 * "© 2026" — which is the same thing the canvas's own no-store fallback does
 * (`canvas:192` returns `school: ""`). Reported as a design gap rather than
 * filled in.
 */
export function siteSchoolIdentity(
  branding: TenantBranding | null
): SiteSchoolIdentity {
  return {
    school: branding?.name ?? "",
    short: branding?.shortName ?? "",
  }
}
