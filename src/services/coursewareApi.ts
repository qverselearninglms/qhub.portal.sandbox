import apiClient from "@/lib/clients/apiClient"

/**
 * Course content — the modules a course is taught in, and the lessons in them.
 *
 * The hub read a fixture until now: three modules nobody authored, on a course
 * nobody was enrolled on. These endpoints are the storage that replaced it.
 *
 * Both sides are scoped by the SERVER to the signed-in user — a student to the
 * offerings they are enrolled on, a lecturer to the ones they teach — so the
 * offering id in a path can only narrow what somebody was already entitled to.
 */

const AUTH = { access_token: true } as const

const BASE = "/courseware"

/** One row in the module accordion. */
export type WireCoursewareItem = {
  id: number
  /** Lowercased to match the surface's own ContentKind. */
  kind: "video" | "audio" | "pdf" | "quiz" | "disc" | "text" | "live"
  title: string
  pageCount: number
  /**
   * The paper this row opens, or null on a row that owns its own pages.
   *
   * A row that said "quiz" and not WHICH opened whatever the runner had to
   * hand. The accordion is one ordered list that mixes lessons with papers,
   * so the row has to name its target.
   */
  assessmentId: number | null
  done: boolean
}

/**
 * The grouping a lesson with no module of its own sits in.
 *
 * One name for a null module id, used by the lecturer's table and by the
 * composer's last chip, rather than one invented on each surface.
 */
export const WHOLE_COURSE = "Whole course"

export type WireCoursewareModule = {
  /** Null on the "Whole course" grouping, which is no module. */
  id: number | null
  position: number
  title: string
  lessonCount: number
  completedCount: number
  /** Null where there is nothing to be a percentage of — never a zero. */
  percent: number | null
  items: WireCoursewareItem[]
}

export type WireCourseware = {
  modules: WireCoursewareModule[]
  percent: number | null
}

/**
 * What a page can say about the media it plays.
 *
 * Never a bare url: a row that has gone, or is still transcoding, or failed,
 * is a different page from one that plays, and the student is told which
 * rather than handed a player that does nothing.
 */
export type WireLessonMedia = {
  id: number
  status: "PROCESSING" | "READY" | "FAILED" | "GONE"
  title: string | null
  durationSeconds: number | null
}

export type WireLessonPage = {
  id: number
  position: number
  kind: WireCoursewareItem["kind"]
  label: string
  body: string | null
  media: WireLessonMedia | null
}

export type WireLesson = {
  id: number
  title: string
  kind: string
  moduleId: number | null
  pages: WireLessonPage[]
  done: boolean
}

/** How far through one offering a student is. */
export type WireCourseProgress = {
  percent: number | null
  completed: number
  of: number
}

/**
 * One lesson as its AUTHOR sees it — drafts included.
 *
 * The student's read (`WireCoursewareItem`) cannot carry a status, because
 * everything it can see is published. This one can, which is what "3
 * published" and "1 + 1 draft" are counted off.
 */
export type WireAuthoredLesson = {
  id: number
  moduleId: number | null
  position: number
  kind: string
  title: string
  status: "DRAFT" | "PUBLISHED"
  publishedAt: string | null
  assessmentId: number | null
  pageCount: number
}

export type WireAuthoredCourseware = {
  modules: { id: number; position: number; title: string }[]
  lessons: WireAuthoredLesson[]
}

/**
 * One page of a new lesson, as the composer hands it over.
 *
 * Exactly the four fields the endpoint validates (CoursewareController
 * storeLesson) — a fifth would be dropped silently, which is worse than
 * being refused.
 */
export type NewLessonBlock = {
  kind: string
  label: string
  /** TEXT only. A blank body is no body, so it goes as null. */
  body: string | null
  /** VIDEO/AUDIO/PDF only. */
  mediaItemId: number | null
}

export type WireCreatedModule = { id: number; title: string }

export type WireCreatedLesson = {
  id: number
  title: string
  status: "DRAFT"
  pageCount: number
}

export type WirePublishedLesson = {
  id: number
  status: "PUBLISHED"
  pageCount: number
}

