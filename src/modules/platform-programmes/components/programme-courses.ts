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

/**
 * The faculty a cross-faculty chip trails, or "" — B107 ruling 15.
 *
 * `{name} · {faculty}` WHENEVER THE LECTURER'S FACULTY DIFFERS FROM THE
 * PROGRAMME'S, with the faculty in muted text so the chip still reads as a
 * name first.
 *
 * `isCrossFaculty` IS THE SERVER'S ANSWER AND IS NOT RE-DERIVED. It is
 * computed as `$faculty !== null && $programmeFaculty !== null && $faculty
 * !== $programmeFaculty` (`ProgrammeCourseLadder:272-274`), which is stricter
 * than the canvas's bare `!==`: a programme with no faculty has nothing to be
 * outside OF, and `programs.department_id` is nullable with the shipped setup
 * wizard drawing no department picker, so most production programmes have
 * none. Re-deriving it here would need the programme's faculty threaded into
 * a per-chip helper and would get that rule wrong the first time.
 *
 * THE NAME IS STILL REQUIRED when the flag is set but the name is not. The
 * flag cannot be true without a faculty server-side, so this cannot arise —
 * but a chip reading "Dr. Yusuf · " is worse than one reading "Dr. Yusuf".
 */
export function lecturerFacultyTail(lecturer: {
  facultyName: string | null
  isCrossFaculty: boolean
}): string {
  if (!lecturer.isCrossFaculty) {
    return ""
  }

  return (lecturer.facultyName ?? "").trim()
}

/**
 * The semester a tap moves to — B107 ruling 15's cycle, 1st → 2nd → 1st.
 *
 * IT NEVER WRITES A NULL BACK. The column is nullable and "Not set" is a real
 * stored state, but the cycle is a way OUT of it: once an operator has said
 * which semester a course is taught in, tapping through must not return it to
 * unknown. So null enters the cycle at 1 and nothing leaves it.
 */
export function nextSemester(current: number | null): number {
  return current === 1 ? 2 : 1
}

/**
 * Ruling 15 — "Not set" is drawn in warn colour, a set semester is not.
 *
 * A COURSE WITH NO SEMESTER BLOCKS NOTHING, so this is not a block; it is the
 * one cell in the row an operator can still answer, and the colour is what
 * makes it findable among the ones already answered.
 */
export function courseSemesterTone(semester: number | null): string {
  return semester === 1 || semester === 2 ? "var(--txt2)" : "var(--warn)"
}

/** Ruling 15's own words for an unset semester, replacing the em dash. */
export const SEMESTER_NOT_SET = "Not set"

/**
 * The warn box under the course list — ruling 15's "Courses outside the
 * ladder".
 *
 * "Not on any level · {n}", and underneath: "Linked to this programme but
 * placed at no level, so no student is registered for them."
 *
 * THE "PLACE AT A LEVEL…" SELECT IS NOT DRAWN. It is one of the four accepted
 * cuts, and placing a course moves `courses.level_id`, which is shared by
 * every programme teaching that course — so the control changes other
 * programmes' ladders from a screen that shows only this one. The box stays
 * because naming the courses is what tells an operator the state exists at
 * all; without it they are invisible on every rung.
 */
export function offLadderHeading(count: number): string {
  return `Not on any level · ${count}`
}

/**
 * B108 ruling 4 — BOTH sentences, in one paragraph, as the canvas draws them.
 *
 * The second sentence is what makes the box's silence deliberate rather than
 * unfinished: it says why there is no control, which is the same reason the
 * "Place at a level…" select was ruled out. Without it an operator reads a
 * warn box that names a problem and offers nothing.
 */
export const OFF_LADDER_NOTE =
  "Linked to this programme but placed at no level, so no student is registered for them. A course's level is set on the course itself, which other programmes share, so it can't be changed here."

/**
 * What the row's last cell says — B108 ruling 4, where the ruled-out
 * placement select used to sit.
 *
 * NOT THE COURSE'S LEVEL NAME. The course has a level (`courses.level_id` is
 * NOT NULL); the point of the cell is that the level lives somewhere this
 * screen cannot reach, so naming the level would invite an edit that is not
 * on offer.
 */
export const LEVEL_SET_ON_THE_COURSE = "Level set on the course"

/**
 * The row's middle cell — "{title} · {units} units", per the canvas.
 *
 * THE UNITS ARE HERE AND NOT IN A COLUMN OF THEIR OWN, because this box is a
 * flex row and not the course grid: the grid has a UNITS column, the box does
 * not, and the figure still matters for judging what the programme is missing.
 */
