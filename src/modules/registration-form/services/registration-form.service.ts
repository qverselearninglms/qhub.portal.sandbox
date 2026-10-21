import apiClient from "@/lib/clients/apiClient"

import type {
  RegistrationFormDraftRead,
  RegistrationFormWriteRead,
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
   * THE FOUR STEP VERBS — S9A.2a.
   *
   * EVERY ONE ANSWERS THE NARROW ENVELOPE, `{ draft, checklist }`, and not the
   * draft read's `{ draft, palette, lockedFields, checklist }`. Neither the
   * palette nor the locked-field list can change as a result of a write, so
   * the server does not resend them — and a caller that set its whole cache
   * from one of these responses would blank both.
   */

  /**
   * Add a step. It lands LAST among the stored steps, which is immediately
   * before Review & submit — that one is appended by the serializer and is
   * not a row, so nothing can be placed after it.
   *
   * `title` IS `present` SERVER-SIDE, not `required`: the key must be in the
   * body, and null is accepted. The canvas sends "New step", so this takes a
   * title rather than inventing one here.
   */
  addStep: (title: string): Promise<RegistrationFormWriteRead> =>
    apiClient
      .post<
        { data: RegistrationFormWriteRead },
        { title: string }
      >(`${BASE}/draft/steps`, { title }, AUTH)
      .then((answer) => answer.data),

  /**
   * Rename a step, or change its one-line description.
   *
   * BOTH KEYS ARE `sometimes`, so an absent key leaves the column alone while
   * an explicit null clears it. That is why this takes a patch rather than
   * both values: sending `description: null` to change only a title would
   * silently wipe the description.
   */
  updateStep: (
    stepId: number,
    patch: { title?: string | null; description?: string | null }
  ): Promise<RegistrationFormWriteRead> =>
    apiClient
      .patch<
        { data: RegistrationFormWriteRead },
        typeof patch
      >(`${BASE}/draft/steps/${stepId}`, patch, AUTH)
      .then((answer) => answer.data),

  /**
   * Reorder the steps.
   *
   * THE WHOLE ORDER, NOT A MOVE. `stepIds` is validated size-exact against
   * the form's stored step count, so a partial list is a 422 — the server
   * will not accept "move step 4 up" and work the rest out. The strip's ↑ and
   * ↓ therefore compute the complete swapped order.
   *
   * IT CAN REFUSE. A reorder that would turn a backward conditional reference
   * into a forward one answers `CONDITION_MUST_REFERENCE_EARLIER_FIELD` and
   * rolls the whole order back.
   */
  reorderSteps: (stepIds: number[]): Promise<RegistrationFormWriteRead> =>
    apiClient
      .put<
        { data: RegistrationFormWriteRead },
        { stepIds: number[] }
      >(`${BASE}/draft/steps/order`, { stepIds }, AUTH)
      .then((answer) => answer.data),

  /**
   * Remove a step, and its fields with it.
   *
   * NO BODY — the controller does not validate one.
   *
   * TWO REFUSALS, both of which the strip prevents rather than surfaces:
   * `STEP_HOLDS_LOCKED_FIELDS` and `LAST_STEP_CANNOT_BE_REMOVED`. The canvas
   * hides the control in both cases, which is why neither has a drawn
   * sentence; the first case draws a note instead.
   *
   * AND IT CANNOT BE UNDONE. The delete is a hard row delete cascading to the
   * step's fields, and no route restores one — replaying it would mint new
   * field ids and orphan every conditional pointing at them. So the toast
   * reports the removal and offers nothing, which is this slice's one
   * deliberate divergence from the canvas.
   */
  removeStep: (stepId: number): Promise<RegistrationFormWriteRead> =>
    apiClient
      .delete<{
        data: RegistrationFormWriteRead
      }>(`${BASE}/draft/steps/${stepId}`, AUTH)
      .then((answer) => answer.data),

  /**
   * Add a field to a step — S9A.2b.
   *
   * THE BODY CARRIES ONLY WHAT THE TYPE TAKES. Every key is `sometimes`
   * server-side, and `options` and `placeholder` are the two of the seven
   * gated attribute groups that REFUSE on a type that does not accept them —
   * so the canvas's own default field object, which sets `placeholder: ""` and
   * `options: []` for every type, would 422 on a date or a text block. The
   * caller assembles the body from the served palette flags instead.
   */
  addField: (
    stepId: number,
    body: {
      type: string
      label: string
      required?: boolean
      options?: string[]
      help?: string
      accept?: string[]
      maxMB?: number
    }
  ): Promise<RegistrationFormWriteRead> =>
    apiClient
      .post<
        { data: RegistrationFormWriteRead },
        typeof body
      >(`${BASE}/draft/steps/${stepId}/fields`, body, AUTH)
      .then((answer) => answer.data),

  /**
   * Put one step's fields in a given order — S9A.2c.
   *
   * THE COMPLETE SET OF THAT STEP'S FIELD IDS AND NOTHING ELSE: a partial
   * order is a 422, and an id belonging to another step is refused.
   */
  reorderFields: (
    stepId: number,
    fieldIds: number[]
  ): Promise<RegistrationFormWriteRead> =>
    apiClient
      .put<
        { data: RegistrationFormWriteRead },
        { fieldIds: number[] }
      >(`${BASE}/draft/steps/${stepId}/fields/order`, { fieldIds }, AUTH)
      .then((answer) => answer.data),

  /**
   * Edit one field — the inspector's write.
   *
   * ONLY THE KEYS THE TYPE TAKES, and never one it refuses: `options` and
   * `placeholder` answer `ATTRIBUTE_NOT_ON_THIS_TYPE` on a type that does not
   * accept them, while the other gated groups are silently absorbed. The
   * caller gates every key on the served palette flags.
   */
  updateField: (
    fieldId: number,
    patch: Record<string, unknown>
  ): Promise<RegistrationFormWriteRead> =>
    apiClient
      .patch<
        { data: RegistrationFormWriteRead },
        Record<string, unknown>
      >(`${BASE}/draft/fields/${fieldId}`, patch, AUTH)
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
