import apiClient from "@/lib/clients/apiClient"

import type {
  RegistrationFormDraftRead,
  RegistrationVersionsRead,
} from "../types"

/**
 * THE BUILDER'S READS — S9A.1.
 *
 * TENANT-HOST ROUTES, not console ones. Every builder route is mounted under
 * `auth:api` on the tenant host and gated in-controller on
 * `admissions.manage`; the console cannot reach them, because `ResolveTenant`
 * unbinds the tenant connection on the platform host by design. So these
 * paths carry no `/platform/tenants/{id}` prefix and no tenant argument —
 * the host IS the tenant.
 */
const AUTH = { access_token: true } as const

const BASE = "/registration-forms"

export const registrationFormService = {
  /**
   * The draft, the palette, the locked fields and the checklist in one read.
   *
   * ONE CALL FOR FOUR THINGS, which is the server's choice and worth keeping:
   * the palette describes what each field type may be given, so a client that
   * fetched the draft without it could not draw a field editor at all.
   */
  draft: (): Promise<RegistrationFormDraftRead> =>
    apiClient
      .get<{ data: RegistrationFormDraftRead }>(`${BASE}/draft`, AUTH)
      .then((answer) => answer.data),

  /**
   * The live version number and the public address, for the header.
   *
   * A SECOND CALL, because the draft read carries neither. The endpoint also
   * returns the recent version list, which S9A.9 draws and this slice
   * ignores — only `meta` is mapped through, so the shell cannot come to
   * depend on a shape it does not use.
   *
   * `liveVersion` IS DERIVED FROM THE ROWS, not served as a field: the
   * endpoint orders by version descending and the first row is the live one,
   * which is also how the server decides its own `isLive` flag.
   */
  versions: (): Promise<RegistrationVersionsRead> =>
    apiClient
      .get<{
        data: { version: number; isLive?: boolean }[]
        meta: { publicUrl: string }
      }>(BASE + "/versions", AUTH)
      .then((answer) => ({
        liveVersion: Number(answer.data[0]?.version ?? 0),
        publicUrl: answer.meta.publicUrl,
      })),

  /**
   * How many students are on the admission list — the one tab badge that has
   * a count to show.
   *
   * ONLY `meta.total` IS MAPPED. The endpoint also returns the roll itself
   * (capped) and a `registered` count, both of which belong to S9A.8's tab;
   * the shell wants a number and should not hold the list alive in its cache.
   */
  admissionListCount: (): Promise<number> =>
    apiClient
      .get<{ meta: { total: number } }>(`${BASE}/admission-list`, AUTH)
      .then((answer) => Number(answer.meta.total ?? 0)),
}

/** Cache keys for the builder's reads. */
export const registrationFormKeys = {
  all: ["registration-form"] as const,
  draft: () => [...registrationFormKeys.all, "draft"] as const,
  versions: () => [...registrationFormKeys.all, "versions"] as const,
  admissionListCount: () =>
    [...registrationFormKeys.all, "admission-list-count"] as const,
}