export function offLadderCourseLine(course: {
  title: string
  creditUnits: number
}): string {
  return `${course.title} · ${course.creditUnits} units`
}

/**
 * `c.avail` (`:88`) — the lecturers a course can still be given.
 *
 * EVERYONE NOT ALREADY ON IT, labelled with the faculty only when they teach
 * in from outside the programme's own:
 * `l.name + (l.faculty === p.faculty ? "" : " · " + l.faculty)`.
 *
 * BOTH FACULTIES MUST BE KNOWN FOR THAT TO MEAN ANYTHING, which is the
 * server's own rule for the assigned chips (`ProgrammeCourseLadder:272-274` —
 * `$faculty !== null && $programmeFaculty !== null && $faculty !== $programmeFaculty`).
 * The canvas's bare `!==` would suffix EVERY lecturer on a programme with no
 * faculty, and that is the common case in production: `programs.department_id`
 * is nullable and the shipped setup wizard renders no department picker, so
 * most programmes have none. "From another faculty" is not a claim that can be
 * made when there is no faculty to be outside of.
 */
export function assignableLecturers(
  course: ProgrammeCourse,
  lecturers: { id: number; name: string; faculty: string | null }[],
  programmeFaculty: string | null
): { id: number; label: string }[] {
  const already = new Set(course.lecturers.map((row) => row.lecturerId))

  return lecturers
    .filter((row) => !already.has(row.id))
    .map((row) => {
      /*
       * BOTH SIDES MUST BE A NON-EMPTY STRING, not merely "not null".
       *
       * `!== null` also admits `undefined`, and a row missing the key then
       * reads as cross-faculty and labels itself "Name · undefined" — which a
       * fixture omitting `faculty` printed on screen. The type says
       * `string | null`, so this is defence; it costs one `typeof` and makes
       * the bad output unreachable rather than merely unlikely.
       */
      const crossFaculty =
        typeof row.faculty === "string" &&
        row.faculty.trim() !== "" &&
        typeof programmeFaculty === "string" &&
        programmeFaculty.trim() !== "" &&
        row.faculty !== programmeFaculty

      return {
        id: row.id,
        label: crossFaculty ? `${row.name} · ${row.faculty}` : row.name,
      }
    })
}

/**
 * Whether a course can be assigned to at all.
 *
 * `offeringId` IS NULL FOR A COURSE NOBODY IS TEACHING THIS SEMESTER, and an
 * assignment is to an offering — so there is nothing to attach a lecturer to.
 * The backlog already records that this state has no drawn treatment; until it
 * does, the control is simply absent rather than present and failing.
 */
export function courseAcceptsLecturers(course: ProgrammeCourse): boolean {
  return course.offeringId !== null
}

/**
 * RULINGS_B158 §5 — what the card says instead of level chips when a
 * programme runs as a cohort.
 *
 * B158 SUPERSEDES B107 RULING 4'S WORDING, and the bundle says so in as many
 * words: "Precedence: this outranks earlier canvases and rulings where they
 * differ." The sentence that stood here was the longer
 * "This programme runs as a cohort, so its courses aren't arranged by level.
 * Every student in the intake takes the same list." — which was the reading
 * shipped while the card's cohort treatment was an open Design request. §5
 * answers that request and draws the line itself, so the ruled words replace
 * the holding ones rather than sitting beside them.
 *
 * `usesLevels` IS THE FACT, not the programme's `isCohortBased` flag: the
 * ladder is what the chips are drawn from, and `ProgrammeCourseLadder`
 * answers `usesLevels: false` for a cohort programme by construction. Keying
 * the copy off the same read that keys the chips means the sentence and the
 * absence of chips can never disagree.
 */
export const COHORT_NOTE =
  "Cohort programme · no levels. Courses are listed in the order they're taught."

/**
 * RULINGS_B158 §5's "List heading: 'Courses'".
 *
 * DRAWN ONLY FOR A COHORT PROGRAMME. A levelled programme's list is already
 * headed by the pressed chip — the rung's own name sits directly above the
 * table — so a second heading there would name the list twice. A cohort
 * programme has no chip to head it, which is the hole §5 fills.
 */
export const COHORT_LIST_HEADING = "Courses"

/**
 * The empty state under the course table — ruling 4 gives it two forms.
 *
 * NAMES THE LEVEL rather than saying "this level", which the first lift drew.
 * The chip row and the table are far enough apart on a narrow pane that
 * "this" has to be resolved by scrolling back up to see which chip is
 * pressed.
 *
 * FALLS BACK TO "this level" when the rung cannot be named — a ladder that has
 * not loaded, or an active id that matches no rung. A sentence naming the
 * wrong level is worse than one naming none.
 */
