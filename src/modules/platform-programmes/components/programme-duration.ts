import type { ProgrammeLadderLevel } from "../types"

/**
 * CHANGING A PROGRAMME'S DURATION, and the intake-capacity field beside it —
 * B107 rulings 5, 6 and 9.
 *
 * Shortening a programme drops rungs off the end of its ladder. Two things
 * then have to be said, and the ruling is explicit that neither may be
 * silent:
 *
 *   ruling 5  the shrink SUCCEEDED and took empty levels with it — the toast
 *             names them, and there is no confirm step because nothing was
 *             lost.
 *   ruling 6  the shrink was REFUSED because a level still holds something —
 *             the sentence counts courses, admissions and students, and names
 *             the one action that clears the block.
 *
 * WHY THE REFUSAL'S FIGURES ARE THE SERVER'S AND THE TOAST'S NAMES ARE OURS:
 * `ProgrammeDurationGuard` already counts all three pointers and answers them
 * in `error.levels[].holds`, dropping the zeros — so ruling 6 is composition,
 * not arithmetic, and the surface must not re-count anything. Ruling 5 has no
 * such payload: a successful update answers the programme, not a list of what
 * it removed, so the removed rungs are derived here from the ladder the card
 * already holds.
 */

/**
 * The counts the guard answers for one dropped rung. Each key is ABSENT when
 * the count is zero — `array_filter` strips them server-side — so an optional
 * key is the wire shape and not laziness here.
 */
export type LevelHolds = {
  courses?: number
  admissions?: number
  students?: number
}

/** One rung the guard refused to drop, as `error.levels[]` carries it. */
export type OccupiedLevel = {
  id: number
  name: string
  numericValue: number
  holds: LevelHolds
}

/**
 * "7 courses", "1 admission" — the plural agreeing with its own figure.
 *
 * SEPARATE FROM THE JOINING, because English pluralises the noun and the verb
 * independently: "400 Level still HOLDS 7 COURSES" needs a singular verb with
 * a plural noun, and a single function doing both reads as a puzzle.
 */
function holding(count: number, singular: string): string {
  return `${count} ${singular}${count === 1 ? "" : "s"}`
}

/**
 * "7 courses and 40 students" — ruling 6's clause list.
 *
 * ORDER IS THE RULING'S — courses, admissions, students — and NOT the order
 * of the object's keys. PHP's `array_filter` preserves insertion order, which
 * happens to agree today, but a sentence whose clause order depends on a
 * server-side array literal is one refactor away from reading differently.
 *
 * ONLY NON-ZERO CLAUSES APPEAR, which the server has already arranged by
 * dropping them; this re-checks rather than trusting it, because a zero that
 * did arrive would read as "still holds 0 courses" — a refusal that denies its
 * own reason.
 */
export function holdsClause(holds: LevelHolds): string {
  const parts = [
    typeof holds.courses === "number" && holds.courses > 0
      ? holding(holds.courses, "course")
      : "",
    typeof holds.admissions === "number" && holds.admissions > 0
      ? holding(holds.admissions, "admission")
      : "",
    typeof holds.students === "number" && holds.students > 0
      ? holding(holds.students, "student")
      : "",
  ].filter((part) => part !== "")

  return joinWithAnd(parts)
}

/**
 * "A", "A and B", "A, B and C" — the ruling's own punctuation in both its
 * example sentences (no Oxford comma, "and" before the last).
 */
export function joinWithAnd(parts: string[]): string {
  if (parts.length === 0) {
    return ""
  }

  if (parts.length === 1) {
    return parts[0] as string
  }

  return `${parts.slice(0, -1).join(", ")} and ${parts.at(-1) as string}`
}

