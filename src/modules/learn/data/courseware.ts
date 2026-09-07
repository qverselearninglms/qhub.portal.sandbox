import type { LessonPage } from "@/modules/learn/components/LessonViewer"
import type { CourseModule, ModuleItem } from "@/modules/learn/types"
import type {
  WireCourseware,
  WireCoursewareItem,
  WireCoursewareModule,
  WireLesson,
  WireLessonPage,
} from "@/services/coursewareApi"

/**
 * Course content, as the accordion and the lesson viewer draw it.
 *
 * The fixture asserted "Module 1 — Foundations · 4 lessons · complete" for
 * every student in the estate. Every line below is now a count of rows that
 * exist, and where nothing has been counted the line is absent rather than
 * zeroed.
 */

/** "4 lessons · complete", "6 lessons · 3 done", "no lessons yet". */
export function moduleMeta(m: WireCoursewareModule): string {
  if (m.lessonCount === 0) return "no lessons yet"

  const lessons = `${m.lessonCount} ${m.lessonCount === 1 ? "lesson" : "lessons"}`

  if (m.completedCount === m.lessonCount) return `${lessons} · complete`

  return m.completedCount === 0
    ? lessons
    : `${lessons} · ${m.completedCount} done`
}

/**
 * "3 pages", or nothing at all for a lesson of one.
 *
 * The fixture's line said things nothing counts — "Video lesson · 58m",
 * "scored 16/20". A page count is what the row actually knows, and a
 * one-page lesson saying "1 page" is furniture.
 */
export function itemMeta(item: WireCoursewareItem): string {
  return item.pageCount > 1 ? `${item.pageCount} pages` : ""
}

export function toModuleItem(item: WireCoursewareItem): ModuleItem {
  return {
    id: item.id,
    assessmentId: item.assessmentId,
    kind: item.kind,
    title: item.title,
    meta: itemMeta(item),
    done: item.done,
    // No badge. DUE and LOCKED are real states the fixture drew, and nothing
    // records either — a lesson has no deadline of its own and no gate. They
    // return when something sets them.
  }
}

export function toCourseModule(m: WireCoursewareModule): CourseModule {
  return {
    // The number in the ring. Its own position, so a module the lecturer put
    // third reads "3" whatever order this list arrived in.
    n: String(m.position),
    title: m.title,
    meta: moduleMeta(m),
    // A module with no lessons has measured nothing. The accordion's ring
    // reads it as a number, so an empty module contributes a 0 there rather
    // than a claim — see the note on CourseModule.percent.
    percent: m.percent ?? 0,
    items: m.items.map(toModuleItem),
  }
}

export function toCourseModules(data: WireCourseware): CourseModule[] {
  return data.modules.map(toCourseModule)
}

/**
 * One page of a lesson.
 *
 * A page whose media is not playable says so IN THE BODY, because that is
 * where the student is looking. Silence would leave them staring at a player
 * that never starts.
 */
export function toLessonPage(page: WireLessonPage): LessonPage {
  return {
    kind: page.kind,
    label: page.label,
    body: [page.body ?? "", mediaNote(page)]
      .filter((p) => p !== "")
      .join("\n\n"),
  }
}

export function toLessonPages(lesson: WireLesson): LessonPage[] {
  return lesson.pages.map(toLessonPage)
}

/**
 * What to say about a page's media when it is not ready to play.
 *
 * Nothing at all when it is READY: the player is the statement. The three
 * other states are each a different thing to tell somebody, and none of them
 * is "this lesson is broken".
 */
export function mediaNote(page: WireLessonPage): string {
  if (page.media === null || page.media.status === "READY") return ""

  if (page.media.status === "PROCESSING") {
    return "This recording is still being processed — it will play here once it is ready."
  }

  if (page.media.status === "FAILED") {
    return "This recording could not be processed. Your lecturer has been told."
  }

  return "This recording is no longer available."
}
