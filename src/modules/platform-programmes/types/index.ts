/**
 * A school's programmes, as the console reads and writes them — S8.15's
 * transport for the API that shipped at S8.14b/c.
 *
 * ONE SHAPE WITH THE PORTAL. The server serialises a programme through a
 * single `ProgrammeSerializer`, deliberately, so that the console and the
 * institution's own portal cannot drift — there is a backend test comparing
 * the two payloads field by field. These types describe that one shape.
 */

/**
 * The four programme types, in the order the drawn select offers them
 * (`programmes.js:6` — `TYPES`).
 *
 * THE ORDER IS PART OF THE SPEC, so it lives here as a list rather than being
 * read off the label map's key order — an object's key order is an
 * implementation detail of however it was last edited, and a select whose
 * options reshuffle is a different screen.
 */
export const PROGRAMME_CATEGORIES = [
  "DEGREE",
  "POSTGRADUATE",
  "CERTIFICATE",
  // B160 §6's fourth category, for polytechnics. The position is the ruling:
  // "Degree · Postgraduate · Certificate · Diploma · Secondary school", and
  // the canvas agrees (`b160/programmes.js:6`).
  "DIPLOMA",
  "SECONDARY_SCHOOL",
] as const

export type ProgrammeCategory = (typeof PROGRAMME_CATEGORIES)[number]

/**
 * The five lifecycle states, in the order the chips are drawn — B107 ruling 11.
 *
 * DRAFT → APPROVED → OPEN ⇄ CLOSED → ARCHIVED.
 *
 * ===================================================================
 * THE WEB WIDENS BEFORE THE API DOES, AND THE ORDER IS NOT A PREFERENCE
 * ===================================================================
 * Reads on this surface are NOT validated: zod runs on the create, update and
 * move-status PAYLOADS only, while the reads unwrap and cast. So an API that
 * started answering ARCHIVED before this union knew the word would not fail a
 * parse — it would fall through every status branch and render an archived
 * programme as "Draft — only Qverse staff see it." with a "Reopen enrolment"
 * button the API then refuses with a 409.
 *
 * Widening here first is inert: ARCHIVED simply never arrives until the API
 * ships it. That asymmetry is why this is step 1.
 *
 * ARCHIVED IS NOT YET REACHABLE. No drawn control moves a programme into it —
 * the API has four statuses today, and the Archive and "Restore to closed"
 * buttons arrive with it.
 *
 * WHAT THIS BUYS, STATED ACCURATELY: every branch that KEYS ON A STATUS now
 * has an explicit ARCHIVED arm, so none of them falls through to another
 * status's answer. An earlier version of this comment claimed "every branch on
 * this union already has an arm for it", which was false — there are three
 * status-keyed chains in this module and the first pass found two. The third,
 * `statusSentence` in programme-history.ts, both dropped the archive event
 * from the trail AND reported a restore as a close, and was found by an
 * adversarial pass rather than by the compiler, because an if-chain with a
 * fallback is exhaustive as far as TypeScript is concerned.
 *
 * THAT IS THE STANDING HAZARD HERE: widening this union produces compile
 * errors only where a `Record<ProgrammeStatus, …>` demands every key. Every
 * if-chain stays green and quietly answers for the wrong status. The three are
 * `programmeStatusNote` and `programmeActions` (programme-detail.ts) and
 * `statusSentence` (programme-history.ts); a sixth status must visit all three.
 */
export const PROGRAMME_STATUSES = [
  "DRAFT",
  "APPROVED",
  "OPEN",
  "CLOSED",
  "ARCHIVED",
] as const

export type ProgrammeStatus = (typeof PROGRAMME_STATUSES)[number]

/**
 * A rung of the ladder a programme runs through.
 *
 * Derived from the programme's duration UNLESS it names its own ladder — a
 * polytechnic's ND and HND are both two years, so the derivation hands both the
 * same two rungs and one is always wrong. `program_levels` stores the override
 * and `Program::derivedLevels()` prefers it while its length matches the
 * duration, so this array can carry ND1/ND2 rather than 100L/200L.
 */