/**
 * Ruling 6's refusal, composed from the guard's payload.
 *
 * "Can't shorten to 3 years — 400 Level still holds 7 courses and 40
 * students. First unassign the courses from this programme and move the
 * students to a level that stays."
 *
 * THE REMEDY IS CONDITIONAL ON WHAT IS ACTUALLY THERE, which ruling 7 is the
 * reason for: the remedy has to name the action that clears THIS block. A
 * level holding only students must not be met with "unassign the courses",
 * and the word is "unassign" and never "remove" — a course's own deactivation
 * is a Courses-console act and is not offered here.
 *
 * ADMISSIONS GET NO REMEDY CLAUSE. The ruling's template names courses and
 * students only, and an admission is not something an operator moves off a
 * level from this surface; it is counted so the refusal is honest about why,
 * and the sentence does not invent an instruction for it.
 */
export function shortenRefusal(
  requestedYears: number,
  levels: OccupiedLevel[]
): string {
  const named = joinWithAnd(levels.map((level) => level.name))
  const verb = levels.length === 1 ? "holds" : "hold"

  const totals = levels.reduce<LevelHolds>(
    (sum, level) => ({
      courses: (sum.courses ?? 0) + (level.holds.courses ?? 0),
      admissions: (sum.admissions ?? 0) + (level.holds.admissions ?? 0),
      students: (sum.students ?? 0) + (level.holds.students ?? 0),
    }),
    {}
  )

  const remedies = [
    (totals.courses ?? 0) > 0 ? "unassign the courses from this programme" : "",
    (totals.students ?? 0) > 0 ? "move the students to a level that stays" : "",
  ].filter((part) => part !== "")

  const first = `Can't shorten to ${requestedYears} year${
    requestedYears === 1 ? "" : "s"
  } — ${named} still ${verb} ${holdsClause(totals)}.`

  return remedies.length === 0
    ? first
    : `${first} First ${joinWithAnd(remedies)}.`
}

/**
 * Ruling 5's success toast: the shrink went through and took empty rungs with
 * it, and the toast names them.
 *
 * "Duration → 2 years. 300 Level, 400 Level, 500 Level and 600 Level were
 * empty and have been removed."
 *
 * DERIVED FROM THE LADDER WE ALREADY HAVE, because the update answers the
 * programme and not a list of removals. The rungs that go are the ones whose
 * position in ladder order is beyond the new duration — compared by ORDER and
 * not by name, for the reason `rungsThatWouldGo` gives: level names are not
 * canonical across the estate, so the ladder's own sequence is the only thing
 * that can be trusted to say which rung is the fourth.
 *
 * FALLS BACK TO THE PLAIN TOAST in three cases, each of which would otherwise
 * put a claim in front of an operator that we cannot stand behind:
 *   - the ladder has not loaded (the card paints from the row first)
 *   - the programme runs as a cohort, so there are no rungs to remove
 *   - the duration grew, or nothing fell off the end
 *
 * THE COHORT CLAUSE IS UNREACHABLE TODAY AND KEPT ANYWAY. A mutation deleting
 * it survived: a cohort ladder answers `levels: []`, so the slice is empty and
 * the plain toast comes out of the next guard regardless. That is a real
 * guarantee and not a lucky fixture — `Program::derivedLevels()` returns empty
 * for a cohort programme by construction, and `usesLevels` is derived from the
 * same fact, so the two cannot disagree. The clause stays because it states
 * the intent at the point of use: a later ladder that carried a cohort's
 * courses as one unnamed rung would otherwise start naming it.
 */
export function durationToast(
  years: number,
  ladder: { usesLevels: boolean; levels: ProgrammeLadderLevel[] } | undefined,
  previousYears: number
): string {
  /*
   * THE STOP IS ADDED ONCE, AT EACH RETURN. Ruling 10 wants every toast to
   * end in a full stop, and ruling 5's sentence already has one of its own —
   * holding the stop inside `head` would produce "2 years.. 300 Level …".
   */
  const head = `Duration → ${years} year${years === 1 ? "" : "s"}`

  if (ladder === undefined || !ladder.usesLevels || years >= previousYears) {
    return `${head}.`
  }

  const removed = ladder.levels.slice(years)

  if (removed.length === 0) {
    return `${head}.`
  }

  return `${head}. ${joinWithAnd(removed.map((level) => level.name))} ${
    removed.length === 1 ? "was" : "were"
  } empty and ${removed.length === 1 ? "has" : "have"} been removed.`
}

