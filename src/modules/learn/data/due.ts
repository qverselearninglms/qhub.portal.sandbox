import { WEEK_DAYS } from "@/modules/learn/data/week"
import type { WireSittable } from "@/modules/learn/data/sittable"
import { instantWat, todayWat, watDay } from "@/modules/portal/data/calendar"

/**
 * What is actually due this week, for the home page's second tile.
 *
 * The tile used to be an em dash with "nothing scheduled yet" under it, and a
 * comment saying assessments lived in the Moodle sync tables. That stopped
 * being true when papers were authored in QHub: the same list the Quizzes &
 * exams screen reads carries a closing instant and the student's own outcome,
 * which is everything the count needs.
 *
 * Two readings, both from the list:
 *   - due  — a paper that closes inside the week and has not been submitted
 *   - today — the subset of those closing on Lagos's own day
 *
 * "Not yet submitted" is `outcomeState === "NONE"`: AWAITING means they sat it
 * and nobody has marked it, RELEASED means it is marked. Neither is work still
 * owed, and counting them would tell a student to sit a paper twice.
 */

/** Papers closing inside the week ahead that this student still owes. */
export function dueThisWeek(
  rows: WireSittable[],
  now: Date = new Date()
): WireSittable[] {
  // The same seven days "This week" promises (see inWeek), measured from the
  // start of today in Lagos so the far edge does not drift with the browser's
  // zone. The NEAR edge is `now` rather than that midnight: a deadline that
  // passed at nine this morning is missed, not due, and "This week" counting
  // it would be the card claiming work that can no longer be done.
  const week = new Date(instantWat(todayWat(now), "00:00")!)
  const to = new Date(week.getTime() + WEEK_DAYS * 86_400_000)

  return rows.filter((row) => {
    if (row.outcomeState !== "NONE") return false
    // A paper with no closing instant never falls due, so it cannot fall due
    // this week — it belongs on the list and not in this count.
    if (row.closesAt === null) return false

    const at = new Date(row.closesAt)

    return !Number.isNaN(at.getTime()) && at >= now && at < to
  })
}

/** How many of them close on Lagos's today — the "{n} today" delta. */
export function dueToday(rows: WireSittable[], now: Date = new Date()): number {
  const today = todayWat(now)

  return dueThisWeek(rows, now).filter(
    (row) => watDay(row.closesAt ?? "") === today
  ).length
}
