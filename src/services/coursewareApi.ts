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
  lesson: (lessonId: number) => ({
    queryKey: ["courseware", "lesson", lessonId] as const,
    queryFn: () => coursewareApi.lesson(lessonId),
  }),
}
