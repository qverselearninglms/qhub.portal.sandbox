import type {
  ProgrammeCourse,
  ProgrammeCourseLadder,
} from "@/modules/platform-programmes/types"

/**
 * The "Courses & lecturers" card's derivations — `Programmes.dc.html:75-79`
 * for the markup, `:206` and `:209` for the view model.
 */

/**
 * `p.courseLine` (`:206`) — "7 courses · 19 units · 2 without a lecturer".
 *
 * FIGURES FROM THE SERVER, SENTENCE FROM HERE. `ProgrammeCourseLadder` serves
 * `courseCount`, `unitTotal` and `withoutLecturerCount` and deliberately does
 * not compose this line; its own docblock says so, because a backend writing
 * "all assigned" would be a second place that wording lives.
 *
 * COUNTED OVER THE WHOLE PROGRAMME, not the selected level. The canvas reduces
 * `allC`, which is every level's courses concatenated (`:186`), so the line
 * does not change as an operator clicks between level chips — and courses off
 * the ladder are counted too, because they are the programme's and a summary
 * that omitted them would disagree with nothing visible.
 *
 * "ALL ASSIGNED" IS THE ZERO CASE, and it is a different sentence rather than
 * "0 without a lecturer" — which would read as a complaint about nothing.
 */
export function programmeCourseSummary(ladder: ProgrammeCourseLadder): string {
  const lecturers =
    ladder.withoutLecturerCount > 0
      ? `${ladder.withoutLecturerCount} without a lecturer`
      : "all assigned"

  return [
    `${ladder.courseCount} course${ladder.courseCount === 1 ? "" : "s"}`,
    `${ladder.unitTotal} unit${ladder.unitTotal === 1 ? "" : "s"}`,
    lecturers,
  ].join(" · ")
}

export type ProgrammeLevelChip = {
  id: number
  label: string
  active: boolean
}

/**
 * `lvChips` (`:209`) — "100 Level · 5", one per rung the programme runs
 * through, the empty ones included.
 *
 * KEYED BY THE LEVEL'S ID, not by its name. The canvas compares
 * `l.level === L.level` because its levels are strings; production's are rows
 * with ids, and the tenant ladder is not canonical — `Tenant::LEVELS` writes
 * "100L", the shipped web form teaches "100 Level", and `POST /academic/levels`
 * validates neither against a list nor a step, so ten distinct names are live.
 * Two rungs could share a name; none shares an id.
 *
 * EMPTY WHEN THE PROGRAMME DOES NOT USE LEVELS, which is a cohort programme,
 * by construction. That case has no drawn state at all and is recorded as a
 * Design gap rather than invented here.
 */
export function programmeLevelChips(
  ladder: ProgrammeCourseLadder,
  activeLevelId: number | null
): ProgrammeLevelChip[] {
  return ladder.levels.map((level, index) => ({
    id: level.id,
    label: `${level.name} · ${level.courseCount}`,

    /*
     * THE FIRST RUNG IS ACTIVE WHEN NOTHING IS CHOSEN, which is the canvas's
     * own initial state: `lv: "100 Level"` (`:154`) and a programme's first
     * level is where an operator starts. A chip row with nothing selected
     * would show an empty table under it on arrival.
     */
    active: activeLevelId === null ? index === 0 : level.id === activeLevelId,
  }))
}

/** The courses at the chosen rung — `L.courses` (`:211`). */
export function programmeCoursesAt(
  ladder: ProgrammeCourseLadder,
  activeLevelId: number | null
): ProgrammeCourse[] {
  const level =
    ladder.levels.find((row) => row.id === activeLevelId) ?? ladder.levels[0]

  return level?.courses ?? []
}

/**
 * `c.sem` (`:211`) — "1st" or "2nd".
 *
 * NULL IS NEITHER, and it has to be drawn as something: `courses
 * .curriculum_semester` is nullable, and the canvas's own `c.sem === 1 ? "1st"
 * : "2nd"` turns every null into a confident "2nd". An em dash says "not set"
 * without claiming a semester the row does not have.
 */
export function courseSemesterLabel(semester: number | null): string {
  if (semester === 1) {
    return "1st"
  }

  if (semester === 2) {
    return "2nd"
  }

  return "—"
}

/**
 * `l.name` on the assigned chip (`:87`) — the name, and only the name.
 *
 * ===================================================================
 * `isCrossFaculty` IS SERVED AND DELIBERATELY NOT DRAWN HERE
 * ===================================================================
 * The canvas appends the faculty in the AVAILABLE-lecturer list (`:88` —
 * `l.name + (l.faculty === p.faculty ? "" : " · " + l.faculty)`) and not on
 * the chip that results from choosing one. So a cross-faculty assignment is
 * visible while an operator picks it and invisible immediately afterwards,
 * even though `ProgrammeCourseLadder` carries `isCrossFaculty` per assignment
 * and the fact therefore survives the choice.
 *
 * A first version of this function appended the faculty to the chip. That is
 * new drawn content — better informed, arguably, but not a call this lift gets
 * to make. It is recorded in `DESIGN_QUERY_programmes.md` as something Design
 * may want on the chip, and until then the chip says what it is drawn saying.
 *
 * The empty-name fallback is not a new state: `name` is
 * `trim(first_name.' '.last_name)` server-side, so a row with neither reaches
 * the surface as an empty string, and an empty chip is unreadable rather than
 * minimal.
 */
export function courseLecturerLabel(lecturer: { name: string }): string {
  return lecturer.name.trim() === "" ? "Unnamed lecturer" : lecturer.name
}
