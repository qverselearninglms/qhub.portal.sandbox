import { headers } from "next/headers"

import { resolveApiBaseUrl } from "@/lib/tenant/api-origin"

import { parsePublicSiteResponse } from "../schemas"
import type { PublicSite } from "../types"

/**
 * READING A SCHOOL'S PUBLISHED WEBSITE ON THE SERVER — `GET /api/v1/site`.
 *
 * ===================================================================
 * THE SAME SHAPE OF PROBLEM AS `branding.server.ts`, AND THE SAME ANSWER
 * ===================================================================
 * Unauthenticated, host-resolved, server-rendered. This mirrors
 * `src/lib/tenant/branding.server.ts` deliberately rather than inventing a
 * second way to ask the same question:
 *
 *   - the host comes from `x-forwarded-host`, then `host`, and is reduced the
 *     same way — first value of a comma list, trimmed, port stripped,
 *     lower-cased. Behind a proxy `host` is the proxy's, so taking it first
 *     would read one school's site onto another's address;
 *   - an empty host returns null before any fetch, because
 *     `resolveApiBaseUrl()` with no host answers a RELATIVE path, which on the
 *     server is unresolvable — "an unresolvable request beats a wrong-tenant
 *     one" is that module's reasoning and it holds here;
 *   - plain `fetch`, NOT `apiClient`: that client is built around browser
 *     token state and interceptors, and this address takes no token at all;
 *   - null on any failure, so a page falls back rather than failing.
 *
 * `ResolveTenant` runs at the FRONT of the API's `api` group, ahead of
 * `auth:api`, which is what makes a tokenless host-resolved read possible —
 * and what makes an unrecognised host a 404 with no fallback rather than a
 * default that would serve one institution's page under another's name.
 *
 * ===================================================================
 * `live: false` IS A SUCCESSFUL READ
 * ===================================================================
 * This returns the site in EITHER state and reserves null for "could not
 * read". The distinction is the whole value of the return type: a school that
 * has not published and an API that timed out need different handling, and
 * collapsing them would let a dropped request look like an editorial decision.
 */

/**
 * The fetch this read needs, narrowed to what it uses.
 *
 * TAKEN AS A PARAMETER so both outcomes can be proved without a network or a
 * request context, which is what `public-form.server.ts` does for the same
 * reason. The default is the platform's own.
 */
type Fetcher = (
  input: string,
  init?: { headers?: Record<string, string>; next?: { revalidate: number } }
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>

/**
 * HOW LONG A PUBLISHED PAGE MAY BE STALE: 60 seconds.
 *
 * WHY CACHE AT ALL. This is the one page on the platform that anonymous
 * traffic lands on, and it is rendered per request. A school's published
 * version is FROZEN — `publish()` writes the whole page into
 * `tenant_site_versions.snapshot` and nothing can change what it holds — so
 * between two publishes every read of it returns a byte-identical body. An
 * uncached read would put one Laravel round trip in front of every visitor to
 * fetch a value that cannot have moved.
 *
 * WHY NOT LONGER. 60 seconds bounds how long an operator who has just pressed
 * Publish sees the old page while checking their own site, which is the moment
 * the staleness is actually noticed. An hour would be cheaper and would make
 * publishing feel broken.
 *
 * WHY THIS IS SAFE ACROSS SCHOOLS — the question a shared cache has to answer.
 * Next keys its fetch cache by URL, and `resolveApiBaseUrl(host)` puts the
 * HOST IN THE URL, so `https://kasu.example/api/v1/site` and
 * `https://unilag.example/api/v1/site` are separate entries. Nothing is keyed
 * on the request's headers, which is precisely why the host must travel in the
 * URL rather than as a header on a fixed origin.
 *
 * AND WHY THE SIBLING READ'S WINDOW IS COPIED. `branding.server.ts` revalidates
 * at 60 for the same payload class — public, per-institution, rarely changed.
 * A renderer composes both reads on one page, so a different window on each
 * would show a school's new name beside its old site, or the reverse, for up to
 * the difference between them.
 */
const REVALIDATE_SECONDS = 60

/**
 * The published site at one API origin.
 *
 * A 404 IS NULL AND NOT A STATE. `ResolveTenant` answers 404 for a host with
 * no institution behind it, and that is the absence of a school rather than a
 * fact about one — there is no page to draw and no notice to draw either,
 * because the canvas draws none for it.
 */
export async function fetchPublicSite(
  baseUrl: string,
  fetcher: Fetcher = fetch
): Promise<PublicSite | null> {
  try {
    const response = await fetcher(`${baseUrl}/site`, {
      headers: { Accept: "application/json" },
      next: { revalidate: REVALIDATE_SECONDS },
    })

    if (!response.ok) return null

    /*
     * PARSED AND NOT CAST. The body is an unauthenticated response rendered
     * straight into a public page, and the parse is what drops a section type
     * this build cannot draw instead of throwing inside a server component —
     * see `schemas/index.ts` for why that distinction decides whether a
     * school keeps its page.
     */
    return parsePublicSiteResponse(await response.json())
  } catch {
    /*
     * An unreachable API, a non-JSON body, or a shape this module does not
     * type. Null rather than a throw: the caller's fallback is a redirect to
     * sign-in, and a 500 on a school's front door is strictly worse than
     * that.
     */
    return null
  }
}

/**
 * The published site for the school this request's host belongs to.
 *
 * Null for an unrecognised host, an unreachable API or an unparseable body;
 * the site itself — live or not — otherwise.
 */
export async function getPublicSite(): Promise<PublicSite | null> {
  const headerList = await headers()
  const raw = headerList.get("x-forwarded-host") ?? headerList.get("host") ?? ""
  const host = raw.split(",")[0].trim().split(":")[0].toLowerCase()

  if (!host) return null

  return fetchPublicSite(resolveApiBaseUrl(host))
}
