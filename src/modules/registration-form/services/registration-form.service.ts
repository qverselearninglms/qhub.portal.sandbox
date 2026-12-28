import apiClient from "@/lib/clients/apiClient"

import {
  REGISTRY_HOST,
  admissionListBase,
  admissionListIsWritable,
  registrationFormBase,
  registrationFormScope,
  type RegistrationFormHost,
} from "@/modules/registration-form/host"

import type {
  AdmissionCheck,
  AdmissionCheckRow,
  AdmissionStudent,
  AdmissionUpload,
} from "@/modules/registration-form/components/admission-list"
import type {
  SubmissionDetail,
  SubmissionFilter,
  SubmissionsRead,
} from "@/modules/registration-form/components/submissions"
import type {
  RegistrationFormDraftRead,
  RegistrationFormWriteRead,
  RegistrationVersionRow,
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

/**
 * THE SERVICE IS BUILT FOR A HOST — B141 §1.2.
 *
 * A FACTORY AND NOT A HOST ARGUMENT ON THIRTY-FIVE METHODS. Each method would
 * have had to take and forward it, which is thirty-five signatures changed and
 * thirty-five chances to forget. Here the host is closed over once and every
 * method below is untouched — `BASE` is the only line that knew about it.
 *
 * AND NOT A MUTABLE MODULE CONSTANT, which is the obvious cheaper move and is
 * wrong: two hosts live in one browser tab, so a `BASE` that was reassigned on
 * mount would make the console's last mount decide where the registry's
 * requests went.
 */
export function createRegistrationFormService(
  host: RegistrationFormHost,
  kind?: string
) {
  const BASE = registrationFormBase(host)

  /*
   * WHICH OF THE TWO FORMS EVERY DRAFT CALL ACTS ON — B209 §5, stage 2.
   *
   * ⚠ IT GOES ON EVERY VERB, NOT ONLY THE READ. The server resolves the kind
   * per request, so a read carrying `apply` and a write carrying nothing would
   * edit the registration form while showing the application — the registrar
   * would watch their change vanish and find it later on the wrong form.
   *
   * Omitted entirely for `register`, which keeps every existing URL byte-identical
   * and leaves the server on the fallback it already had.
   */
  const ofKind = (path: string) =>
    kind === undefined || kind === "register" ? path : `${path}?kind=${kind}`

  /*
   * THE ADMISSION LIST HAS ITS OWN BASE, because it is the one path family
   * that is NOT the registry's under a prefix — `admissionListBase`'s docblock
   * has both route tables and what the composed-from-BASE version did (a 404
   * that drew as an empty list, the exact reading B143 §5 forbids).
   */
  const ADMITS = admissionListBase(host)

  /*
   * BOTH HOSTS HAVE THE THREE WRITE VERBS NOW, so the local refusal that used
   * to stand in for a missing route is gone. `admissionListBase` resolves the
   * console's prefix, and the server keeps B139 §6e's window itself — a
   * console import after go-live answers 409
   * `ADMISSION_LIST_READ_ONLY_AFTER_GO_LIVE` rather than 404.
   *
   * The tab still WITHHOLDS the cards for a live school rather than disabling
   * them, which is the same distinction as before: a disabled Choose file is
   * an affordance the backend would refuse, and withholding says the capability
   * is not this host's for this school.
   */

  return {
    /**
     * The draft, the palette, the locked fields and the checklist in one read.
     *
     * ONE CALL FOR FOUR THINGS, which is the server's choice and worth keeping:
     * the palette describes what each field type may be given, so a client that
     * fetched the draft without it could not draw a field editor at all.
     */
    draft: (): Promise<RegistrationFormDraftRead> =>
      apiClient
        .get<{ data: RegistrationFormDraftRead }>(ofKind(`${BASE}/draft`), AUTH)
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
        >(ofKind(`${BASE}/draft/steps`), { title }, AUTH)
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
        >(ofKind(`${BASE}/draft/steps/${stepId}`), patch, AUTH)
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
        >(ofKind(`${BASE}/draft/steps/order`), { stepIds }, AUTH)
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
        }>(ofKind(`${BASE}/draft/steps/${stepId}`), AUTH)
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
        >(ofKind(`${BASE}/draft/steps/${stepId}/fields`), body, AUTH)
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
        >(ofKind(`${BASE}/draft/steps/${stepId}/fields/order`), { fieldIds }, AUTH)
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
        >(ofKind(`${BASE}/draft/fields/${fieldId}`), patch, AUTH)
        .then((answer) => answer.data),

    /**
     * Copy one field — S9A.3.
     *
     * THE LABEL IS REQUIRED AND IS THE CALLER'S WORD. Unlike `addField` and
     * `updateField`, where label is `['sometimes', 'nullable', …]`, duplicate
     * validates it `['required', 'string', 'max:2000']` — and the controller
     * says why: "the design's suffix is drawn copy ("(copy)") and composing it
     * here would be authoring a word the canvas already owns." So the "(copy)"
     * suffix is built on this side, and omitting the label is a plain
     * validation 422 rather than a typed refusal.
     *
     * WHAT THE SERVER DOES WITH IT: the copy lands in the SAME step at
     * `original.position + 1`, carries every attribute, and is stripped of
     * `locked_key` and of the conditional. Dropping the conditional is a
     * deliberate divergence from the canvas, whose own duplicate carries it
     * across — the service's note is that two live references to one field
     * could not be told apart in the inspector.
     */
    duplicateField: (
      fieldId: number,
      label: string
    ): Promise<RegistrationFormWriteRead> =>
      apiClient
        .post<
          { data: RegistrationFormWriteRead },
          { label: string }
        >(ofKind(`${BASE}/draft/fields/${fieldId}/duplicate`), { label }, AUTH)
        .then((answer) => answer.data),

    /**
     * Remove one field — S9A.3.
     *
     * A HARD ROW DELETE WITH NO BODY AND NO WAY BACK. There is no soft delete
     * on `registration_form_fields` and no restore route, which is why the
     * surface offers no Undo — see the note on the delete control.
     *
     * IT ALSO CLEARS THE DEPENDANTS. Every field whose condition pointed at
     * this one loses its rule: the foreign key nulls `condition_field_id` and
     * the service clears `condition_op` and `condition_value` beside it. That
     * is not visible in this call's arguments and is the reason the control
     * warns before it is pressed.
     */
    removeField: (fieldId: number): Promise<RegistrationFormWriteRead> =>
      apiClient
        .delete<{
          data: RegistrationFormWriteRead
        }>(ofKind(`${BASE}/draft/fields/${fieldId}`), AUTH)
        .then((answer) => answer.data),

    /**
     * Move one field to another step — S9A.3's footer row.
     *
     * PUT AND NOT PATCH, and the body is the destination step rather than a
     * position: the server appends the field last in the step it arrives in.
     */
    moveFieldToStep: (
      fieldId: number,
      stepId: number
    ): Promise<RegistrationFormWriteRead> =>
      apiClient
        .put<
          { data: RegistrationFormWriteRead },
          { stepId: number }
        >(ofKind(`${BASE}/draft/fields/${fieldId}/step`), { stepId }, AUTH)
        .then((answer) => answer.data),

    /**
     * Upload the form's logo — S9A.5, the module's one multipart call.
     *
     * `Accept: application/json` IS SET EXPLICITLY and is not belt-and-braces.
     * Laravel answers a failed validation with a 302 back to the referrer
     * unless the request asks for JSON; axios's default Accept happens to lead
     * with application/json, so this works without the header — but the failure
     * mode of that default changing is a redirect the error handler cannot
     * read, on the one route whose refusals a registrar actually meets.
     *
     * `apiClient` strips Content-Type for a FormData body of its own accord, so
     * the multipart boundary is the browser's.
     *
     * REMOVAL IS NOT HERE: it is `updateBranding({ logo: null })`, because the
     * branding PATCH already honours an explicit null.
     */
    uploadLogo: (file: File): Promise<RegistrationFormWriteRead> => {
      const body = new FormData()

      body.append("logo", file)

      return apiClient
        .post<
          { data: RegistrationFormWriteRead },
          FormData
        >(ofKind(`${BASE}/draft/branding/logo`), body, { ...AUTH, headers: { Accept: "application/json" } })
        .then((answer) => answer.data)
    },

    /**
     * Write the form's branding — colour, title, welcome text and help email,
     * and the explicit null that removes the logo.
     *
     * THE CANVAS'S NAMES ARE NOT THE WIRE'S. Its brand object calls them
     * `intro` and `contact`; the column map, the snapshot and the PATCH rules
     * say `welcome` and `helpEmail`. Every rule is `sometimes`, so the canvas's
     * names would have been a 200 with nothing written.
     */
    updateBranding: (
      patch: Record<string, unknown>
    ): Promise<RegistrationFormWriteRead> =>
      apiClient
        .patch<
          { data: RegistrationFormWriteRead },
          Record<string, unknown>
        >(ofKind(`${BASE}/draft/branding`), patch, AUTH)
        .then((answer) => answer.data),

    /**
     * Write the form's settings — S9A.6.
     *
     * EVERY KEY IS `sometimes`, so the body carries only what changed and an
     * absent key leaves its column alone. Three of them — `session`,
     * `matricPattern` and `afterSubmitMessage` — are `string` WITHOUT
     * `nullable`, and `ConvertEmptyStringsToNull` turns a cleared box into
     * null, so clearing one of those is a validation 422. `lateUntil` is the
     * one that IS nullable, and that null is the "Clear" control beside it.
     *
     * NO CROSS-DATE RULE IS ENFORCED HERE OR THERE. "Closing date must be
     * after the opening date" is a publish BLOCK, not a rejected keystroke, so
     * a registrar moving the window can set either date first.
     */
    updateSettings: (
      patch: Record<string, unknown>
    ): Promise<RegistrationFormWriteRead> =>
      apiClient
        .patch<
          { data: RegistrationFormWriteRead },
          Record<string, unknown>
        >(ofKind(`${BASE}/draft/settings`), patch, AUTH)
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
          data: RegistrationVersionRow[]
          meta: { publicUrl: string }
        }>(BASE + "/versions", AUTH)
        .then((answer) => ({
          /*
           * THE LIVE ROW'S OWN FLAG, falling back to the first row's version.
           * The endpoint orders by version descending, so the first row IS the
           * live one and the old derivation was right — but the flag is what
           * the server actually decided, and reading it means a change of
           * ordering cannot silently relabel the header.
           */
          liveVersion: Number(
            (answer.data ?? []).find((row) => row.live)?.version ??
              answer.data?.[0]?.version ??
              0
          ),
          publicUrl: answer.meta.publicUrl,
          rows: answer.data ?? [],
        })),

    /**
     * Publish the next version — S9A.9.
     *
     * NO BODY. The server cuts the next version itself, under a lock on the
     * form row, and refuses with `PUBLISH_BLOCKED` carrying the whole `blocks`
     * list when the checklist says no.
     */
    /**
     * Put a missing locked field back (B110 §3).
     *
     * THE KEY IS THE WHOLE REQUEST. The field comes from the server's own seed
     * definition, so there is no body — a client that sent a label or a type
     * would be inventing a field rather than restoring one.
     *
     * UNDER `/draft`, NOT `/{form}`. B110 §3 wrote the latter; this module has
     * one form per tenant and every draft write lives under `/draft`, so that
     * segment exists on no route here.
     */
    restoreLockedField: (key: string): Promise<RegistrationFormWriteRead> =>
      apiClient
        .post<
          { data: RegistrationFormWriteRead },
          Record<string, never>
        >(ofKind(`${BASE}/draft/locked-fields/${key}/restore`), {}, AUTH)
        .then((answer) => answer.data),

    publishVersion: (): Promise<RegistrationVersionRow> =>
      apiClient
        .post<
          { data: RegistrationVersionRow },
          Record<string, never>
        >(`${BASE}/versions`, {}, AUTH)
        .then((answer) => answer.data),

    /**
     * Describe an uploaded roll without writing anything — S9A.8's "Check
     * before importing" card.
     *
     * MULTIPART, under the key `file`, which is what the `mimes:csv,txt,xlsx,xls`
     * rule is written against. `Accept: application/json` for the reason the
     * logo upload states: a failed validation redirects rather than answering
     * 422 unless the request asks for JSON, and this route's refusals are ones a
     * registrar meets.
     */
    checkAdmissionList: (file: File): Promise<AdmissionCheck> => {
      const body = new FormData()

      body.append("file", file)

      return apiClient
        .post<
          { data: AdmissionCheck },
          FormData
        >(`${ADMITS}/check`, body, { ...AUTH, headers: { Accept: "application/json" } })
        .then((answer) => answer.data)
    },

    /**
     * Import the roll — the one verb on this tab that writes.
     *
     * THE FILE IS SENT AGAIN rather than a token from the check. The check
     * writes nothing and keeps nothing, so there is no server-side handle to
     * import by; the mode decides whether anybody is removed.
     *
     * THE MODE IS UPPERCASE. `AdmissionListUpload::MODES` is ['MERGE','REPLACE']
     * behind a `Rule::in`, and the canvas's own state holds the lowercase pair.
     */
    importAdmissionList: (
      file: File,
      mode: "MERGE" | "REPLACE"
    ): Promise<{ upload: AdmissionUpload; rows: AdmissionCheckRow[] }> => {
      const body = new FormData()

      body.append("file", file)
      body.append("mode", mode)

      return apiClient
        .post<
          { data: { upload: AdmissionUpload; rows: AdmissionCheckRow[] } },
          FormData
        >(`${ADMITS}/import`, body, {
          ...AUTH,
          headers: { Accept: "application/json" },
        })
        .then((answer) => answer.data)
    },

    /** The live list, filtered and searched — S9A.8's bottom panel. */
    admissionList: (
      filter: string,
      search: string
    ): Promise<{
      students: AdmissionStudent[]
      total: number
      registered: number
      matching: number
      fields: Record<string, string>
      limit: number
    }> =>
      apiClient
        .get<{
          data: AdmissionStudent[]
          meta: {
            total: number
            registered: number
            matching: number
            fields: Record<string, string>
            limit: number
          }
        }>(
          `${ADMITS}?filter=${encodeURIComponent(filter)}` +
            (search === "" ? "" : `&search=${encodeURIComponent(search)}`),
          AUTH
        )
        .then((answer) => ({
          students: answer.data ?? [],
          total: Number(answer.meta?.total ?? 0),
          registered: Number(answer.meta?.registered ?? 0),
          /*
           * `matching` IS THE FILTERED COUNT and `total` is not. The cap note
           * names the first; against the second it would read "60 of 4,182"
           * while a search narrowed it to seventy.
           */
          matching: Number(answer.meta?.matching ?? 0),
          /* The parser's own column headings, so the CSV template's header row
           cannot drift from what the importer matches. */
          fields: answer.meta?.fields ?? {},
          limit: Number(answer.meta?.limit ?? 60),
        })),

    /** The upload history card, newest first. Both hosts. */
    admissionUploads: (): Promise<AdmissionUpload[]> =>
      apiClient
        .get<{
          data: AdmissionUpload[]
        }>(`${ADMITS}/uploads`, AUTH)
        .then((answer) => answer.data ?? []),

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
        .get<{ meta: { total: number } }>(ADMITS, AUTH)
        .then((answer) => Number(answer.meta.total ?? 0)),

    /**
     * WHO HAS REGISTERED — S9A.10.
     *
     * THE FILTER AND THE SEARCH GO TO THE SERVER, not through a client-side
     * pass over a page of rows: the chip counts and the four KPIs are computed
     * over the WHOLE intake there, and a client that filtered locally would
     * have to fetch every submission to label a chip.
     */
    submissions: (
      filter: SubmissionFilter,
      search: string
    ): Promise<SubmissionsRead> => {
      const query = new URLSearchParams({ filter })

      if (search.trim() !== "") {
        query.set("q", search.trim())
      }

      return apiClient
        .get<{
          data: SubmissionsRead
        }>(`${BASE}/submissions?${query.toString()}`, AUTH)
        .then((answer) => answer.data)
    },

    /** One registration, whole — its invoices and its answers by step. */
    submission: (id: number): Promise<SubmissionDetail> =>
      apiClient
        .get<{ data: SubmissionDetail }>(`${BASE}/submissions/${id}`, AUTH)
        .then((answer) => answer.data),

    /**
     * The intake as a file.
     *
     * A BLOB AND NOT A LINK. The endpoint is gated on `admissions.manage` under
     * `auth:api`, so an `<a href>` would arrive without the bearer and answer
     * 401 — the file has no address that works on its own, which is the same
     * reason a registrant's uploaded document is streamed through an endpoint
     * rather than signed.
     *
     * THE SERVER NAMES THE FILE in `Content-Disposition`, and a blob read
     * cannot see that header through this client. The caller composes the same
     * name from the slug; `submissionsFilename` is where that agreement lives.
     */
    exportSubmissions: (): Promise<Blob> =>
      apiClient.get<Blob>(`${BASE}/submissions/export`, {
        ...AUTH,
        responseType: "blob",
      }),

    /**
     * B155 §2's "Complete enrolment" — A2.
     *
     * ===================================================================
     * THE WIRE'S KEYS ARE THE CONTROLLER'S, AND THEY ARE NOT THE SERVICE'S
     * ===================================================================
     * `RegistrationSubmissionsController::completeEnrolment()` reads
     * `programId`, `levelId`, `entryMode`, `modeOfStudy` and `gender` off the
     * request, then hands the repair service an array keyed `entry` and
     * `mode`. So there are two spellings for two of the four picks, the wire
     * takes the longer pair, and reading the service's signature — which is
     * where the required-ness and the folding live — gives the wrong two.
     *
     * A NEAR-MISS HERE DOES NOT FAIL LOUDLY. `$request->input()` reads an
     * absent key as null, `memberFrom()` reads null as unchosen, and the
     * request comes back 422 naming the pick as missing — a refusal that is
     * indistinguishable, in the panel, from a registrar having left that
     * select empty. Sending `entry` instead of `entryMode` would have drawn
     * "Choose the entry mode, mode of study." over two filled-in selects.
     *
     * `levelId` IS SENT AS NULL FOR A COHORT PROGRAMME rather than omitted.
     * The server writes null there whatever arrives, so the two are equivalent
     * to it; sending the key keeps the body one shape and makes the intent
     * legible in a network log.
     *
     * NO `gender` KEY. The server resolves it from the submission's own locked
     * answer and only names it missing when that fails, and the canvas's panel
     * has four selects. `SubmissionEnrolment::PICKS` records the fifth as
     * undrawn and says the gap is filed rather than improvised.
     *
     * THE WHOLE DETAIL COMES BACK, which is why the hook replaces its cached
     * read rather than invalidating it: the answer IS the new state, so the
     * panel disappears and the pill flips in one render with no second trip.
     */
    completeEnrolment: (
      id: number,
      body: {
        programId: number
        levelId: number | null
        entryMode: string
        modeOfStudy: string
        /*
         * B168 §5, and the ONE key here the controller already read before
         * the panel could send it: `completeEnrolment()` has always passed
         * `$request->input('gender')` through to the repair. Optional,
         * because it is sent only when the server reported gender missing.
         */
        gender?: string
      }
    ): Promise<SubmissionDetail> =>
      apiClient
        .post<{
          data: SubmissionDetail
        }>(`${BASE}/submissions/${id}/enrolment`, body, AUTH)
        .then((answer) => answer.data),
  }
}

