import apiClient from "@/lib/clients/apiClient"
import {
  createProgrammeSchema,
  moveProgrammeStatusSchema,
  updateProgrammeSchema,
} from "@/modules/platform-programmes/schemas"
import type {
  CreateProgrammePayload,
  Programme,
  ProgrammeListing,
  ProgrammeStatus,
  UpdateProgrammePayload,
} from "@/modules/platform-programmes/types"
import { PROGRAMME_STATUSES } from "@/modules/platform-programmes/types"

const AUTH = { access_token: true } as const

/** `/api/v1` is already in the client's base URL. */
const base = (tenantId: number) => `/platform/tenants/${tenantId}/programmes`

const one = (tenantId: number, programmeId: number) =>
  `${base(tenantId)}/${programmeId}`

type Wrapped = {
  data: Programme[]
  meta: { total: number; byStatus: Record<string, number> }
}

/**
 * THE TWO ENVELOPES THIS API USES, which are not the same and which a client
 * that guessed would read as `undefined` without erroring.
 *
 * The index answers `{data, meta}` — every wrapped platform index does. The
 * detail and the writes answer `{data}` alone, because a caller asking for one
 * programme wants the programme rather than a shape to unwrap twice. The
 * delete answers 204 with no body at all.
 */
const unwrap = (answer: { data: Programme }) => answer.data

/**
 * THE WRITES ARE `async` SO THAT A SCHEMA REFUSAL IS A REJECTION.
 *
 * The parse runs before the request, which is the point of it — but in a
 * plain arrow it throws SYNCHRONOUSLY, past any `.catch()` the caller
 * attached to the returned promise. `async` turns the throw into a rejected
 * promise, so the one error channel carries both a 7-year duration caught
 * here and a 422 caught by the server. Named by
 * "refuses a seven-year duration before sending it".
 */

export const platformProgrammesService = {
  /**
   * A school's programmes, newest first, with the status counts.
   *
   * NEEDS `programmes.read`, which existed in the platform catalogue from
   * S7.2 and gated nothing until S8.14b — ONBOARDING, SUPPORT and READ_ONLY
   * all hold it.
   *
   * THE COUNTS ARE NORMALISED HERE rather than trusted as they arrive. The
   * server sends every status including the zeroes, deliberately; filling any
   * absent one in keeps a chip row from losing a column if that ever changes,
   * and costs four lookups.
   */
  list: (tenantId: number): Promise<ProgrammeListing> =>
    apiClient.get<Wrapped>(base(tenantId), AUTH).then((answer) => ({
      programmes: answer.data,
      total: answer.meta.total,
      byStatus: Object.fromEntries(
        PROGRAMME_STATUSES.map((status) => [
          status,
          answer.meta.byStatus?.[status] ?? 0,
        ])
      ) as Record<ProgrammeStatus, number>,
    })),

  /** One programme, with its approval checklist. Needs `programmes.read`. */
  show: (tenantId: number, programmeId: number): Promise<Programme> =>
    apiClient
      .get<{ data: Programme }>(one(tenantId, programmeId), AUTH)
      .then(unwrap),

  /**
   * Create a programme in this school. Needs `programmes.manage`, which only
   * ONBOARDING holds — Support and Read-only can see a school's programmes
   * but do not set a school up.
   */
  create: async (
    tenantId: number,
    payload: CreateProgrammePayload
  ): Promise<Programme> =>
    apiClient
      .post<
        { data: Programme },
        CreateProgrammePayload
      >(base(tenantId), createProgrammeSchema.parse(payload) as CreateProgrammePayload, AUTH)
      .then(unwrap),

  /** Change a programme's record. Needs `programmes.manage`. */
  update: async (
    tenantId: number,
    programmeId: number,
    payload: UpdateProgrammePayload
  ): Promise<Programme> =>
    apiClient
      .patch<
        { data: Programme },
        UpdateProgrammePayload
      >(one(tenantId, programmeId), updateProgrammeSchema.parse(payload), AUTH)
      .then(unwrap),

  /**
   * Approve, open, close or reopen. Needs `programmes.manage`.
   *
   * ONE VERB FOR THE FIVE DRAWN BUTTONS, as the server has it: the target is
   * the body and the institution's own transition matrix decides whether that
   * move exists. A client with five methods would be a second copy of the
   * matrix, and the first to disagree with it.
   */
  moveStatus: async (
    tenantId: number,
    programmeId: number,
    status: ProgrammeStatus
  ): Promise<Programme> =>
    apiClient
      .post<
        { data: Programme },
        { status: ProgrammeStatus }
      >(`${one(tenantId, programmeId)}/status`, moveProgrammeStatusSchema.parse({ status }), AUTH)
      .then(unwrap),

  /**
   * Delete a DRAFT programme nothing points at. Needs `programmes.manage`.
   *
   * ANSWERS 204 AND NOTHING ELSE, so there is no body to unwrap — the server
   * refuses anything past DRAFT, and anything a student, admission, fee type
   * or application references, with a 409 the caller handles.
   */
  remove: (tenantId: number, programmeId: number): Promise<void> =>
    apiClient.delete<void>(one(tenantId, programmeId), AUTH),
}

export const platformProgrammeKeys = {
  all: ["platform-programmes"] as const,
  list: (tenantId: number) =>
    [...platformProgrammeKeys.all, "list", tenantId] as const,
  detail: (tenantId: number, programmeId: number) =>
    [...platformProgrammeKeys.all, "detail", tenantId, programmeId] as const,
}
