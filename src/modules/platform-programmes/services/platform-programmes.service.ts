import apiClient from "@/lib/clients/apiClient"
import {
  createProgrammeSchema,
  moveProgrammeStatusSchema,
  updateProgrammeSchema,
} from "@/modules/platform-programmes/schemas"
import type {
  AddCoursePayload,
  ConsoleDepartment,
  CreateProgrammePayload,
  Programme,
  ProgrammeCourseLadder,
  ProgrammeLevel,
  ProgrammeListing,
  ProgrammeLogRow,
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
   * and costs one lookup per status.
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

  /**
   * The school's departments — B107 ruling 1. Needs `programmes.read`.
   *
   * NOT UNDER A PROGRAMME: the list is the school's, and the create dialog
   * needs it before any programme exists.
   *
   * ON THE PROGRAMMES GRANT, not the narrower `tenant_data.read` that guards
   * the lecturer directory — that one protects people, and a department is
   * structure. So unlike the coordinator's options, this read does not go
   * quiet for a READ_ONLY operator.
   */
  departments: (tenantId: number): Promise<ConsoleDepartment[]> =>
    apiClient
      .get<{
        data: ConsoleDepartment[]
      }>(`/platform/tenants/${tenantId}/departments`, AUTH)
      .then((answer) => answer.data),

  /**
   * Edit one course ON this programme — B107 ruling 15's semester cycle.
   * Needs `programmes.manage`.
   *
   * THE PAYLOAD IS CAMELCASE AND UNVALIDATED AT THE EDGE. The controller
   * hands `$request->all()` straight to the service, which validates with
   * `CourseRules::forConsoleUpdate` INSIDE `runFor` — the platform route group
   * binds no tenant connection, so an `exists:` rule cannot run at the edge.
   * Anything this sends that the rules do not name is dropped, not 422'd.
   *
   * THE COURSE ID, NOT THE OFFERING ID. The lecturer writes key off
   * `offeringId` because they touch a semester's offering; this touches the
   * course row itself, which is why its path segment is `/courses/`.
   */
  updateCourse: (
    tenantId: number,
    programmeId: number,
    courseId: number,
    payload: { curriculumSemester?: number }
  ): Promise<unknown> =>
    apiClient.patch(
      `/platform/tenants/${tenantId}/programmes/${programmeId}/courses/${courseId}`,
      payload,
      AUTH
    ),

  /**
   * Add a course to a programme AT A LEVEL — S8.15, and the write that stops a
   * programme being unopenable.
   *
   * A programme cannot be OPENED without a course on its first level, and
   * until now the only way to put one there was the bulk course import. So a
   * pilot school with one programme could be provisioned, pass every other
   * go-live clause, and never open its programme.
   *
   * THE LEVEL IS A PATH SEGMENT, NOT A FIELD, and the API is deliberate about
   * it: the drawn add row sits under the level chip the operator has selected,
   * so the level is the card's state. A `levelId` in the body would let a
   * client file a course at a level the card is not showing.
   *
   * Needs `programmes.manage`.
   */
  addCourse: (
    tenantId: number,
    programmeId: number,
    levelId: number,
    payload: AddCoursePayload
  ): Promise<unknown> =>
    apiClient.post(
      `/platform/tenants/${tenantId}/programmes/${programmeId}/levels/${levelId}/courses`,
      payload,
      AUTH
    ),

  /**
   * Unassign a course FROM this programme — B107 ruling 7. Needs
   * `programmes.manage`.
   *
   * IT CLEARS THE LINK AND NOT THE COURSE. The route deletes the
   * `program_courses` row; the course itself survives, may be taught by other
   * programmes, and may be wanted here again. That is why ruling 7 insists the
   * word is "unassign" and never "remove" — a course's own deactivation is a
   * Courses-console act and is not offered from this screen.
   */
  removeCourse: (
    tenantId: number,
    programmeId: number,
    courseId: number
  ): Promise<unknown> =>
    apiClient.delete(
      `/platform/tenants/${tenantId}/programmes/${programmeId}/courses/${courseId}`,
      AUTH
    ),

  /** One programme, with its approval checklist. Needs `programmes.read`. */
  show: (tenantId: number, programmeId: number): Promise<Programme> =>
    apiClient
      .get<{ data: Programme }>(one(tenantId, programmeId), AUTH)
      .then(unwrap),

  /**
   * One programme's history — S8.15. Needs `programmes.read`.
   *
   * THE INSTITUTION'S TRAIL, NOT THE CONSOLE'S. `audit_logs.user_id` is NOT
   * NULL and a platform operator has no tenant identity, so the API writes
   * nothing to this log when the actor is a console account — the operator's
   * act goes to `platform_audit_logs` instead. The drawn card is a history of
   * what the SCHOOL did and must not be read as a record of console activity.
   *
   * THE LIMIT IS THE SERVER'S TO CLAMP, to [1, 100]. It is passed through
   * rather than bounded here, because a bound on this side that the API did
   * not share would refuse a request the API accepts. Note an unparseable
   * limit reads as ONE row, not the default eight: Laravel's
   * `Request::integer` applies its default only when the key is ABSENT.
   */
  changeLog: (
    tenantId: number,
    programmeId: number,
    limit?: number
  ): Promise<ProgrammeLogRow[]> =>
    apiClient
      .get<{
        data: ProgrammeLogRow[]
      }>(
        `${one(tenantId, programmeId)}/change-log${limit === undefined ? "" : `?limit=${limit}`}`,
        AUTH
      )
      .then((answer) => answer.data),

  /**
   * One programme's courses by level — S8.15. Needs `programmes.read`.
   *
   * ONE ENTRY PER LEVEL INCLUDING THE EMPTY ONES, which the flat course read
   * cannot produce, and which is exactly the drawn chip row. Empty `levels`
   * for a cohort programme by construction.
   */
  courseLadder: (
    tenantId: number,
    programmeId: number
  ): Promise<ProgrammeCourseLadder> =>
    apiClient
      .get<{
        data: ProgrammeCourseLadder
      }>(`${one(tenantId, programmeId)}/course-ladder`, AUTH)
      .then((answer) => answer.data),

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
   * Put a lecturer on a course — S8.15 card 4. Needs `programmes.manage`.
   *
   * KEYED BY THE OFFERING, not the course. An assignment is to a course AS
   * TAUGHT THIS SEMESTER — `course_offering_lecturers.offering_id` is the FK,
   * and the same course next semester is a different offering with its own
   * staff. The ladder hands each course its `offeringId`, and that is NULL for
   * a course nobody is teaching this semester, which the surface has to refuse
   * before calling this because there is nothing to assign to.
   *
   * THE PROGRAMME IS IN THE PATH AND IS NOT AN ARGUMENT THE SERVER READS. It
   * is the screen the control was pressed on, and the console's audit row
   * carries it so the trail says which programme the operator was editing.
   *
   * NO `role` IS SENT: the drawn control offers none, so the server's
   * 'primary' default stands.
   */
  assignLecturer: (
    tenantId: number,
    programmeId: number,
    offeringId: number,
    lecturerId: number
  ): Promise<{ id: number; offeringId: number; lecturerId: number }> =>
    apiClient
      .post<
        { data: { id: number; offeringId: number; lecturerId: number } },
        { lecturerId: number }
      >(`${one(tenantId, programmeId)}/offerings/${offeringId}/lecturers`, { lecturerId }, AUTH)
      .then((answer) => answer.data),

  /** Take a lecturer off a course. Answers 204. Needs `programmes.manage`. */
  unassignLecturer: (
    tenantId: number,
    programmeId: number,
    offeringId: number,
    lecturerId: number
  ): Promise<void> =>
    apiClient.delete<void>(
      `${one(tenantId, programmeId)}/offerings/${offeringId}/lecturers/${lecturerId}`,
      AUTH
    ),

  /**
   * NAME THIS PROGRAMME'S RUNGS — B160 §6's Levels row. Needs
   * `programmes.manage`.
   *
   * PUT, because the body is the WHOLE ladder: §6 draws one name box per year
   * and saving replaces the set. The server honours a named ladder only at
   * exactly the duration's length, so there is no partial send to make.
   *
   * THE NAMES GO UNVALIDATED FROM HERE, deliberately. "Each level needs a
   * name." and "Level names must be different." are B161 §2's sentences and
   * the server owns them — it has to, because the artisan command shares them.
   * A copy here would be a second place for a drawn refusal to drift, and the
   * client would refuse before the server could say which rung.
   */
  nameLevels: (
    tenantId: number,
    programmeId: number,
    names: readonly string[]
  ): Promise<ProgrammeLevel[]> =>
    apiClient
      .put<
        { data: ProgrammeLevel[] },
        { names: readonly string[] }
      >(`${one(tenantId, programmeId)}/levels`, { names }, AUTH)
      .then((answer) => answer.data),

  /**
   * Reset to the school's default ladder. Needs `programmes.manage`.
   *
   * DELETE, because B161 §2 makes reset a REMOVAL: it "deletes this
   * programme's `program_levels` rows, reverting to the duration derivation.
   * It is NOT an explicit write." The rows it answers with are what the
   * programme derives afterwards.
   */
  resetLevels: (
    tenantId: number,
    programmeId: number
  ): Promise<ProgrammeLevel[]> =>
    apiClient
      .delete<{
        data: ProgrammeLevel[]
      }>(`${one(tenantId, programmeId)}/levels`, AUTH)
      .then((answer) => answer.data),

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
  /**
   * The two card reads get their OWN keys rather than riding the detail's.
   *
   * A status move changes the history and leaves the ladder alone; adding a
   * course changes the ladder and leaves the record alone. Keying them
   * together would make every write refetch both, and keying them under
   * `detail` would make the detail's own refetch drag two more requests with
   * it. They still sit under `all`, so a blanket invalidation reaches them.
   */
  history: (tenantId: number, programmeId: number) =>
    [...platformProgrammeKeys.all, "history", tenantId, programmeId] as const,
  ladder: (tenantId: number, programmeId: number) =>
    [...platformProgrammeKeys.all, "ladder", tenantId, programmeId] as const,

  /**
   * The departments list is the SCHOOL's, so its key carries no programme.
   * Keying it per programme would refetch the same rows for every card an
   * operator opened.
   */
  departments: (tenantId: number) =>
    [...platformProgrammeKeys.all, "departments", tenantId] as const,
}