export function coursesEmptyLine(
  ladder: ProgrammeCourseLadder | undefined,
  activeLevelId: number | null
): string {
  if (ladder === undefined) {
    return "No courses at this level yet."
  }

  if (!ladder.usesLevels) {
    return "No courses in this cohort yet."
  }

  const level =
    ladder.levels.find((row) => row.id === activeLevelId) ?? ladder.levels[0]

  return level === undefined
    ? "No courses at this level yet."
    : `No courses at ${level.name} yet.`
}

/** The drawn placeholder, and the shape a code must take (`Programmes.dc.html:122`). */
export const COURSE_CODE_EXAMPLE = "MCB 103"

/**
 * The add row's own refusals, in the canvas's order and its exact words.
 *
 * ORDER MATTERS AND IS THE CANVAS'S: code shape, then the duplicate, then the
 * title, then the units. An operator fixing one is shown the next, and a
 * different order would walk them through the same form differently.
 *
 * THE DUPLICATE CHECK IS PER LEVEL AND IGNORES THE SPACE, which is the
 * canvas's `c.code.replace(" ", "") === N.code.trim().replace(" ", "")`: "MCB
 * 103" and "MCB103" are the same course, and the API's own regex accepts only
 * the spaced form, so a client that compared raw strings would send a 422 the
 * operator could not read as a duplicate.
 *
 * Returns null when the row is good to send.
 */
export function addCourseRefusal(
  draft: { code: string; title: string; units: string },
  coursesAtThisLevel: Array<{ code: string }>,
  levelLabel: string
): string | null {
  const code = draft.code.trim()

  if (!/^[A-Z]{3} ?\d{3}$/.test(code)) {
    return `Course codes look like ${COURSE_CODE_EXAMPLE}.`
  }

  const bare = (value: string): string => value.replace(" ", "")

  if (coursesAtThisLevel.some((course) => bare(course.code) === bare(code))) {
    return `${code} is already at ${levelLabel}.`
  }

  if (draft.title.trim() === "") {
    return "Add the course title."
  }

  const units = Number(draft.units)

  if (!(units >= 1 && units <= 6)) {
    // An en dash, as drawn — not a hyphen.
    return "Units must be 1–6."
  }

  return null
}

/**
 * The code as the API will take it — the canvas's own normalisation.
 *
 * `MCB103` becomes `MCB 103`, because the operator may type either and
 * `CourseRules`' regex is `/^[A-Z]{3} \d{3}$/` with the space required. Done
 * here rather than loosening the rule: the stored code has one spelling.
 */
export function normalisedCourseCode(code: string): string {
  return code.trim().replace(/^([A-Z]{3})(\d)/, "$1 $2")
}

/**
 * The selected level's own name — "100L", "ND1" — for the sentences that name
 * it.
 *
 * NOT the level chip's label, which is "100 Level · 5": the count belongs on
 * the chip and would read as nonsense inside "MCB 103 added to 100 Level · 5."
 *
 * The level's name and not a derived one, because the tenant ladder is not
 * canonical — ten distinct spellings are live across the estate — so the only
 * true label is the row's own.
 */
export function programmeLevelName(
  ladder: ProgrammeCourseLadder | undefined,
  levelId: number | null
): string {
  if (ladder === undefined || levelId === null) {
    return ""
  }

  return ladder.levels.find((level) => level.id === levelId)?.name ?? ""
}

/**
 * The rung the card is ACTUALLY showing — the selected chip, or the first.
 *
 * `programmeCoursesAt` already falls back to `ladder.levels[0]` when nothing
 * is selected, so the list draws the first rung's courses before the operator
 * touches a chip. Anything that ACTS on that list has to resolve the level the
 * same way or it acts on a different rung than the one on screen — and the
 * add row, whose API takes the level as a path segment, would simply do
 * nothing while `levelId` was null.
 *
 * Null only for a programme with no rungs at all, which is a cohort.
 */
export function shownLevelId(
  ladder: ProgrammeCourseLadder | undefined,
  activeLevelId: number | null
): number | null {
  if (ladder === undefined) {
    return null
  }

  if (
    activeLevelId !== null &&
    ladder.levels.some((l) => l.id === activeLevelId)
  ) {
    return activeLevelId
  }

  return ladder.levels[0]?.id ?? null
}