export type ProgrammeLevel = {
  id: number
  name: string
  numericValue: number
}

/**
 * What blocks a programme's approval, and what merely warns.
 *
 * CODES, NOT SENTENCES — the server's own choice, and the reason the drawn
 * issue lines live in the surface: a backend composing them would be a second
 * place the wording lives.
 */
export type ProgrammeApproval = {
  canApprove: boolean
  blocks: { code: string }[]
  warns: { code: string; count?: number }[]
}

export type Programme = {
  id: number
  name: string
  code: string
  status: ProgrammeStatus

  departmentId: number | null
  /** Null for a programme located by academic unit rather than department. */
  departmentName: string | null
  /** Null for the same reason, one hop further out. */
  facultyName: string | null

  /**
   * THE OTHER LOCATOR, AND THE ONE THE CONSOLE CAN ACTUALLY SET.
   *
   * NO_DEPARTMENT blocks an approval only when BOTH this and `departmentId`
   * are null — the check is widened, deliberately. Since there is no drawn
   * department picker anywhere (the record card has free text, which an FK
   * cannot take), this is the field that clears the block, and leaving it out
   * of the write payload would let the console create programmes it could
   * never approve.
   */
  academicUnitId: number | null

  degreeType: string
  programCategory: string
  durationYears: number
  isCohortBased: boolean

  /** The drawn "Mode": how intensely the programme is studied. */
  studyMode: string
  /** A different axis — the calendar, which gates sandwich accreditation. */
  deliveryMode: string
  accreditationStatus: string

  /** Null is "no ceiling"; 0 is "admitting nobody". They are not the same. */
  intakeCapacity: number | null
  /** The school's active session, derived rather than stored. */
  intakeSessionName: string | null

  /** Empty for a cohort programme, which has no ladder by design. */
  levels: ProgrammeLevel[]

  coordinatorUserId: number | null
  /** Null both for "not assigned" and for an id whose account is gone. */
  coordinatorName: string | null

  minCreditUnits: number
  description: string | null
  admissionRequirements: string | null
  isActive: boolean

  canOpenAdmission: boolean
  admissionBlockReason: string | null

  /** Set elsewhere — the console reads them so a round-trip does not drop them. */
  gradingSchemeId: number | null
  certificateTemplateId: number | null

  /** Only on a detail read: the list omits it, at four queries a row. */
  approval?: ProgrammeApproval

  createdAt: string | null
  updatedAt: string | null
}

/** The index's envelope, counts and all. */
export type ProgrammeListing = {
  programmes: Programme[]
  total: number
  /** Every status present, including the ones at zero. */
  byStatus: Record<ProgrammeStatus, number>
}

export type CreateProgrammePayload = {
  name: string
  code: string
  degreeType: string
  durationYears: number
  minCreditUnits: number
  departmentId?: number | null
  academicUnitId?: number | null
  programCategory?: string
  studyMode?: string
  deliveryMode?: string
  intakeCapacity?: number | null
  coordinatorUserId?: number | null
  isCohortBased?: boolean
}

export type UpdateProgrammePayload = Partial<CreateProgrammePayload>

/**
 * A lecturer on one course, as the ladder reports them — S8.12.
 *
 * `lecturerId` AND NOT `id`, which is the server's own naming: the row is an
 * assignment, and the id that matters to a surface is the person's.
 */
export type ProgrammeCourseLecturer = {
  lecturerId: number
  name: string
  designation: string | null
  role: string | null
  facultyName: string | null
  /** Teaching into a programme outside their own faculty. */
  isCrossFaculty: boolean
}

/**
 * One course on a programme.
 *
 * `id` IS THE PIVOT ROW, `courseId` IS THE COURSE. Both travel because the
 * two are different handles — one addresses the programme's link to the
 * course, the other the course itself, and a surface that conflated them
 * would delete the wrong thing. (The same confusion shipped once already:
 * "send the course's id, not the mapping's", a4f1aac.)
 */
