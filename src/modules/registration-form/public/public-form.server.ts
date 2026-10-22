import { headers } from "next/headers"

import { resolveApiBaseUrl } from "@/lib/tenant/api-origin"
import { getTenantBranding } from "@/lib/tenant/branding.server"

import type { PublicForm } from "./types"

/**
 * READING THE STUDENT'S FORM — S9B.2.
 *
 * ===================================================================
 * SERVER-SIDE, FOR THE REASON THE BRANDING READ IS
 * ===================================================================
 * `branding.server.ts` says it: fetching in the browser "would flash the
 * wrong (or no) identity first". The same applies harder here — the four
 * states this read answers are a form and three notices, and a student who
 * sees the questions for a moment before being told registration closed has
 * been told two different things.
 *
 * Plain `fetch` rather than `apiClient`, again for that module's reason: the
 * client is built around browser token state and interceptors, and this
 * address takes no token at all.
 *
 * ===================================================================
 * THE SLUG COMES FROM THE SERVER, NOT FROM THE URL
 * ===================================================================
 * The drawn address is `<label>.qhub.qverselearning.org/register` — no slug in
 * the path (`RegistrationFormVersionController`'s `publicUrl`). The API path
 * does take one, and `formFor()` compares it against `forms.slug` EXACTLY.
 *
 * SO THE HOST LABEL WILL NOT DO. `Tenant::hostLabel()` lowercases the slug and
 * collapses every run of characters a hostname cannot carry to "-", so
 * `fed_poly` is reachable at `fed-poly` — and "-" cannot be turned back into
 * "_". A client composing the path from the subdomain would 404 for exactly
 * the institutions onboarded while "_" was still accepted.
 *
 * `GET /tenant/public` serves the raw slug, resolved from the host by
 * `ResolveTenant` and needing no token, which is what `getTenantBranding()`
 * already reads — cached for 60s and keyed by URL, so this costs no second
 * round trip in practice.
 */

/** What a read can come back as. The caller decides what to draw. */
export type StudentFormRead =
  | { ok: true; form: PublicForm }
  /**
   * NO FORM AT THIS ADDRESS — the API's own 404, which `formFor()` answers
   * when the slug is not this institution's, and which a host with no
   * institution behind it produces too.
   *
   * DISTINCT FROM `NOT_PUBLISHED`, deliberately: that is a published fact
   * about a form that exists, and it has drawn copy. This is the absence of
   * the form, and the page answers it with Next's own not-found rather than
   * inventing a card.
   */
  | { ok: false; reason: "not-found" }
  /**
   * THE READ FAILED — unreachable API, a 500, or a body that is not the shape
   * this module types. Not a state of the form, so it gets no notice card:
   * telling a student "registration isn't open yet" because a fetch timed out
   * would be a confident lie, and the three cards are the only copy the canvas
   * draws.
   */
  | { ok: false; reason: "unreadable" }

type Fetcher = (
  input: string,
  init?: { headers?: Record<string, string>; next?: { revalidate: number } }
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>

/**
 * The form at one API origin, for one slug.
 *
 * TAKES ITS FETCHER so the four outcomes can be tested without a network or a
 * request context. The default is the platform's own.
 */
export async function fetchStudentForm(
  baseUrl: string,
  slug: string,
  fetcher: Fetcher = fetch
): Promise<StudentFormRead> {
  try {
    const response = await fetcher(
      `${baseUrl}/registration-form/${encodeURIComponent(slug)}`,
      {
        headers: { Accept: "application/json" },
        /*
         * NOT CACHED. The three not-open notices are decided from the
         * server's own clock against the form's dates, so a cached answer
         * would hold a form shut for up to its lifetime past the minute it
         * opened — the same class of defect as reading the boundary in the
         * wrong zone, which this module's two dates were just fixed for.
         */
        next: { revalidate: 0 },
      }
    )

    if (response.status === 404) {
      return { ok: false, reason: "not-found" }
    }

    if (!response.ok) {
      return { ok: false, reason: "unreadable" }
    }

    const body = (await response.json()) as { data?: unknown }

    /*
     * THE ENVELOPE IS CHECKED, not assumed. `show()` answers
     * `{'data' => ...}`, and the one key every state carries is `state` — the
     * NOT_PUBLISHED answer is that key and nothing else. A body without it is
     * not a form, whatever it is.
     */
    if (
      typeof body?.data !== "object" ||
      body.data === null ||
      typeof (body.data as { state?: unknown }).state !== "string"
    ) {
      return { ok: false, reason: "unreadable" }
    }

    return { ok: true, form: body.data as PublicForm }
  } catch {
    return { ok: false, reason: "unreadable" }
  }
}

/**
 * The form for the institution this request's host belongs to.
 *
 * A HOST WITH NO INSTITUTION IS `not-found` AND NOT `unreadable`.
 * `getTenantBranding()` answers null for both an unrecognised host and an
 * unreachable API, and the two are worth separating here: an unrecognised host
 * is the same answer `ResolveTenant` gives it — "an unrecognised host is a 404
 * with no fallback, by explicit argument" — so a missing slug is read as no
 * form at this address.
 */
export async function getStudentForm(): Promise<StudentFormRead> {
  const headerList = await headers()
  const raw = headerList.get("x-forwarded-host") ?? headerList.get("host") ?? ""
  const host = raw.split(",")[0].trim().split(":")[0].toLowerCase()

  const tenant = await getTenantBranding()
  const slug = tenant?.slug ?? ""

  if (slug === "") {
    return { ok: false, reason: "not-found" }
  }

  return fetchStudentForm(resolveApiBaseUrl(host), slug)
}
