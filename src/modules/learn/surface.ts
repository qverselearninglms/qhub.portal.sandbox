import type { CourseTab } from "@/modules/learn/components/CourseHeader"
import type { LearnView } from "@/modules/learn/components/LearnShell"

/**
 * Whether the lessons surface is on screen — from either of its two doors.
 *
 * The canvas serves this surface from two places, and its own condition is a
 * disjunction: `view === "lessons" || (view === "course" && crsTab ===
 * "lessons")`. Bundle 30 applied that to the hub and left the two panels the
 * hub drills into on the narrower single-view test, so opening a module or a
 * lesson from a course reached through the sidebar rail unmounted the hub and
 * rendered nothing in its place — a blank panel with no way back.
 *
 * One predicate now, read by all three gates, because the three are mutually
 * exclusive views OF THE SAME SURFACE. Which of them shows is still decided by
 * `lesson` and `openModule` at each gate, where the null-checks also narrow
 * the types the panels are built from.
 */
export function onLessonsSurface(
  view: LearnView,
  courseTab: CourseTab
): boolean {
  return view === "lessons" || (view === "course" && courseTab === "lessons")
}
