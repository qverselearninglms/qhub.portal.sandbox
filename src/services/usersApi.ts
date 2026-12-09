import apiClient, {
  createApiMutationOptions,
  createApiQueryOptions,
} from "@/lib/clients/apiClient"
import type { QueryClient } from "@tanstack/react-query"
import type {
  User,
  Student,
  Tutor,
  Staff,
  UserStats,
  UserQueryFilters,
  StudentQueryFilters,
  CreateTutorPayload,
  CreateStaffPayload,
  UpdateStudentPayload,
  UpdateTutorPayload,
  UpdateStaffPayload,
  CourseOffering,
  TutorCourseAssignment,
  AssignCoursePayload,
  UnassignCoursePayload,
  EligibleRole,
  LecturerAccountStatus,
} from "@/types/users"
import type {
  ApiListResponse,
  ApiSingleResponse,
  ApiPaginatedResponse,
} from "@/types/school"
import type { BackendStudentProfile } from "@/lib/auth/backendAuth"

// Real backend contract per bruno/user/*.bru and sandbox/user/user_README.md (source of
// truth — see CONVENTIONS.md §13). The backend uses camelCase field names throughout
// (firstName, isActive, departmentId, ...) while this module's existing frontend types
// stay snake_case to avoid touching every consuming component — each function below maps
// the real response onto those types. Two things are NOT confirmed by an example response
// body anywhere in bruno/the README (only request bodies and prose are documented for
// Students/Lecturers/Staff) and are inferred from schema.prisma's relation names instead:
//   1. Whether GET responses nest relations (department/program/currentLevel/faculty) or
//      just return raw FK ids — every mapper below reads relation fields defensively with
//      `??` fallbacks so a missing nested object shows "—" rather than throwing.
//   2. Whether `GET /users` list items include a `roles` array — the README's own example
//      response for this endpoint does NOT show one, so it's defaulted to `[]` here.
// Both are worth a live check against the real API; see MISSING_BACKEND_APIS.md.
const AUTH = { access_token: true } as const

// ── wire shapes (camelCase, as documented) ──

interface WireUserRef {
  id: number
  email: string
  username: string
  firstName: string | null
  middleName: string | null
  lastName: string | null
  phoneNumber: string | null
  avatar: string | null
  isActive: boolean
  // UserSummaryResource — the resource behind every nested `user` — has always
  // sent this. The wire type simply did not declare it, so nested callers
  // could not read a field that was already arriving.
  lastLoginAt: string | null
}

interface WireUser extends WireUserRef {
  isVerified: boolean
  createdAt: string
  updatedAt?: string
  roles?: { id: number; name: string; slug: string }[]
}

interface WireRelationRef {
  id: number
  name: string
}

interface WireStudent {
  id: number
  userId: number
  matricNumber: string
  programId: number
  currentLevelId: number
  entryMode: Student["entry_mode"]
  modeOfStudy: Student["mode_of_study"]
  admissionDate: string
  graduationDate: string | null
  status: Student["status"]
  /**
   * B175 §1. `status` is still ACTIVE for these students — the extra year is
   * carried beside it, never inside it.
   */
  extraYearN?: number | null
  extraYearLabel?: string | null
  extraYearReason?: string | null
  extraYearSetBy?: string | null
  extraYearSetAt?: string | null
  /** B175, non-blocking. Served for every student; `[]`/null for most. */
  owedCourseCodes?: string[] | null
  owedCoursesLabel?: string | null
  currentCGPA: number | string | null
  dateOfBirth: string
  gender: Student["gender"]
  nationality: string
  stateOfOrigin: string
  lgaOfOrigin: string
  permanentAddress: string
  contactAddress: string
  guardianName: string
  guardianPhone: string
  guardianEmail: string | null
  passportPhoto: string | null
  createdAt: string
  updatedAt: string
  user: WireUserRef
  /**
   * `category` is Program::CATEGORIES — the closed vocabulary — and is what
   * B126 §8's TA chip branches on. Optional because the API serves the
   * relation only when it is loaded.
   */
  program?: WireRelationRef & {
    category?: string | null
    department?: WireRelationRef & { faculty?: WireRelationRef }
  }
  /** B126 §8. Served for every student; the SURFACE decides who sees a chip. */
  isTeachingAssistant?: boolean
  currentLevel?: WireRelationRef & { numericValue: number }
}

interface WireStaffProfile {
  id: number
  userId: number
  staffNumber: string
  departmentId: number | null
  designation: string
  officeLocation: string | null
  officePhone: string | null
  createdAt: string
  updatedAt: string
  user: WireUserRef
  department?: WireRelationRef & { faculty?: WireRelationRef }
}

interface WireLecturer extends WireStaffProfile {
  specialization: string | null
  qualifications: string | null
  researchAreas: string | null
  bio: string | null
  // LecturerResource sends this on every lecturer payload — the list, the
  // detail, and all three invitation endpoints. Optional here rather than
  // required because a deployment running an API older than the invitations
  // release answers without it, and a missing field must read as "no
  // invitation state known", not crash the list.
  accountStatus?: LecturerAccountStatus | null
  // The invitation's own dates and inviter. Carried on the wire type because
  // the API sends them; nothing is drawn for any of them, so nothing maps
  // them onto `Tutor` (design gap).
  invitation?: {
    status: string
    expiresAt: string | null
    invitedAt: string | null
    invitedByName: string | null
    lastSentAt: string | null
  } | null
}

interface WireStaff extends WireStaffProfile {
  jobTitle: string
}

/**
 * What the invite and resend endpoints answer: the lecturer row, and whether
 * the invitation email was accepted for sending.
 *
 * `invitationSent` sits beside `data` rather than inside it because it is not
 * a fact about the lecturer — it is what happened to one message, once.
 */
interface WireInvitationResponse {
  data: WireLecturer
  invitationSent: boolean
}

/**
 * The drawn invite modal's submit body (InviteLecturerRequest::rules).
 *
 * `firstName`/`lastName` are the editable halves of the name (bundle 67 ruling
 * 42). Each one overrides its half of the API's own split of `fullName`
 * (UserModuleService::splitName), which is why the typed name still goes too.
 */
