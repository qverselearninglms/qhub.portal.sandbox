import type { GradebookRow } from "@/modules/portal/seed"
import type { WireGradebookRow } from "@/services/gradebookApi"

/**
 * The gradebook, wire shape to the shape the canvas draws.
 *
 * Three of the canvas's columns have no source and are not invented here.
 * `att`, `disc` and `quiz` split continuous assessment three ways, and the
 * schema stores one combined `ca_score` — so a breakdown would be a division
 * nobody recorded. They render as the canvas's own missing-value treatment
 * rather than as zeros, which would read as marks genuinely earned.
 */

/**
 * GRADED once the marks are published, PENDING while they are not.
 *
 * The canvas draws two states; the backend keeps four. DRAFT, SUBMITTED and
 * APPROVED are all "not yet the student's mark" — only publishing releases it
 * — so they share the pending treatment rather than being collapsed
 * arbitrarily.
 */
export function completeness(
  status: WireGradebookRow["status"]
): GradebookRow["status"] {
  return status === "PUBLISHED" ? "GRADED" : "PENDING"
}

export function toGradebookRow(r: WireGradebookRow): GradebookRow {
  return {
    // A row whose student record is missing still has a grade id behind it;
    // an empty name is truthful where "Unknown" would be a label the canvas
    // never uses.
    name: r.studentName ?? "",
    matric: r.matricNumber ?? "",
    course: r.courseCode ?? "",
    // Continuous assessment is stored as one number. These three are the
    // canvas's split of it and have no source — see the note above.
    att: null,
    disc: null,
    quiz: null,
    // Null all the way through: an unmarked exam is not a zero.
    exam: r.examScore,
    total: r.totalScore,
    // "—" is the canvas's own sentinel here: the grade pill styles it
    // explicitly, so an ungraded row takes the muted tone by design.
    grade: r.grade ?? "—",
    status: completeness(r.status),
  }
}

/**
 * The course chips, from the rows present rather than a fixed pair.
 *
 * The canvas hardcodes "CSC 201" and "CSC 305" because its fixture does; a
 * real gradebook carries whatever this institution teaches, and a chip that
 * matches no row empties the table when you press it.
 */
export function coursesPresent(rows: GradebookRow[]): string[] {
  return [...new Set(rows.map((r) => r.course))].filter((c) => c !== "").sort()
}
