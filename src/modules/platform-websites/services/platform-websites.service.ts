import apiClient from "@/lib/clients/apiClient"

import type { Site, SiteSettingsPayload } from "../types"

/**
 * The console's per-school website calls — the twelve shipped
 * `/platform/tenants/{tenant}/site*` routes, and nothing else.
 *
 * ===================================================================
 * THE ENVELOPE IS UNWRAPPED HERE, ONCE, AT THE EDGE
 * ===================================================================
 * Every one of these answers `{ data: { … } }`. `SettlementTermsCard`'s own
 * comment records what happens when that is handled per-call instead: a
 * payload shaped differently from its type white-screened the Payments tab.
 * So the envelope is stripped in this file and nothing above it knows the
 * answer was wrapped.
 *
 * EVERY MUTATION RETURNS THE WHOLE SITE. In the controller each write ends
 * `return $this->show($tenant)`, so each function below is typed `Site` and
 * the hooks replace the cached read with the answer rather than invalidating
 * and re-fetching. That is not an optimisation: an invalidate leaves a frame
 * in which the surface still draws the pre-write draft, and on a reorder that
 * frame shows the rows snapping back.
 *
 * THREE GRANTS, not one. Reads need `sites.view`, writes `sites.manage`, and
 * `publish()` alone needs `sites.publish` — so a 403 from publish() means
 * something different from a 403 anywhere else here, and the surface must not
 * collapse them into one message.
 */

const AUTH = { access_token: true } as const

const base = (tenantId: number): string => `/platform/tenants/${tenantId}/site`

const unwrap = (answer: { data: Site }): Site => answer.data

export const platformWebsitesService = {
  /** GET — the draft, its sections, its checklist and its versions. */
  show: (tenantId: number): Promise<Site> =>
    apiClient.get<{ data: Site }>(base(tenantId), AUTH).then(unwrap),

  /**
   * PUT — theme, contact and socials.
   *
   * NO `template` KEY. The server validates `theme`, `phone`, `email`,
   * `address` and `socials.*` only, so a template cannot be changed after
   * provisioning; Campus is the only template and the wizard chooses it. An
   * empty social link is dropped by the server rather than stored blank.
   */
  saveSettings: (tenantId: number, body: SiteSettingsPayload): Promise<Site> =>
    apiClient.put<{ data: Site }>(base(tenantId), body, AUTH).then(unwrap),

  /**
   * PUT — the section order, as a list of type keys.
   *
   * The server takes the whole order (`order: string[]`, `required|array`)
   * rather than a move instruction, so the caller sends the sequence it wants
   * and the server reconciles positions. The top bar stays first and the
   * header and footer are fixed; the surface must not offer to move them.
   */
  reorder: (tenantId: number, order: ReadonlyArray<string>): Promise<Site> =>
    apiClient
      .put<{ data: Site }>(`${base(tenantId)}/order`, { order }, AUTH)
      .then(unwrap),

  /** PUT — one section's show/hide switch. */
  setVisibility: (
    tenantId: number,
    type: string,
    visible: boolean
  ): Promise<Site> =>
    apiClient
      .put<{
        data: Site
      }>(`${base(tenantId)}/sections/${type}/visibility`, { visible }, AUTH)
      .then(unwrap),

  /**
   * PUT — one section's whole `data` object.
   *
   * WHOLE, NOT A PATCH: the server replaces the JSON column with what it is
   * given. A caller that sent only the field it changed would silently delete
   * every other field on that section, so the inspector composes the complete
   * object from the section it read and sends that.
   */
  saveSection: (
    tenantId: number,
    type: string,
    data: Record<string, unknown>
  ): Promise<Site> =>
    apiClient
      .put<{ data: Site }>(`${base(tenantId)}/sections/${type}`, { data }, AUTH)
      .then(unwrap),

  /**
   * POST — the logo, as multipart.
   *
   * `apiClient` strips the Content-Type for FormData so the browser can set
   * its own boundary; passing one by hand produces a body the server cannot
   * parse. B114: PNG or JPG up to 300 KB, and SVG is refused BY NAME, the same
   * rule as the form builder — the refusal copy belongs to the server, so the
   * surface prints what it answers rather than pre-judging the file.
   */
  uploadLogo: (tenantId: number, file: File): Promise<Site> => {
    const body = new FormData()

    body.append("logo", file)

    return apiClient
      .post<{ data: Site }>(`${base(tenantId)}/logo`, body, AUTH)
      .then(unwrap)
  },

  removeLogo: (tenantId: number): Promise<Site> =>
    apiClient
      .delete<{ data: Site }>(`${base(tenantId)}/logo`, AUTH)
      .then(unwrap),

  /**
   * POST — a section photo.
   *
   * THE ONE CALL THAT DOES NOT ANSWER A SITE. It is stateless: it stores the
   * bytes and answers a path, which the caller then saves into a section's
   * `data` like any other field. So the two-step is deliberate — upload, then
   * `saveSection` — and a photo chosen but not saved is a stored file no
   * section points at, which is why the inspector saves immediately after.
   */
  uploadPhoto: (
    tenantId: number,
    file: File
  ): Promise<{ path: string; url: string }> => {
    const body = new FormData()

    body.append("photo", file)

    return apiClient
      .post<{
        data: { path: string; url: string }
      }>(`${base(tenantId)}/photos`, body, AUTH)
      .then((answer) => answer.data)
  },

  /** POST — publish the draft as the next version. Needs `sites.publish`. */
  publish: (tenantId: number): Promise<Site> =>
    apiClient
      .post<{ data: Site }>(`${base(tenantId)}/versions`, {}, AUTH)
      .then(unwrap),

  /**
   * POST — copy a published version back over the draft.
   *
   * Published versions are frozen, so this is the only way back to one. B114
   * asks for a confirm first, because it discards whatever is in the draft.
   */
  copyToDraft: (tenantId: number, version: number): Promise<Site> =>
    apiClient
      .post<{
        data: Site
      }>(`${base(tenantId)}/versions/${version}/copy-to-draft`, {}, AUTH)
      .then(unwrap),
}