export type ProgrammeCourse = {
  id: number
  courseId: number
  code: string
  title: string
  creditUnits: number
  curriculumSemester: number | null
  isRequired: boolean
  levelId: number
  levelName: string | null
  /** How many OTHER programmes also carry this course — S8.11c's refusal. */
  otherProgrammeCount: number
  /** Null when the course is not offered this semester. */
  offeringId: number | null
  lecturers: ProgrammeCourseLecturer[]
  hasNoLecturer: boolean
}

/** A rung with what it holds. `courseCount` travels even at zero. */
export type ProgrammeLadderLevel = {
  id: number
  name: string
  numericValue: number
  courseCount: number
  courses: ProgrammeCourse[]
}

/**
 * The drawn "Courses & lecturers" card's read — S8.11a, reachable from the
 * console since S8.15.
 *
 * ONE ENTRY PER LEVEL INCLUDING THE EMPTY ONES, which is the whole reason
 * this exists rather than the flat course read: a level holding nothing
 * appears in no row of `GET /courses/programs/{programId}`, and the drawn chip
 * row is one chip per level the programme runs through.
 *
 * `levels` IS EMPTY FOR A COHORT PROGRAMME by construction, and that case has
 * no drawn state — recorded as a Design gap in `DESIGN_QUERY_programmes.md`
 * Part 3 rather than invented here.
 *
 * THE THREE FIGURES ARE COUNTED OVER THE WHOLE PROGRAMME, not the selected
 * level, and they include courses off the ladder — so the summary does not
 * change as an operator clicks between level chips.
 */
export type ProgrammeCourseLadder = {
  usesLevels: boolean
  courseCount: number
  unitTotal: number
  withoutLecturerCount: number
  levels: ProgrammeLadderLevel[]
  /** Courses whose level is not a rung this programme runs through. */
  coursesOutsideTheLadder: ProgrammeCourse[]
}

/**
 * One row of a programme's change log, as the API answers it — S8.10.
 *
 * DECLARED HERE RATHER THAN BESIDE ITS SENTENCES, because the service has to
 * name it too and a service importing a type out of a component folder is the
 * layering backwards. `programme-history.ts` re-exports it.
 */
export type ProgrammeLogRow = {
  id: number
  action: string
  /** Null when the actor's account is gone — the row outlives the person. */
  byName: string | null
  at: string | null
  oldValues: Record<string, unknown> | null
  newValues: Record<string, unknown> | null
  /** Null for rows written before the slice that added it. */
  labels: Record<string, unknown> | null
}

/**
 * One of the school's departments, as the picker's options read them —
 * B107 ruling 1.
 *
 * EVERY DEPARTMENT ARRIVES, ACTIVE OR NOT. The ruling offers only the active
 * ones, but a programme already pointing at an inactive department keeps it
 * and draws it with an "· inactive" tail — and the programme payload cannot
 * say whether its own department is still active, since the serializer answers
 * `departmentName` and `facultyName` and no more. So the flag travels and the
 * filtering happens here.
 *
 * `facultyName` IS NEVER NULL IN PRACTICE, unlike a programme's: the column
 * `departments.faculty_id` is NOT NULL, so the join always resolves. Typed
 * nullable anyway because the API left-joins, and a type that promised more
 * than the query does would be the surface asserting the schema.
 */
export type ConsoleDepartment = {
  id: number
  name: string
  code: string | null
  facultyName: string | null
  isActive: boolean
}

/**
 * What the drawn add row sends — `Programmes.dc.html`'s code, title, units and
 * semester toggle, and nothing else.
 *
 * NO `levelId`. The row sits under the level chip the operator has selected,
 * so the level is the card's state and travels as a path segment; the API
 * refuses to take it from the body on purpose, or a client could file a course
 * at a level the card is not showing.
 *
 * `curriculumSemester` is optional because the toggle can be left alone and a
 * course with no semester is a legal course.
 */
export type AddCoursePayload = {
  code: string
  title: string
  creditUnits: number
  curriculumSemester?: number
}