export type InviteLecturerPayload = {
  fullName: string
  firstName: string
  lastName: string
  email: string
  staffNumber: string
  designation: string
  departmentId: number
}

export type LecturerInvitationResponse = {
  data: Tutor
  invitationSent: boolean
}

// ── The registry's roll import ──────────────
//
// D2: the REGISTRY owns student onboarding, and this is its own path into it —
// the same parser, the same run record and the same rules the console's
// assisted import runs on a school's behalf. The shapes below are
// RollImportController's payload() and preview() as they are written, which is
// why they carry the console's names: one contract, read by two surfaces.

/** A column the school's sheet carries, and what the parser made of it. */
export type RollMappingRow = {
  /** The header as the school wrote it — "Mat. No", "Surname + Other names". */
  theirs: string
  /** The field it was mapped onto, in the label the preview prints. */
  ours: string | null
  field: string | null
  note: string
  matched: boolean
}

/**
 * What the sheet says about itself, before anything is written.
 *
 * `alreadyOnRoll` is null when the sheet carries no matric column at all: the
 * question was not answered rather than answered with none, and an unmeasured
 * stat prints "—".
 */
export type RollPreview = {
  file: { name: string; columnsMatched: number; columnsUnmatched: number }
  stats: {
    rowsInSheet: number
    lookValid: number
    willBeChecked: number
    alreadyOnRoll: number | null
  }
  mapping: RollMappingRow[]
  fields: { field: string; label: string; required: boolean }[]
  /** The fields a sample row's cells are in, in order. */
  sampleColumns: string[]
  sample: (string | null)[][]
}

/** A row the import would not take, and whose move it is to fix it. */
export type RollRejectedRow = {
  /** "Row 41" — the number the registrar sees in their own spreadsheet. */
  row: string
  rowNumber: number
  reason: string
  fix: string
  /** REGISTRY or QHUB. */
  owner: string
}

/**
 * One import run, from QUEUED to its result.
 *
 * `progress.percent` is null until the worker has opened the sheet — a bar
 * cannot be drawn from a fraction with no denominator, and 0% would claim a
 * measurement of no progress rather than no measurement. `rejectedRows` null
 * is "there is no grid to show", which the recent-runs list always is.
 */
export type RollRun = {
  ref: string
  status: string
  source: string
  file: { name: string }
  startedAt: string | null
  finishedAt: string | null
  progress: { rowsProcessed: number; percent: number | null }
  stats: {
    rowsInSheet: number
    accepted: number
    rejected: number
    rowsUpdated: number
  }
  failure: { code: string; context: Record<string, unknown> | null } | null
  rejectedRows?: RollRejectedRow[] | null
}

/**
 * How long a roll upload is given.
 *
 * The client's ten seconds is a page's budget, not a file's: a real roll is
 * megabytes leaving a registry office over somebody's office connection, and
 * the API's own ceiling on it is 10 MB. The console's assisted import carries
 * the same two minutes for the same reason.
 */
const ROLL_UPLOAD_TIMEOUT = 120_000

// Contract this frontend requires from `GET /courses/offerings` (base shape) and its
// proposed `lecturerId` filter extension — see MISSING_BACKEND_APIS.md §"Course Offering
// — lecturerId filter" for the full spec handed to the backend team.
interface WireCourseOffering {
  id: number
  courseId: number
  course: { code: string; title: string; creditUnits: number }
  academicSessionId: number
  session: { name: string }
  semesterId: number
  semester: { name: string }
  maxCapacity: number | null
  status: CourseOffering["status"]
  role?: TutorCourseAssignment["role"]
  assignedAt?: string
}

const mapCourseOffering = (o: WireCourseOffering): CourseOffering => ({
  id: o.id,
  course_id: o.courseId,
  course_code: o.course.code,
  course_title: o.course.title,
  credit_units: o.course.creditUnits,
  semester_name: o.semester.name,
  session_name: o.session.name,
  status: o.status,
})

// ── mappers: wire (camelCase) → frontend (snake_case) ──

const mapUserRef = (u: WireUserRef): Student["user"] => ({
  id: u.id,
  email: u.email,
  username: u.username,
  first_name: u.firstName,
  middle_name: u.middleName,
  last_name: u.lastName,
  phone_number: u.phoneNumber,
  avatar: u.avatar,
  is_active: u.isActive,
  last_login_at: u.lastLoginAt ?? null,
})

const mapUser = (u: WireUser): User => ({
  id: u.id,
  email: u.email,
  username: u.username,
  first_name: u.firstName,
  middle_name: u.middleName,
  last_name: u.lastName,
  phone_number: u.phoneNumber,
  avatar: u.avatar,
  is_active: u.isActive,
  is_verified: u.isVerified,
  last_login_at: u.lastLoginAt,
  created_at: u.createdAt,
  updated_at: u.updatedAt ?? u.createdAt,
  roles: u.roles ?? [],
})

