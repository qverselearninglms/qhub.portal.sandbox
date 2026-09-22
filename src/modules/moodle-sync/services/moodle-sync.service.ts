import apiClient from "@/lib/clients/apiClient"
import { academicUnitsApi } from "@/services/academicStructureApi"
import type {
  CategorySyncResponse,
  CoursesBulkPushPayload,
  CourseSyncResponse,
  EnrollmentSyncResponse,
  PushCategoryDto,
  UserSyncQueryFilters,
  UserSyncResponse,
  UsersBulkPushPayload,
  AssessmentResponse,
  AssessmentFilter,
  PaginatedAssessments,
  AssessmentSyncResult,
  GradeResponse,
  CalendarEventResponse,
} from "../types"

// Real backend contract per bruno/moodle-sync/*.bru (the sole source of truth
// for this module — see CONVENTIONS.md §13). List/detail GETs are wrapped in a
// `{ data: ... }` envelope (confirmed by every List .bru's
// `res.body.data[0].id` post-response script); push/pull actions that return
// a single sync record respond with the raw object (confirmed by the Push
// .bru files reading `res.body.id` directly) — unwrapped here so callers
// keep receiving the plain shapes they already expect.
const BASE = "/moodle-sync"
const AUTH = { access_token: true } as const

// Raw wire shape for category-sync rows — the real backend only returns the
// mapping row itself (academicUnitId + Moodle-side fields); `unitName`/
// `unitTypeCode`/`parentId` on CategorySyncResponse are enriched client-side
// by joining against the AcademicUnit tree (mapCategorySync below), the same
// "Frontend Contract Additions" pattern the old entityType/entityId scheme
// used. See sandbox/schema-moodel-sync-refactor/api-v2.md §"Moodle Category
// Sync" and MISSING_BACKEND_APIS.md §2.16.
interface RawCategorySync {
  id: number
  academicUnitId: number
  moodleCategoryId: number | null
  moodleCategoryName: string | null
  parentMoodleCategoryId: number | null
  syncStatus: CategorySyncResponse["syncStatus"]
  syncDirection: CategorySyncResponse["syncDirection"]
  needsMapping: boolean
  syncError: string | null
  lastSyncAt: string | null
}

function mapCategorySync(
  raw: RawCategorySync,
  unitsById: Map<
    number,
    { name: string; typeCode: string; parentId: number | null }
  >
): CategorySyncResponse {
  const unit = unitsById.get(raw.academicUnitId)
  return {
    id: raw.id,
    academicUnitId: raw.academicUnitId,
    unitName: unit?.name ?? `Unit #${raw.academicUnitId}`,
    unitTypeCode: unit?.typeCode ?? "UNKNOWN",
    parentId: unit?.parentId ?? null,
    moodleCategoryId: raw.moodleCategoryId,
    moodleCategoryName: raw.moodleCategoryName,
    parentMoodleCategoryId: raw.parentMoodleCategoryId,
    syncStatus: raw.syncStatus,
    syncDirection: raw.syncDirection,
    needsMapping: raw.needsMapping,
    syncError: raw.syncError,
    lastSyncAt: raw.lastSyncAt,
  }
}

async function buildUnitLookup(): Promise<
  Map<number, { name: string; typeCode: string; parentId: number | null }>
> {
  const res = await academicUnitsApi.list()
  return new Map(
    res.data.map((u) => [
      u.id,
      { name: u.name, typeCode: u.typeCode, parentId: u.parentId },
    ])
  )
}

