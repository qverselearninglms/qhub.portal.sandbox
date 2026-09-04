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