const mapStudent = (s: WireStudent): Student => ({
  id: s.id,
  user_id: s.userId,
  matric_number: s.matricNumber,
  program_id: s.programId,
  program_name: s.program?.name ?? "—",
  /*
   * B126 §8's TA chip is shown "only when the programme type is
   * POSTGRADUATE", and `degreeType` cannot answer that — it is free text and
   * the API's own seeders disagree about it ('BSC' in one, 'B.Sc' in another).
   * `category` is the closed vocabulary (Program::CATEGORIES).
   */
  program_category: s.program?.category ?? null,
  is_teaching_assistant: s.isTeachingAssistant ?? false,
  department_name: s.program?.department?.name ?? "—",
  faculty_name: s.program?.department?.faculty?.name ?? "—",
  current_level: s.currentLevel?.numericValue ?? 0,
  current_level_id: s.currentLevelId ?? s.currentLevel?.id ?? 0,
  entry_mode: s.entryMode,
  mode_of_study: s.modeOfStudy,
  admission_date: s.admissionDate,
  graduation_date: s.graduationDate,
  status: s.status,
  /*
   * B175 §1. `?? null` and not `?? 0`: the API's audience predicate is
   * `extra_year_n IS NOT NULL`, and a 0 here would put every student this
   * console draws into the extra-year treatment — warn pill, owed line and
   * all — the moment a response arrived without the field.
   */
  extra_year_n: s.extraYearN ?? null,
  extra_year_label: s.extraYearLabel ?? null,
  extra_year_reason: s.extraYearReason ?? null,
  extra_year_set_by: s.extraYearSetBy ?? null,
  extra_year_set_at: s.extraYearSetAt ?? null,
  owed_course_codes: s.owedCourseCodes ?? [],
  owed_courses_label: s.owedCoursesLabel ?? null,
  current_cgpa: s.currentCGPA != null ? Number(s.currentCGPA) : null,
  date_of_birth: s.dateOfBirth,
  gender: s.gender,
  nationality: s.nationality,
  state_of_origin: s.stateOfOrigin,
  lga_of_origin: s.lgaOfOrigin,
  permanent_address: s.permanentAddress,
  contact_address: s.contactAddress,
  guardian_name: s.guardianName,
  guardian_phone: s.guardianPhone,
  guardian_email: s.guardianEmail,
  passport_photo: s.passportPhoto,
  created_at: s.createdAt,
  updated_at: s.updatedAt,
  user: mapUserRef(s.user),
})

const mapTutor = (l: WireLecturer): Tutor => ({
  id: l.id,
  user_id: l.userId,
  staff_number: l.staffNumber,
  department_id: l.departmentId ?? 0,
  department_name: l.department?.name ?? "—",
  faculty_name: l.department?.faculty?.name ?? "—",
  designation: l.designation,
  specialization: l.specialization,
  office_location: l.officeLocation,
  office_phone: l.officePhone,
  qualifications: l.qualifications,
  research_areas: l.researchAreas,
  bio: l.bio,
  created_at: l.createdAt,
  updated_at: l.updatedAt,
  user: mapUserRef(l.user),
  // Read as sent, with no fallback onto `isActive`: a deactivated account
  // that has set a password is ACTIVE here and inactive elsewhere, and an
  // inactive account is not necessarily an invited one. Undefined (an older
  // API) becomes null, which the row renders exactly as it did before this
  // field existed.
  account_status: l.accountStatus ?? null,
})

const mapStaff = (s: WireStaff): Staff => ({
  id: s.id,
  user_id: s.userId,
  staff_number: s.staffNumber,
  department_id: s.departmentId,
  department_name: s.department?.name ?? null,
  designation: s.designation,
  job_title: s.jobTitle,
  office_location: s.officeLocation,
  office_phone: s.officePhone,
  created_at: s.createdAt,
  updated_at: s.updatedAt,
  user: mapUserRef(s.user),
})

// ── API implementations ─────────────────────