export const moodleSyncService = {
  // ---------- Categories ----------

  async listCategories(): Promise<CategorySyncResponse[]> {
    const [res, unitsById] = await Promise.all([
      apiClient.get<{ data: RawCategorySync[] }>(`${BASE}/categories`, AUTH),
      buildUnitLookup(),
    ])
    return res.data.map((r) => mapCategorySync(r, unitsById))
  },

  // getCategoriesNeedingMapping and resolveCategoryMapping are retired.
  // They called GET /moodle-sync/categories/needs-mapping and POST
  // /moodle-sync/categories/{id}/resolve, the manual-mapping queue designed
  // in api-v2.md. routes/api/moodle_sync.php registers neither — its only
  // category routes are push, push-hierarchy/{facultyId}, pull, pull/{id},
  // the index, and GET/DELETE /{category} — so the queue never listed
  // anything and nothing it listed could be resolved. The panel and its
  // dialog are gone with them.

  async getCategory(id: number): Promise<CategorySyncResponse> {
    const [res, unitsById] = await Promise.all([
      apiClient.get<{ data: RawCategorySync }>(
        `${BASE}/categories/${id}`,
        AUTH
      ),
      buildUnitLookup(),
    ])
    return mapCategorySync(res.data, unitsById)
  },

  pushCategory: (dto: PushCategoryDto) =>
    apiClient.post<RawCategorySync>(`${BASE}/categories/push`, dto, AUTH),

  // pushSubtree — retired. It called POST /moodle-sync/categories/
  // push-subtree/{rootUnitId}, the any-AcademicUnit subtree push designed in
  // api-v2.md. routes/api/moodle_sync.php has no such route; the nearest
  // shipped thing is POST /categories/push-hierarchy/{facultyId}, which is
  // NOT an equivalent — it does Faculty::findOrFail($facultyId) and walks
  // Faculty → Departments → Programs, so it takes a Faculty id where the
  // tree passes an AcademicUnit id and it cannot root anywhere but a
  // faculty. Repointing would have posted one id space at another. The call
  // and the per-node "push subtree" button are gone instead.

  pullCategories: () =>
    apiClient.post<{
      matchedByIdnumber: number
      updated: number
      needsMapping: number
    }>(`${BASE}/categories/pull`, undefined, AUTH),

  pullCategory: (moodleCategoryId: number) =>
    apiClient.post<RawCategorySync>(
      `${BASE}/categories/pull/${moodleCategoryId}`,
      undefined,
      AUTH
    ),

  deleteCategoryMapping: (id: number) =>
    apiClient.delete<{ message: string }>(`${BASE}/categories/${id}`, AUTH),

  // ---------- Users ----------

  async listUsers(
    filters: UserSyncQueryFilters = {}
  ): Promise<UserSyncResponse[]> {
    const res = await apiClient.get<{ data: UserSyncResponse[] }>(
      `${BASE}/users`,
      { ...AUTH, params: filters as Record<string, unknown> }
    )
    return res.data
  },

  async getUserMapping(id: number): Promise<UserSyncResponse> {
    const res = await apiClient.get<{ data: UserSyncResponse }>(
      `${BASE}/users/${id}`,
      AUTH
    )
    return res.data
  },

  async getUserMappingByUserId(userId: number): Promise<UserSyncResponse> {
    const res = await apiClient.get<{ data: UserSyncResponse }>(
      `${BASE}/users/user/${userId}`,
      AUTH
    )
    return res.data
  },

  pushUser: (userId: number) =>
    apiClient.post<UserSyncResponse>(
      `${BASE}/users/push/${userId}`,
      undefined,
      AUTH
    ),

  pushUsersBulk: ({ userIds }: UsersBulkPushPayload) =>
    apiClient.post<{ pushed: number; skipped: number }>(
      `${BASE}/users/push-bulk`,
      { userIds },
      AUTH
    ),

  pullUsers: () =>
    apiClient.post<{ matched: number; created: number }>(
      `${BASE}/users/pull`,
      undefined,
      AUTH
    ),

  pullUser: (moodleUserId: number) =>
    apiClient.post<UserSyncResponse>(
      `${BASE}/users/pull/${moodleUserId}`,
      undefined,
      AUTH
    ),

  // ---------- Courses ----------

  async listCourses(): Promise<CourseSyncResponse[]> {
    const res = await apiClient.get<{ data: CourseSyncResponse[] }>(
      `${BASE}/courses`,
      AUTH
    )
    return res.data
  },

  async getCourse(id: number): Promise<CourseSyncResponse> {
    const res = await apiClient.get<{ data: CourseSyncResponse }>(
      `${BASE}/courses/${id}`,
      AUTH
    )
    return res.data
  },

  pushCourse: (courseOfferingId: number) =>
    apiClient.post<CourseSyncResponse>(
      `${BASE}/courses/push/${courseOfferingId}`,
      undefined,
      AUTH
    ),

  // Bruno's body field is `offeringIds`, not `courseOfferingIds` — translated
  // here so the frontend-facing payload type can keep its clearer name.
  pushCoursesBulk: ({ courseOfferingIds }: CoursesBulkPushPayload) =>
    apiClient.post<{ pushed: number }>(
      `${BASE}/courses/push-bulk`,
      { offeringIds: courseOfferingIds },
      AUTH
    ),

  pullCourses: () =>
    apiClient.post<{ pulled: number; created: number }>(
      `${BASE}/courses/pull`,
      undefined,
      AUTH
    ),

  pullCourse: (moodleCourseId: number) =>
    apiClient.post<CourseSyncResponse>(
      `${BASE}/courses/pull/${moodleCourseId}`,
      undefined,
      AUTH
    ),

  // ---------- Enrollments ----------

  async listEnrollments(
    filters: { status?: string } = {}
  ): Promise<EnrollmentSyncResponse[]> {
    const res = await apiClient.get<{ data: EnrollmentSyncResponse[] }>(
      `${BASE}/enrollments`,
      { ...AUTH, params: filters as Record<string, unknown> }
    )
    return res.data
  },

  async listEnrollmentErrors(): Promise<EnrollmentSyncResponse[]> {
    const res = await apiClient.get<{ data: EnrollmentSyncResponse[] }>(
      `${BASE}/enrollments/errors`,
      AUTH
    )
    return res.data
  },

  pushEnrollment: (enrollmentId: number) =>
    apiClient.post<EnrollmentSyncResponse>(
      `${BASE}/enrollments/push/${enrollmentId}`,
      undefined,
      AUTH
    ),

  pushAllEnrollments: () =>
    apiClient.post<{ pushed: number; failed: number }>(
      `${BASE}/enrollments/push-all`,
      undefined,
      AUTH
    ),

  pullEnrollments: (moodleCourseId: number) =>
    apiClient.post<{ pulled: number }>(
      `${BASE}/enrollments/pull/${moodleCourseId}`,
      undefined,
      AUTH
    ),

  // ---------- Assessments ----------
  // Bruno's query/path param is `offeringId` — the frontend keeps `courseId`
  // as the filter name for consistency with the rest of this module's hooks.
  //
  // listAssessments/listAssessmentsByCourse/listUpcomingAssessments/
  // pullAssessments/pullAllAssessments are the real, existing endpoints.
  // Everything below the "-- proposed --" marker does NOT exist yet under
  // /moodle-sync/assessments — this module previously had a duplicate,
  // fully-mock frontend surface wired to a separate real `/assessments/*`
  // route namespace; that duplicate has been retired in favour of
  // consolidating everything onto this one real module, and the gaps below
  // are the additions needed to fully replace it. See
  // MISSING_BACKEND_APIS.md for the full spec of each.

  listAssessments: (filters: { courseId?: number; type?: string } = {}) =>
    apiClient.get<{ data: AssessmentResponse[] }>(`${BASE}/assessments`, {
      ...AUTH,
      params: { offeringId: filters.courseId, type: filters.type },
    }),

  listAssessmentsByCourse: (courseOfferingId: number) =>
    apiClient.get<{ data: AssessmentResponse[] }>(
      `${BASE}/assessments/course/${courseOfferingId}`,
      AUTH
    ),

  listUpcomingAssessments: () =>
    apiClient.get<{ data: AssessmentResponse[] }>(
      `${BASE}/assessments/upcoming`,
      AUTH
    ),

  pullAssessments: (moodleCourseId: number) =>
    apiClient.post<{ pulled: number }>(
      `${BASE}/assessments/pull/${moodleCourseId}`,
      undefined,
      AUTH
    ),

  pullAllAssessments: () =>
    apiClient.post<{ pulled: number }>(
      `${BASE}/assessments/pull-all`,
      undefined,
      AUTH
    ),

  // -- the paginated read: the real list, with a synthesized envelope --

  async listAssessmentsPaginated(
    filters: Partial<AssessmentFilter> = {}
  ): Promise<PaginatedAssessments> {
    const res = await apiClient.get<{
      data: AssessmentResponse[]
      meta?: { total: number; page: number; limit: number }
    }>(`${BASE}/assessments`, {
      ...AUTH,
      params: {
        type: filters.type,
        offeringId: filters.courseOfferingId,
        isVisible: filters.isVisible,
        upcoming: filters.upcoming,
        page: filters.page,
        limit: filters.limit,
      },
    })
    // `meta`/pagination are proposed additions, not live yet — the real
    // endpoint today just returns `{data: [...]}` with no envelope, so
    // synthesize one rather than let callers crash on `res.meta.total`.
    return {
      data: res.data,
      meta: res.meta ?? {
        total: res.data.length,
        page: filters.page ?? 1,
        limit: filters.limit ?? res.data.length,
      },
    }
  },

  // "Retry" is just re-running the real pull for that course — no separate
  // retry endpoint is needed since pulls are upsert-based (idempotent).
  retryAssessmentSync(moodleCourseId: number): Promise<AssessmentSyncResult> {
    return apiClient.post<AssessmentSyncResult>(
      `${BASE}/assessments/pull/${moodleCourseId}`,
      undefined,
      AUTH
    )
  },

  // ── Retired: the six assessment calls with no route behind them ──────────
  //
  // routes/api/moodle_sync.php registers exactly five assessment routes —
  // GET /assessments, GET /assessments/course/{id}, GET /assessments/
  // upcoming, POST /assessments/pull-all and POST /assessments/pull/{id} —
  // and no {assessment} wildcard at all. These six called the rest of the
  // MISSING_BACKEND_APIS.md proposal and 404d on every institution:
  //
  //   getAssessment            GET    /moodle-sync/assessments/{id}
  //   getMyAssessments         GET    /moodle-sync/assessments/my
  //   getAssessmentSyncStatus  GET    /moodle-sync/assessments/sync-status
  //   updateAssessmentVisibility PATCH /moodle-sync/assessments/{id}/visibility
  //   deleteAssessmentMapping  DELETE /moodle-sync/assessments/{id}
  //   getCaPreview             GET    /moodle-sync/assessments/ca-preview/{id}
  //
  // None has an equivalent elsewhere, so they are removed with the controls
  // they served: the assessment detail view, the sync-status table and its
  // tile on the admin dashboard, the visibility toggle, and the "Pull CA
  // from Moodle" step of the bulk grade form. Applying CA scores still works
  // — that always went through the real POST /results/grades/bulk.

  // ---------- Grades (read-only) ----------

  listGrades: (filters: { courseId?: number; userId?: number } = {}) =>
    apiClient.get<{ data: GradeResponse[] }>(`${BASE}/grades`, {
      ...AUTH,
      params: { offeringId: filters.courseId, userId: filters.userId },
    }),

  listGradesByStudent: (userId: number) =>
    apiClient.get<{ data: GradeResponse[] }>(
      `${BASE}/grades/student/${userId}`,
      AUTH
    ),

  listGradesByCourse: (courseOfferingId: number) =>
    apiClient.get<{ data: GradeResponse[] }>(
      `${BASE}/grades/course/${courseOfferingId}`,
      AUTH
    ),

  getMyGrades: () =>
    apiClient.get<{ data: GradeResponse[] }>(`${BASE}/grades/my`, AUTH),

  pullGrades: (moodleCourseId: number) =>
    apiClient.post<{ pulled: number }>(
      `${BASE}/grades/pull/${moodleCourseId}`,
      undefined,
      AUTH
    ),

  pullAllGrades: () =>
    apiClient.post<{ pulled: number }>(
      `${BASE}/grades/pull-all`,
      undefined,
      AUTH
    ),

  // ---------- Calendar & Zoom (read-only) ----------

  listCalendarEvents: () =>
    apiClient.get<{ data: CalendarEventResponse[] }>(`${BASE}/calendar`, AUTH),

  listCalendarEventsByCourse: (courseOfferingId: number) =>
    apiClient.get<{ data: CalendarEventResponse[] }>(
      `${BASE}/calendar/course/${courseOfferingId}`,
      AUTH
    ),

  listUpcomingEvents: () =>
    apiClient.get<{ data: CalendarEventResponse[] }>(
      `${BASE}/calendar/upcoming`,
      AUTH
    ),

  async getCalendarEvent(id: number): Promise<CalendarEventResponse> {
    const res = await apiClient.get<{ data: CalendarEventResponse }>(
      `${BASE}/calendar/${id}`,
      AUTH
    )
    return res.data
  },

  pullCalendar: () =>
    apiClient.post<{ pulled: number }>(
      `${BASE}/calendar/pull`,
      undefined,
      AUTH
    ),

  pullCalendarForCourse: (moodleCourseId: number) =>
    apiClient.post<{ pulled: number }>(
      `${BASE}/calendar/pull/${moodleCourseId}`,
      undefined,
      AUTH
    ),
}