/**
 * A composed lesson on its way to the course.
 *
 * `newModuleTitle` is set only where the lecturer added the module in the
 * composer: it does not exist yet, so it is written before the lesson that
 * names it. An existing one arrives as `moduleId`, and the whole-course
 * grouping as neither — it is no module, which is what null means here and
 * in the accordion the student reads.
 */
export type LessonToPublish = {
  offeringId: number
  moduleId: number | null
  newModuleTitle: string | null
  kind: string
  title: string
  blocks: NewLessonBlock[]
}

/**
 * A module this browser already wrote, remembered for the next attempt.
 *
 * Keyed by the course as well as the title, because the composer's course
 * chips can be switched while it is open: "Module 3" written onto CSC 201 is
 * not the "Module 3" a later attempt on CSC 305 would mean.
 */
export type MadeModule = {
  offeringId: number
  title: string
  id: number
}

/**
 * Which module a second attempt should name.
 *
 * The three calls are not a transaction, so a refusal at the lesson step
 * leaves a module already written on the course. The composer stays open with
 * the lecturer's typing in it — that is the point of showing the server's
 * words rather than closing — and the module chip it added is still marked
 * new. Sending the title again would write a SECOND module of that name (the
 * service has no uniqueness check), and the orphan is drawn to students,
 * because the student's read maps every module row whether or not it holds a
 * lesson. So a retry names the id that came back instead.
 *
 * Only for the same course and the same title: anything else is a different
 * module and has to be written.
 */
export function moduleToSend(
  input: Pick<LessonToPublish, "offeringId" | "moduleId" | "newModuleTitle">,
  made: MadeModule | null
): Pick<LessonToPublish, "moduleId" | "newModuleTitle"> {
  if (
    input.newModuleTitle !== null &&
    made !== null &&
    made.offeringId === input.offeringId &&
    made.title === input.newModuleTitle
  ) {
    return { moduleId: made.id, newModuleTitle: null }
  }

  return { moduleId: input.moduleId, newModuleTitle: input.newModuleTitle }
}

/**
 * The kind a lesson is recorded under: the one it leads with.
 *
 * `course_lessons.kind` is a single value and the student's accordion draws
 * the row's icon from it, so the honest answer is the first page the student
 * meets — not the layout card, which nothing stores.
 */
export function lessonKindOf(blocks: { kind: string }[]): string {
  return blocks[0]?.kind ?? "TEXT"
}

/**
 * A composed block on the wire.
 *
 * The label goes trimmed, as the title does — the gate is on a name with
 * something in it, and " " is not one. A body only TEXT collects goes as
 * null on every other kind, because the column is nullable and an empty
 * string is a page whose text is nothing rather than a page with no text.
 */
export function toNewLessonBlock(block: {
  kind: string
  label: string
  body: string
  mediaItemId: number | null
}): NewLessonBlock {
  return {
    kind: block.kind,
    label: block.label.trim(),
    body: block.body.trim() === "" ? null : block.body,
    mediaItemId: block.mediaItemId,
  }
}