export const usersApi = {
  /* ── Users ── */
  async listUsers(filters?: UserQueryFilters): Promise<ApiListResponse<User>> {
    const res = await apiClient.get<ApiPaginatedResponse<WireUser>>("/users", {
      ...AUTH,
      params: {
        search: filters?.search,
        isActive: filters?.is_active,
        page: filters?.page,
        limit: filters?.limit ?? 100,
      },
    })
    return { data: res.data.map(mapUser), total: res.meta.total }
  },

  async getUserById(id: number): Promise<ApiSingleResponse<User>> {
    const raw = await apiClient.get<WireUser>(`/users/${id}`, AUTH)
    return { data: mapUser(raw) }
  },

  // No dedicated "toggle" endpoint — read current state then flip it via PATCH.
  async toggleUserActive(id: number): Promise<ApiSingleResponse<User>> {
    const current = await apiClient.get<WireUser>(`/users/${id}`, AUTH)
    const updated = await apiClient.patch<WireUser>(
      `/users/${id}`,
      { isActive: !current.isActive },
      AUTH
    )
    return { data: mapUser(updated) }
  },

  /* ── Students ── */
  // `facultyName`/`departmentName`/`level` are proposed params — see
  // MISSING_BACKEND_APIS.md §2.8. The confirmed real filter for level is
  // `currentLevelId` (a Level FK), not the numeric value itself; sending
  // `level` directly (100/200/...) alongside it is the ask, so Director's
  // filter bar (which only has the numeric value, not the Level id) works
  // without an extra lookup once the backend adds support. `currentLevelId`
  // is the one of the two the backend honours today (ListStudentsRequest), so
  // a caller holding the Level id — the portal roll's chips — sends that.
  async listStudents(
    filters?: StudentQueryFilters
  ): Promise<ApiListResponse<Student>> {
    const res = await apiClient.get<ApiPaginatedResponse<WireStudent>>(
      "/users/students",
      {
        ...AUTH,
        params: {
          search: filters?.search,
          status: filters?.status,
          programId: filters?.program_id,
          level: filters?.level,
          currentLevelId: filters?.current_level_id,
          facultyName: filters?.faculty_name,
          departmentName: filters?.department_name,
          page: filters?.page,
          limit: filters?.limit ?? 100,
        },
      }
    )
    return { data: res.data.map(mapStudent), total: res.meta.total }
  },

  async getStudentById(id: number): Promise<ApiSingleResponse<Student>> {
    const res = await apiClient.get<{ data: WireStudent }>(
      `/users/students/${id}`,
      AUTH
    )
    return { data: mapStudent(res.data) }
  },

  /**
   * The signed-in student's own record.
   *
   * It used to ask for `/users/students/me`, a route that was never built:
   * `routes/api/user.php` declares `/{student}` with `whereNumber`, so "me"
   * matched nothing and every caller 404'd whatever it did. The proposal it
   * was written against (MISSING_BACKEND_APIS.md §1.1) has been overtaken —
   * `GET /auth/me` now answers a `student` block (AuthController::me →
   * studentProfile), which carries the one thing that was missing: the id.
   *
   * So the id comes from the session and the record comes from the route that
   * does exist. Two calls rather than one, and worth it: /auth/me's block is a
   * home screen's summary (a level's name, a programme's name, week counts),
   * not the Student this returns, and the second read is self-scoped
   * server-side — StudentController::show takes `requireSelfOrPermission`, so
   * a student may read their own row and nobody else's.
   *
   * An account with no student record throws rather than answering with an
   * invented one: every consumer already degrades to `studentId: null` on a
   * failed request, which is the truth for a lecturer or an admin.
   *
   * The two reads answer different shapes and are typed that way. `/auth/me`
   * is flat — AuthController::me builds the body by hand, `student` at the top
   * level. `/users/students/{id}` is enveloped — StudentController::show ends
   * in BaseUserController::resourceResponse, `response()->json(['data' => …])`,
   * which LecturerStudentScopeTest pins as `data.matricNumber`. apiClient does
   * not unwrap (request() returns `response.data`, the raw body, and no
   * response interceptor touches it), so the caller must, or mapStudent maps
   * the wrapper and every field lands `undefined`.
   */
  async getMyStudent(): Promise<ApiSingleResponse<Student>> {
    const me = await apiClient.get<{
      student: BackendStudentProfile | null
    }>("/auth/me", AUTH)

    const id = me.student?.id

    if (typeof id !== "number") {
      throw new Error("This account has no student record.")
    }

    const res = await apiClient.get<{ data: WireStudent }>(
      `/users/students/${id}`,
      AUTH
    )
    return { data: mapStudent(res.data) }
  },

  async updateStudent(
    id: number,
    payload: UpdateStudentPayload
  ): Promise<ApiSingleResponse<Student>> {
    const res = await apiClient.patch<{ data: WireStudent }>(
      `/users/students/${id}`,
      {
        currentLevelId: payload.current_level_id,
        modeOfStudy: payload.mode_of_study,
        status: payload.status,
        contactAddress: payload.contact_address,
        phoneNumber: payload.phone_number,
      },
      AUTH
    )
    return { data: mapStudent(res.data), message: "Student updated" }
  },

  /* ── The roll import ── */

  /**
   * POST /users/students/roll/preview — the sheet, read and described.
   *
   * Writes nothing. It answers what the parser recognised, what it did not,
   * and what the sheet holds, which is what the preview card is titled after:
   * "Preview — nothing is written yet".
   */
  async previewRoll(file: File): Promise<RollPreview> {
    const form = new FormData()

    form.append("file", file)

    const res = await apiClient.post<{ data: RollPreview }, FormData>(
      "/users/students/roll/preview",
      form,
      { ...AUTH, timeout: ROLL_UPLOAD_TIMEOUT }
    )

    return res.data
  },

  /**
   * POST /users/students/roll/runs — the file, put on the queue.
   *
   * Answers 202 with the run rather than 200 with a result: nothing has been
   * imported when this returns, and the caller's next move is to read the run
   * back by its ref. That is what makes "this continues if you close this
   * window" true.
   *
   * No mapping travels with it. The endpoint validates and stores one, but
   * RunRollImport does not honour it yet (it logs a warning and uses the
   * automatic mapping), so a field the pipeline would ignore is not offered —
   * the same call the console's assisted import made for the same reason. The
   * unmatched-column picker ships with the parser argument, in one commit.
   */
  async startRollImport(file: File): Promise<RollRun> {
    const form = new FormData()

    form.append("file", file)

    const res = await apiClient.post<{ data: RollRun }, FormData>(
      "/users/students/roll/runs",
      form,
      { ...AUTH, timeout: ROLL_UPLOAD_TIMEOUT }
    )

    return res.data
  },

  /** GET /users/students/roll/runs/{ref} — one run, with its grid. */
  async getRollRun(ref: string): Promise<RollRun> {
    const res = await apiClient.get<{ data: RollRun }>(
      `/users/students/roll/runs/${ref}`,
      AUTH
    )

    return res.data
  },

  /**
   * GET /users/students/roll/runs — the most recent runs, newest first.
   *
   * How a tab finds a run it did not start. A ref held in a closed modal is
   * not a way back to it, and the browser that started the import may be gone
   * — so the roll asks which runs are still open when it opens. No grid comes
   * with these: it is unbounded, and the card that draws one reads its run by
   * ref anyway.
   */
  async listRollRuns(): Promise<RollRun[]> {
    const res = await apiClient.get<{ data: RollRun[] }>(
      "/users/students/roll/runs",
      AUTH
    )

    return res.data
  },

  /**
   * GET /users/students/roll/runs/{ref}/rejected-rows.csv — the drawn
   * "Download rejected rows (.csv)".
   *
   * Fetched rather than built from the rows in hand: the endpoint exists, it
   * writes the BOM Excel needs to read the reasons' curly quotes, and the
   * grid on screen is the one the card was given, which a truncation later
   * could make narrower than the file.
   */
  async rejectedRowsCsv(ref: string): Promise<Blob> {
    return apiClient.get<Blob>(
      `/users/students/roll/runs/${ref}/rejected-rows.csv`,
      { ...AUTH, responseType: "blob" }
    )
  },

  /* ── Tutors (Lecturers) ── */
  // `facultyName` is a proposed param (only `departmentId` is confirmed real
  // today) — see MISSING_BACKEND_APIS.md §2.8.
  async listTutors(
    filters?: UserQueryFilters
  ): Promise<ApiListResponse<Tutor>> {
    const res = await apiClient.get<ApiPaginatedResponse<WireLecturer>>(
      "/users/lecturers",
      {
        ...AUTH,
        params: {
          search: filters?.search,
          isActive: filters?.is_active,
          facultyName: filters?.faculty_name,
          departmentName: filters?.department_name,
          page: filters?.page,
          limit: filters?.limit ?? 100,
        },
      }
    )
    return { data: res.data.map(mapTutor), total: res.meta.total }
  },

  async getTutorById(id: number): Promise<ApiSingleResponse<Tutor>> {
    const raw = await apiClient.get<WireLecturer>(
      `/users/lecturers/${id}`,
      AUTH
    )
    return { data: mapTutor(raw) }
  },

  /**
   * Inviting somebody who has no account yet (POST
   * /users/lecturers/invitations).
   *
   * Distinct from createTutor, which turns an EXISTING account into a lecturer
   * and needs a `userId`. This one creates the account, and the account it
   * creates has no password at all — the invitee sets one from the emailed
   * link.
   *
   * 201 whether or not the mail went out: the account, the lecturer row and
   * the invitation all exist either way. `invitationSent: false` is the drawn
   * "Account created — the email failed" outcome, which is why the flag is
   * carried out of here rather than dropped.
   */
  async inviteLecturer(
    payload: InviteLecturerPayload
  ): Promise<LecturerInvitationResponse> {
    const res = await apiClient.post<WireInvitationResponse>(
      "/users/lecturers/invitations",
      payload,
      AUTH
    )
    return { data: mapTutor(res.data), invitationSent: res.invitationSent }
  },

  /**
   * Sending the invitation again (POST
   * /users/lecturers/{id}/invitation/resend). The previous link dies here and
   * a fresh seven-day one is issued. 409 INVITATION_NOT_PENDING once the
   * account has been set up.
   */
  async resendLecturerInvitation(
    lecturerId: number
  ): Promise<LecturerInvitationResponse> {
    const res = await apiClient.post<WireInvitationResponse>(
      `/users/lecturers/${lecturerId}/invitation/resend`,
      {},
      AUTH
    )
    return { data: mapTutor(res.data), invitationSent: res.invitationSent }
  },

  /**
   * Taking the invitation away (DELETE
   * /users/lecturers/{id}/invitation) — the row's Revoke.
   *
   * The link dies and the person stays: the lecturer row and the account are
   * left exactly as they are, which is why this answers the lecturer rather
   * than 204. The row comes back REVOKED and the list redraws from it.
   *
   * No `invitationSent` — nothing is mailed. 409 INVITATION_NOT_PENDING when
   * there is no open invitation left to revoke.
   */
  async revokeLecturerInvitation(
    lecturerId: number
  ): Promise<ApiSingleResponse<Tutor>> {
    const res = await apiClient.delete<{ data: WireLecturer }>(
      `/users/lecturers/${lecturerId}/invitation`,
      AUTH
    )
    return { data: mapTutor(res.data) }
  },

  async createTutor(
    payload: CreateTutorPayload
  ): Promise<ApiSingleResponse<Tutor>> {
    const raw = await apiClient.post<WireLecturer>(
      "/users/lecturers",
      {
        userId: payload.user_id,
        firstName: payload.first_name,
        middleName: payload.middle_name,
        lastName: payload.last_name,
        phoneNumber: payload.phone_number,
        staffNumber: payload.staff_number,
        departmentId: payload.department_id,
        designation: payload.designation,
        specialization: payload.specialization,
        officeLocation: payload.office_location,
        officePhone: payload.office_phone,
        dateOfBirth: payload.date_of_birth,
        gender: payload.gender,
        nationality: payload.nationality,
        stateOfOrigin: payload.state_of_origin,
        qualifications: payload.qualifications,
        researchAreas: payload.research_areas,
        bio: payload.bio,
      },
      AUTH
    )
    return { data: mapTutor(raw), message: "Tutor created" }
  },

  /**
   * Mark or unmark a postgraduate as a teaching assistant — B126 §8.
   *
   * A PUT because the chip sets a STATE rather than flipping one: two admins
   * pressing it at once should agree on the result, and a toggle would not.
   * The department is not sent — it is the student's programme's, already on
   * their row, and letting a caller name one would allow flagging somebody as
   * a TA of a department they are not in, which is exactly what
   * `QuestionModerators::grant()` then checks.
   */
  async setStudentTeachingAssistant(
    id: number,
    isTeachingAssistant: boolean
  ): Promise<void> {
    await apiClient.put(
      `/users/students/${id}/teaching-assistant`,
      { isTeachingAssistant },
      AUTH
    )
  },

  async updateTutor(
    id: number,
    payload: UpdateTutorPayload
  ): Promise<ApiSingleResponse<Tutor>> {
    const raw = await apiClient.patch<WireLecturer>(
      `/users/lecturers/${id}`,
      {
        designation: payload.designation,
        specialization: payload.specialization,
        officeLocation: payload.office_location,
        officePhone: payload.office_phone,
        qualifications: payload.qualifications,
        researchAreas: payload.research_areas,
        bio: payload.bio,
      },
      AUTH
    )
    return { data: mapTutor(raw), message: "Tutor updated" }
  },

  /* ── Staff ── */
  async listStaff(filters?: UserQueryFilters): Promise<ApiListResponse<Staff>> {
    const res = await apiClient.get<ApiPaginatedResponse<WireStaff>>(
      "/users/staff",
      {
        ...AUTH,
        params: {
          search: filters?.search,
          isActive: filters?.is_active,
          page: filters?.page,
          limit: filters?.limit ?? 100,
        },
      }
    )
    return { data: res.data.map(mapStaff), total: res.meta.total }
  },

  async getStaffById(id: number): Promise<ApiSingleResponse<Staff>> {
    const raw = await apiClient.get<WireStaff>(`/users/staff/${id}`, AUTH)
    return { data: mapStaff(raw) }
  },

  // `roleId` is sent defensively — user_README.md's CreateStaffDto doesn't list it (the
  // backend "assigns the appropriate staff role" on its own per that doc), but the create
  // form lets an admin pick one via the real `/auth/roles` list (see getStaffEligibleRoles
  // below) since the mock this replaces always required a role choice. Confirm with
  // backend whether `roleId` is honored or ignored — see MISSING_BACKEND_APIS.md.
  async createStaff(
    payload: CreateStaffPayload
  ): Promise<ApiSingleResponse<Staff>> {
    const raw = await apiClient.post<WireStaff>(
      "/users/staff",
      {
        userId: payload.user_id,
        firstName: payload.first_name,
        middleName: payload.middle_name,
        lastName: payload.last_name,
        phoneNumber: payload.phone_number,
        staffNumber: payload.staff_number,
        departmentId: payload.department_id,
        designation: payload.designation,
        jobTitle: payload.job_title,
        roleId: payload.role_id,
        officeLocation: payload.office_location,
        officePhone: payload.office_phone,
        dateOfBirth: payload.date_of_birth,
        gender: payload.gender,
        nationality: payload.nationality,
        stateOfOrigin: payload.state_of_origin,
      },
      AUTH
    )
    return { data: mapStaff(raw), message: "Staff created" }
  },

  async updateStaff(
    id: number,
    payload: UpdateStaffPayload
  ): Promise<ApiSingleResponse<Staff>> {
    const raw = await apiClient.patch<WireStaff>(
      `/users/staff/${id}`,
      {
        designation: payload.designation,
        jobTitle: payload.job_title,
        officeLocation: payload.office_location,
        officePhone: payload.office_phone,
      },
      AUTH
    )
    return { data: mapStaff(raw), message: "Staff updated" }
  },

  /* ── Course Offerings / Tutor Course Assignment ──
   * Assign/remove are real, existing endpoints (bruno/course "Offering Lecturer -
   * Assign/Remove"). Listing "which offerings is this tutor assigned to" is not — it's
   * a proposed `lecturerId` filter on the existing `GET /courses/offerings` endpoint,
   * specified in full in MISSING_BACKEND_APIS.md. Built against that spec now so the UI
   * is ready the moment the filter ships; until then these calls will 200 with an
   * unfiltered list (harmless — the panel just won't show only-this-tutor's courses) or
   * 4xx depending on how the backend currently handles an unrecognized query param. */
  async listCourseOfferings(): Promise<ApiListResponse<CourseOffering>> {
    const res = await apiClient.get<ApiListResponse<WireCourseOffering>>(
      "/courses/offerings",
      AUTH
    )
    return { data: res.data.map(mapCourseOffering), total: res.total }
  },

  async getTutorCourses(
    tutorId: number
  ): Promise<ApiListResponse<TutorCourseAssignment>> {
    const res = await apiClient.get<ApiListResponse<WireCourseOffering>>(
      "/courses/offerings",
      {
        ...AUTH,
        params: { lecturerId: tutorId },
      }
    )
    const assignments = res.data.map((o) => ({
      id: o.id,
      offering_id: o.id,
      tutor_id: tutorId,
      role: o.role ?? "primary",
      created_at: o.assignedAt ?? new Date().toISOString(),
      offering: mapCourseOffering(o),
    }))
    return { data: assignments, total: assignments.length }
  },

  async assignCourse(
    payload: AssignCoursePayload
  ): Promise<ApiSingleResponse<TutorCourseAssignment>> {
    await apiClient.post(
      `/courses/offerings/${payload.offering_id}/lecturers`,
      {
        lecturerId: payload.tutor_id,
        role: payload.role ?? "primary",
      },
      AUTH
    )
    const offering = await apiClient.get<{ data: WireCourseOffering }>(
      `/courses/offerings/${payload.offering_id}`,
      AUTH
    )
    return {
      data: {
        id: payload.offering_id,
        offering_id: payload.offering_id,
        tutor_id: payload.tutor_id,
        role: payload.role ?? "primary",
        created_at: new Date().toISOString(),
        offering: mapCourseOffering(offering.data),
      },
      message: "Course assigned",
    }
  },

  async unassignCourse(
    payload: UnassignCoursePayload
  ): Promise<ApiSingleResponse<null>> {
    await apiClient.delete(
      `/courses/offerings/${payload.offering_id}/lecturers/${payload.tutor_id}`,
      AUTH
    )
    return { data: null, message: "Course unassigned" }
  },

  /* ── Stats ──
   *
   * COMPOSED FROM THE FOUR REAL LIST READS, because GET /users/stats does not
   * exist. It is absent from all 1009 routes the API prints, and
   * `git log -S'users/stats' -- routes/` is empty: it was proposed in
   * MISSING_BACKEND_APIS.md and never built. (That file is cited by 17 other
   * places under src/ and is in no commit of this repo, so it cannot be
   * opened to check a claim — which is the other half of why this one went
   * unexamined for so long.) This method asked for it anyway,
   * so it 404d on every call, and the three surfaces behind it drew the
   * consequences rather than an error —
   *
   *   - /users (the user-management summary) drew a pie chart and a bar chart
   *     whose every series was `?? 0`, captioned "0 total users". Charts of
   *     figures nobody had counted.
   *   - the admin and manager landing dashboards degraded three tiles to
   *     "—" (they guard with `?? null`, correctly).
   *   - the director's overview took totalStudents and totalTutors as 0,
   *     which also silently zeroed the graduation rate computed from them.
   *
   * THIS IS NOT THE "DON'T FAKE IT" CONVENTION BEING BROKEN. The comment this
   * replaced invoked that convention to justify letting the call 404 rather
   * than computing a fallback, and the convention is right: the module does
   * not estimate, interpolate or sum a page of records and present the result
   * as an institution-wide figure. Nothing here does that. Each number below
   * is the server's own `meta.total` for that collection — the same
   * authoritative count /users/stats would have returned, asked for in four
   * requests instead of one. `limit: 1` because only the total is wanted.
   *
   * SETTLED ONE FIGURE AT A TIME, which is a permission requirement and not
   * tidiness. The reads sit behind three different permissions: `users.read`
   * for /users and /users/staff, `students.read` for /users/students,
   * `lecturers.read` for /users/lecturers. A role holding some and not others
   * is a real configuration, so a refusal on one figure must leave the other
   * four standing. Promise.all would turn one 403 into five nulls.
   *
   * `meta.total` is checked for being a number rather than trusted. A response
   * that arrives without `meta` would otherwise make the count `undefined`,
   * which is not null and would slip past a `?? 0` guard into arithmetic.
   */
  async getStats(): Promise<ApiSingleResponse<UserStats>> {
    const count = (url: string, params: Record<string, unknown> = {}) =>
      apiClient.get<ApiPaginatedResponse<unknown>>(url, {
        ...AUTH,
        params: { limit: 1, ...params },
      })

    const [allRes, activeRes, studentsRes, tutorsRes, staffRes] =
      await Promise.allSettled([
        count("/users"),
        count("/users", { isActive: true }),
        count("/users/students"),
        count("/users/lecturers"),
        count("/users/staff"),
      ])

    const total = (
      res: PromiseSettledResult<ApiPaginatedResponse<unknown>>
    ): number | null =>
      res.status === "fulfilled" && typeof res.value.meta?.total === "number"
        ? res.value.meta.total
        : null

    return {
      data: {
        total_users: total(allRes),
        active_users: total(activeRes),
        total_students: total(studentsRes),
        total_tutors: total(tutorsRes),
        total_staff: total(staffRes),
      },
    }
  },

  /* ── Eligible Roles (for staff creation) ──
   * Sourced from the real /auth/roles list, excluding roles assigned through their own
   * dedicated flow (student via admission, tutor via "Add Tutor" above). */
  async getStaffEligibleRoles(): Promise<ApiListResponse<EligibleRole>> {
    const res = await apiClient.get<
      ApiListResponse<{
        id: number
        name: string
        slug: string
        description: string | null
      }>
    >("/auth/roles", AUTH)
    const eligible = res.data.filter(
      (r) => r.slug !== "student" && r.slug !== "tutor"
    )
    return { data: eligible, total: eligible.length }
  },

  /* ── Bulk Import (super_admin/admin/hod) ──
   * Real endpoint, no UI built for it yet — see MISSING_BACKEND_APIS.md /
   * API_INTEGRATION_AUDIT.md ("worth flagging... as a sizeable available-but-unused
   * feature"). Wired here so the contract is ready when that UI is built. */
  async bulkImport(file: File): Promise<{
    data: {
      total: number
      succeeded: number
      failed: number
      results: Record<string, unknown>[]
    }
  }> {
    const form = new FormData()
    form.append("file", file)
    return apiClient.post("/users/bulk-import", form, {
      ...AUTH,
      headers: { "Content-Type": "multipart/form-data" },
    })
  },
}

