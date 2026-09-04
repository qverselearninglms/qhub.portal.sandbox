/**
 * "Semester progress" on the home screen.
 *
 * Bundle 28 states the derivation on the tile itself: the mean of course
 * completion — the share of published lessons read, averaged across the
 * student's courses. It is deliberately not the calendar: a student six weeks
 * into a thirteen-week semester has not necessarily done 46% of the work.
 */
export function semesterProgressPercent(
  courses: readonly { percent: number }[]
): number | null {
  if (courses.length === 0) {
    return null
  }

  const total = courses.reduce((sum, course) => sum + course.percent, 0)

  return Math.round(total / courses.length)
}