/**
 * The registry's own instance, for the school's host.
 *
 * Every existing caller on the portal keeps using this; the console's hooks
 * build their own through `createRegistrationFormService(host)`.
 */
export const registrationFormService =
  createRegistrationFormService(REGISTRY_HOST)

/**
 * Cache keys for the builder's reads, SCOPED BY HOST.
 *
 * Every factory takes the host and roots the key at its scope, so school A's
 * draft can never answer for school B. `host.tsx`'s `registrationFormScope`
 * has the full reasoning, including why the old flat root was correct until
 * the console mounted the same screen.
 */
export const registrationFormKeys = {
  all: (host: RegistrationFormHost) =>
    ["registration-form", registrationFormScope(host)] as const,
  /*
   * ⚠ THE KIND IS PART OF THE KEY — B209 §5, stage 2. Without it the two forms
   * share one cache entry, and switching tabs serves the other form's steps
   * from cache while the request for the right one is still in flight. The
   * registrar sees an application's fields under the registration tab.
   *
   * `register` is spelled explicitly rather than omitted, so the two keys are
   * siblings of the same shape and neither is a prefix of the other.
   */
  draft: (host: RegistrationFormHost, kind = "register") =>
    [...registrationFormKeys.all(host), "draft", kind] as const,
  versions: (host: RegistrationFormHost) =>
    [...registrationFormKeys.all(host), "versions"] as const,
  admissionListCount: (host: RegistrationFormHost) =>
    [...registrationFormKeys.all(host), "admission-list-count"] as const,
  /** Every list view, for invalidating them together after an import. */
  admissionListAll: (host: RegistrationFormHost) =>
    [...registrationFormKeys.all(host), "admission-list"] as const,
  /** One view, keyed by its filter and search. */
  admissionList: (host: RegistrationFormHost, filter: string, search: string) =>
    [
      ...registrationFormKeys.all(host),
      "admission-list",
      filter,
      search,
    ] as const,
  admissionUploads: (host: RegistrationFormHost) =>
    [...registrationFormKeys.all(host), "admission-uploads"] as const,
  /** Every submissions view, for invalidating them together. */
  submissionsAll: (host: RegistrationFormHost) =>
    [...registrationFormKeys.all(host), "submissions"] as const,
  /** One view, keyed by its filter and search. */
  submissions: (host: RegistrationFormHost, filter: string, search: string) =>
    [...registrationFormKeys.all(host), "submissions", filter, search] as const,
  submission: (host: RegistrationFormHost, id: number) =>
    [...registrationFormKeys.all(host), "submission", id] as const,
}