// ── Query keys ──────────────────────────────

export const usersKeys = {
  all: ["users"] as const,
  list: (filters?: UserQueryFilters) =>
    [...usersKeys.all, "list", filters ?? {}] as const,
  detail: (id: number) => [...usersKeys.all, "detail", id] as const,
  stats: () => [...usersKeys.all, "stats"] as const,
  students: {
    all: [...["users"], "students"] as const,
    list: (filters?: StudentQueryFilters) =>
      [...usersKeys.students.all, "list", filters ?? {}] as const,
    // A lecturer's own roll — see usersQueryOptions.students.roll. Never the
    // same entry as `list`, which holds the institution's whole roll.
    mine: (filters?: StudentQueryFilters) =>
      [...usersKeys.students.all, "mine", filters ?? {}] as const,
    detail: (id: number) => [...usersKeys.students.all, "detail", id] as const,
    me: () => [...usersKeys.students.all, "me"] as const,
    // Under students.all on purpose: a rejection reason quotes a student's
    // address back, so forgetStudentRolls' sign-out sweep reaches these too.
    rollRuns: () => [...usersKeys.students.all, "roll", "runs"] as const,
    rollRun: (ref: string) =>
      [...usersKeys.students.all, "roll", "run", ref] as const,
  },
  tutors: {
    all: [...["users"], "tutors"] as const,
    list: (filters?: UserQueryFilters) =>
      [...usersKeys.tutors.all, "list", filters ?? {}] as const,
    detail: (id: number) => [...usersKeys.tutors.all, "detail", id] as const,
    courses: (id: number) => [...usersKeys.tutors.all, "courses", id] as const,
    me: () => [...usersKeys.tutors.all, "me"] as const,
  },
  staff: {
    all: [...["users"], "staff"] as const,
    list: (filters?: UserQueryFilters) =>
      [...usersKeys.staff.all, "list", filters ?? {}] as const,
    detail: (id: number) => [...usersKeys.staff.all, "detail", id] as const,
  },
  eligibleRoles: () => [...usersKeys.all, "eligible-roles"] as const,
}