/** Ruling 9's bounds. Blank is no limit; 0 is not a limit of none. */
export const CAPACITY_FLOOR = 1
export const CAPACITY_CEILING = 100000

/**
 * Ruling 9's two refusals, or null when the figure is acceptable.
 *
 * BLANK IS VALID and means no limit, so it is not refused — the field's own
 * note says so and the API takes null. 0 is refused because "admitting
 * nobody" is almost certainly a cleared field typed over, and the refusal
 * says what to do instead.
 */
export function capacityRefusal(entered: string): string | null {
  const trimmed = entered.trim()

  if (trimmed === "") {
    return null
  }

  const figure = Number(trimmed)

  if (!Number.isFinite(figure) || !Number.isInteger(figure)) {
    return null
  }

  if (figure < CAPACITY_FLOOR) {
    return "Enter at least 1, or leave it blank for no limit."
  }

  if (figure > CAPACITY_CEILING) {
    return "That's more than 100,000 — check the number."
  }

  return null
}

/**
 * B107 ruling 4's "Structure" field — by level, or one cohort with no levels.
 *
 * The two option labels are the canvas's (`:59`), and the toasts are its
 * `"Structure → cohort"` / `"Structure → by level"`.
 */
export const STRUCTURE_BY_LEVEL = "By level"
export const STRUCTURE_COHORT = "Cohort · no levels"

/** The toast a structure change produces, keyed off what it became. */
export function structureToast(toCohort: boolean): string {
  return toCohort ? "Structure → cohort." : "Structure → by level."
}

/**
 * Why a switch to cohort cannot go through yet, or null — the client half of
 * `ProgrammeCohortGuard`.
 *
 * TWO LAYERS ON PURPOSE. The server is the gate; this is the instant sentence,
 * and it is the canvas's own behaviour (`:222`, `this.say(...)` with no
 * write). Without it the operator picks "Cohort · no levels", waits for a
 * round trip, and gets the same words back.
 *
 * IT COUNTS OFF-LADDER COURSES TOO, which the canvas's `levels.slice(1)` does
 * not — the canvas has no such collection. The server counts every course
 * whose `level_id` is not the first rung's, and a course sitting on a rung
 * this programme does not run through is one of those. Leaving them out would
 * let the surface allow a write the server then refuses, which is the one
 * outcome two layers must never produce.
 *
 * NAMES THE SCHOOL'S OWN FIRST RUNG, for the reason the guard gives: nothing
 * constrains `levels.name`, so the ruling's literal "100 Level" would name a
 * level that does not exist on a school calling its first rung something else.
 */
export function cohortSwitchRefusal(
  ladder:
    | {
        usesLevels: boolean
        levels: { name: string; courses: unknown[] }[]
        coursesOutsideTheLadder: unknown[]
      }
    | undefined
): string | null {
  /*
   * NO LADDER MEANS NO CLAIM. It has not loaded, or the programme is already
   * a cohort — in both cases the server decides, and a refusal invented here
   * would block a switch that is actually allowed.
   *
   * THE `usesLevels` HALF IS UNREACHABLE AND KEPT, exactly as its server-side
   * twin is. A mutation deleting it survived: a cohort ladder answers
   * `levels: []`, so `first` is undefined and the next guard returns null
   * regardless. That is the ladder's own invariant — `derivedLevels()` is
   * empty for a cohort and `usesLevels` is derived from the same fact — not a
   * lucky fixture, and the fixture was NOT escalated to beat it. It stays
   * because the two conditions mean different things to a reader.
   */
  if (ladder === undefined || !ladder.usesLevels) {
    return null
  }

  const first = ladder.levels[0]

  if (first === undefined) {
    return null
  }

  const stranded =
    ladder.levels.slice(1).some((level) => level.courses.length > 0) ||
    ladder.coursesOutsideTheLadder.length > 0

  return stranded
    ? `Move every course to ${first.name} before switching to a cohort.`
    : null
}