export const coursewareApi = {
  forOffering: (offeringId: number) =>
    apiClient
      .get<{ data: WireCourseware }>(`${BASE}/offerings/${offeringId}`, AUTH)
      .then((r) => r.data),

  /**
   * Every enrolled course's ring in one call.
   *
   * Asking per course would be a round trip per ring on a screen that already
   * has the list.
   */
  progress: (semesterId?: number) =>
    apiClient
      .get<{
        data: Record<string, WireCourseProgress>
      }>(
        semesterId === undefined
          ? `${BASE}/progress`
          : `${BASE}/progress?semesterId=${encodeURIComponent(String(semesterId))}`,
        AUTH
      )
      .then((r) => r.data ?? {}),

  /**
   * What a lecturer has written on an offering they teach, drafts included.
   *
   * Scoped by the server to the teaching assignment, like every other read
   * here — the offering id can only narrow what they were already entitled to.
   */
  authored: (offeringId: number) =>
    apiClient
      .get<{
        data: WireAuthoredCourseware
      }>(`${BASE}/offerings/${offeringId}/authored`, AUTH)
      .then((r) => r.data),

  lesson: (lessonId: number) =>
    apiClient
      .get<{ data: WireLesson }>(`${BASE}/lessons/${lessonId}`, AUTH)
      .then((r) => r.data),

  /**
   * Mark it done. `pagesRead` is what the viewer showed.
   *
   * The server holds the page count and refuses a completion that has not
   * covered them, so the rule the surface states — every page must be read
   * before it counts complete — is the rule the record keeps.
   */
  complete: (lessonId: number, pagesRead: number) =>
    apiClient
      .post<{
        data: WireCourseProgress
      }>(`${BASE}/lessons/${lessonId}/complete`, { pagesRead }, AUTH)
      .then((r) => r.data),

  // --- Authoring ---------------------------------------------------------

  storeModule: (offeringId: number, title: string) =>
    apiClient
      .post<{
        data: WireCreatedModule
      }>(`${BASE}/offerings/${offeringId}/modules`, { title }, AUTH)
      .then((r) => r.data),

  /**
   * The lesson and its pages in one call, because the server writes them in
   * one transaction — a lesson with no pages is a row the viewer cannot draw.
   *
   * No `assessmentId` goes with it: a paper is linked at LESSON level, and
   * the service refuses one that arrives beside pages ("A row that opens a
   * paper carries no pages of its own"). The composer only ever stacks
   * pages, so the paper-opening row is a different act and not this one.
   */
  storeLesson: (
    offeringId: number,
    lesson: {
      moduleId: number | null
      kind: string
      title: string
      blocks: NewLessonBlock[]
    }
  ) =>
    apiClient
      .post<{
        data: WireCreatedLesson
      }>(`${BASE}/offerings/${offeringId}/lessons`, lesson, AUTH)
      .then((r) => r.data),

  /** Its own verb, like a paper's: the moment a draft reaches the cohort. */
  publishLesson: (lessonId: number) =>
    apiClient
      .post<{
        data: WirePublishedLesson
      }>(`${BASE}/lessons/${lessonId}/publish`, {}, AUTH)
      .then((r) => r.data),

  /**
   * Compose a lesson onto a course: module first where it is new, then the
   * lesson, then the publish.
   *
   * The order is the point, and it is the server's. A lesson cannot name a
   * module that does not exist yet (storeLesson refuses a module belonging to
   * another course, and a title is not an id), and publishing is a separate
   * verb gated on the pages having landed — doing it in one call would mean
   * re-implementing both gates in the browser, where they can be skipped.
   *
   * Not a transaction, because there is no transaction across three HTTP
   * calls. A failure part-way leaves a DRAFT holding the pages that did land
   * — visible in the list, and better than losing the lecturer's typing.
   *
   * A module written at the first step outlives the failure too, and that one
   * the caller has to remember: `onModuleCreated` fires the moment it lands,
   * so the next attempt can name its id through `moduleToSend` instead of
   * writing the course a second module of the same name.
   */
  publishDraft: async (
    input: LessonToPublish,
    onModuleCreated?: (id: number) => void
  ): Promise<WirePublishedLesson> => {
    let moduleId = input.moduleId

    if (input.newModuleTitle !== null) {
      const made = await coursewareApi.storeModule(
        input.offeringId,
        input.newModuleTitle
      )

      moduleId = made.id
      onModuleCreated?.(made.id)
    }

    const created = await coursewareApi.storeLesson(input.offeringId, {
      moduleId,
      kind: input.kind,
      title: input.title,
      blocks: input.blocks,
    })

    return await coursewareApi.publishLesson(created.id)
  },
}

export const coursewareQueryOptions = {
  forOffering: (offeringId: number) => ({
    queryKey: ["courseware", "offering", offeringId] as const,
    queryFn: () => coursewareApi.forOffering(offeringId),
  }),
  progress: (semesterId?: number) => ({
    queryKey: ["courseware", "progress", semesterId ?? "all"] as const,
    queryFn: () => coursewareApi.progress(semesterId),
  }),
  authored: (offeringId: number) => ({
    queryKey: ["courseware", "authored", offeringId] as const,
    queryFn: () => coursewareApi.authored(offeringId),
  }),
  lesson: (lessonId: number) => ({
    queryKey: ["courseware", "lesson", lessonId] as const,
    queryFn: () => coursewareApi.lesson(lessonId),
  }),
}