// ── Query options ───────────────────────────

export const usersQueryOptions = {
  list: (filters?: UserQueryFilters) =>
    createApiQueryOptions({
      queryKey: usersKeys.list(filters),
      queryFn: () => usersApi.listUsers(filters),
    }),
  detail: (id: number) =>
    createApiQueryOptions({
      queryKey: usersKeys.detail(id),
      queryFn: () => usersApi.getUserById(id),
    }),
  stats: () =>
    createApiQueryOptions({
      queryKey: usersKeys.stats(),
      queryFn: () => usersApi.getStats(),
    }),
  students: {
    list: (filters?: StudentQueryFilters) =>
      createApiQueryOptions({
        queryKey: usersKeys.students.list(filters),
        queryFn: () => usersApi.listStudents(filters),
      }),
    /**
     * The roll a portal session reads: the admin shell's whole roll, or a
     * lecturer's "My students" — the students ENROLLED on the offerings they
     * teach (README: "LECTURER (scoped to own courses)").
     *
     * Both are GET /users/students with the same parameters. The lecturer's
     * bound is the server's: it is decided from who is asking, never from
     * anything in the query, so there is no parameter here that could widen
     * it, and none to leave off.
     *
     * What differs is the cache entry. The whole roll sits under `list`, and
     * the query client outlives a sign-out and a shell switch, with a
     * two-minute staleTime. Were the lecturer's read the same entry, "My
     * students" would draw the whole roll an admin shell fetched earlier in
     * the tab — without asking the server at all while that entry was fresh.
     */
    roll: (admin: boolean, filters?: StudentQueryFilters) =>
      createApiQueryOptions({
        queryKey: admin
          ? usersKeys.students.list(filters)
          : usersKeys.students.mine(filters),
        queryFn: () => usersApi.listStudents(filters),
      }),
    detail: (id: number) =>
      createApiQueryOptions({
        queryKey: usersKeys.students.detail(id),
        queryFn: () => usersApi.getStudentById(id),
      }),
    /** Runs still worth asking about when the roll opens. */
    rollRuns: () =>
      createApiQueryOptions({
        queryKey: usersKeys.students.rollRuns(),
        queryFn: () => usersApi.listRollRuns(),
      }),
    /**
     * One run, polled while it is open.
     *
     * The caller sets `refetchInterval` — how often a run is worth asking
     * about is the card's question, not the key's.
     */
    rollRun: (ref: string) =>
      createApiQueryOptions({
        queryKey: usersKeys.students.rollRun(ref),
        queryFn: () => usersApi.getRollRun(ref),
      }),
  },
  tutors: {
    list: (filters?: UserQueryFilters) =>
      createApiQueryOptions({
        queryKey: usersKeys.tutors.list(filters),
        queryFn: () => usersApi.listTutors(filters),
      }),
    detail: (id: number) =>
      createApiQueryOptions({
        queryKey: usersKeys.tutors.detail(id),
        queryFn: () => usersApi.getTutorById(id),
      }),
    courses: (id: number) =>
      createApiQueryOptions({
        queryKey: usersKeys.tutors.courses(id),
        queryFn: () => usersApi.getTutorCourses(id),
      }),
  },
  courseOfferings: () =>
    createApiQueryOptions({
      queryKey: [...usersKeys.all, "course-offerings"] as const,
      queryFn: () => usersApi.listCourseOfferings(),
    }),
  staff: {
    list: (filters?: UserQueryFilters) =>
      createApiQueryOptions({
        queryKey: usersKeys.staff.list(filters),
        queryFn: () => usersApi.listStaff(filters),
      }),
    detail: (id: number) =>
      createApiQueryOptions({
        queryKey: usersKeys.staff.detail(id),
        queryFn: () => usersApi.getStaffById(id),
      }),
  },
  staffEligibleRoles: () =>
    createApiQueryOptions({
      queryKey: usersKeys.eligibleRoles(),
      queryFn: () => usersApi.getStaffEligibleRoles(),
    }),
}

