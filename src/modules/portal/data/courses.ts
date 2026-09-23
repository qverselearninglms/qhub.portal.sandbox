import type { Course as ApiCourse } from "@/types/school"
import type { Course } from "@/modules/portal/seed"

/**
 * The course catalogue, from the real API onto the lifted table.
 *
 * This is the widest gap of the wired surfaces, and it is worth stating
 * plainly rather than hiding behind an em-dash: the canvas draws seven
 * columns and `GET /courses` can fill three.
 *
 * All seven columns are now answerable. The last three arrived as batched
 * aggregates on the list endpoint — a course has a lecturer and an enrolment
 * count *for an offering* rather than in the abstract, so each is a join away
 * and all three are counted once for the page rather than once per row.
 *
 * Nothing here is invented to fill a column. A course the endpoint does not
 * name shows an em-dash, because "—" is true and a guessed department is not.
 * Null and zero are kept apart: a course with no lecturer assigned shows the
 * dash, and one with no media shows 0, because those are different facts.
 */
export function toCatalogueRow(c: ApiCourse): Course {
  return {
    code: c.code,
    title: c.title,
    // Falls back rather than assumes: an older response, or a caller that did
    // not eager-load, sends null and the cell stays honest.
    dept: c.owning_department_name ?? "—",
    level: c.level_value !== null ? `${c.level_value}L` : (c.level_name ?? "—"),
    lect: c.lecturer ?? "—",
    students: c.studentsEnrolled ?? 0,
    media: c.mediaCount ?? 0,
  }
}

/**
 * The line under the catalogue's title (IP39:2974). An admin reads how many
 * rows are shown and where they come from; a lecturer reads whose they are.
 *
 * The canvas's "of 4,182" is a seed figure and stays out: the count shown is
 * the rows the list returned.
 */
export function catalogueSub(isAdmin: boolean, shown: number): string {
  return isAdmin
    ? `${shown} shown · the catalogue is fed by bulk import`
    : "The courses assigned to you this session"
}

/**
 * The line where the table would be (IP39:2978). With a search typed, it says
 * nothing matched — the same fact for either role, since a search that found
 * nothing is about the search.
 *
 * Without one, the emptiness means two different things and the line has to
 * say which. An admin's empty catalogue is a catalogue nobody has imported
 * into, and reads README bundle 63's ruling 7, which corrects the canvas's
 * "the bulk import or a bulk import". A lecturer's is a full catalogue with
 * none of it assigned to them, and telling them it "fills from a bulk import"
 * sends them to an import they cannot run; bundle 67's ruling 42 names who
 * actually assigns the courses, and that is the line they get.
 */
export function catalogueEmptyLine(query: string, isAdmin: boolean): string {
  if (query.trim() !== "") return "No courses match your search."

  return isAdmin
    ? "The catalogue fills from a bulk import — nothing is typed in by hand."
    : "No courses assigned yet — your admin assigns them from the catalogue."
}

/**
 * The footer (IP39:2998): an admin hunting for an "add course" button finds
 * where rows come from instead; a lecturer finds who assigns courses.
 */
export function catalogueFooter(isAdmin: boolean): string {
  return isAdmin
    ? "Courses are never typed in by hand — rows arrive validated from a bulk import, and media/announcement targeting validates against this list."
    : "Course assignment is managed by your registry — raise it with them if a course is missing."
}