/**
 * Drop every student roll this tab holds, for a sign-out.
 *
 * The next person to sign in on the tab is somebody else, and a roll is what
 * the server let the last person read. Left in the cache, a lecturer signing
 * in after another lecturer would be drawn that lecturer's students — fresh
 * for two minutes, so not even refetched. Removed, the next roll is pending
 * until the server answers for whoever is asking now.
 */
export const forgetStudentRolls = (qc: QueryClient): void => {
  qc.removeQueries({ queryKey: usersKeys.students.all })
}

// ── Mutation options ────────────────────────

export const usersMutationOptions = {
  toggleActive: () =>
    createApiMutationOptions<ApiSingleResponse<User>, number>({
      mutationKey: [...usersKeys.all, "toggle-active"],
      mutationFn: (id) => usersApi.toggleUserActive(id),
    }),
  updateStudent: () =>
    createApiMutationOptions<
      ApiSingleResponse<Student>,
      { id: number; payload: UpdateStudentPayload }
    >({
      mutationKey: [...usersKeys.students.all, "update"],
      mutationFn: ({ id, payload }) => usersApi.updateStudent(id, payload),
    }),
  createTutor: () =>
    createApiMutationOptions<ApiSingleResponse<Tutor>, CreateTutorPayload>({
      mutationKey: [...usersKeys.tutors.all, "create"],
      mutationFn: (payload) => usersApi.createTutor(payload),
    }),
  inviteLecturer: () =>
    createApiMutationOptions<LecturerInvitationResponse, InviteLecturerPayload>(
      {
        mutationKey: [...usersKeys.tutors.all, "invite"],
        mutationFn: (payload) => usersApi.inviteLecturer(payload),
      }
    ),
  resendLecturerInvitation: () =>
    createApiMutationOptions<LecturerInvitationResponse, number>({
      mutationKey: [...usersKeys.tutors.all, "invite", "resend"],
      mutationFn: (lecturerId) => usersApi.resendLecturerInvitation(lecturerId),
    }),
  revokeLecturerInvitation: () =>
    createApiMutationOptions<ApiSingleResponse<Tutor>, number>({
      mutationKey: [...usersKeys.tutors.all, "invite", "revoke"],
      mutationFn: (lecturerId) => usersApi.revokeLecturerInvitation(lecturerId),
    }),
  updateTutor: () =>
    createApiMutationOptions<
      ApiSingleResponse<Tutor>,
      { id: number; payload: UpdateTutorPayload }
    >({
      mutationKey: [...usersKeys.tutors.all, "update"],
      mutationFn: ({ id, payload }) => usersApi.updateTutor(id, payload),
    }),
  assignCourse: () =>
    createApiMutationOptions<
      ApiSingleResponse<TutorCourseAssignment>,
      AssignCoursePayload
    >({
      mutationKey: [...usersKeys.tutors.all, "assign-course"],
      mutationFn: (payload) => usersApi.assignCourse(payload),
    }),
  unassignCourse: () =>
    createApiMutationOptions<ApiSingleResponse<null>, UnassignCoursePayload>({
      mutationKey: [...usersKeys.tutors.all, "unassign-course"],
      mutationFn: (payload) => usersApi.unassignCourse(payload),
    }),
  createStaff: () =>
    createApiMutationOptions<ApiSingleResponse<Staff>, CreateStaffPayload>({
      mutationKey: [...usersKeys.staff.all, "create"],
      mutationFn: (payload) => usersApi.createStaff(payload),
    }),
  updateStaff: () =>
    createApiMutationOptions<
      ApiSingleResponse<Staff>,
      { id: number; payload: UpdateStaffPayload }
    >({
      mutationKey: [...usersKeys.staff.all, "update"],
      mutationFn: ({ id, payload }) => usersApi.updateStaff(id, payload),
    }),
}
