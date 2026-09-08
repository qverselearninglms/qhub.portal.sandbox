import type { Course } from "@/modules/learn/types"
import type { WireEnrollment } from "@/services/enrollmentsApi"

/**
 * The student's own courses, from their own enrolments.
 *
 * The hub read a fixture before this. The RAIL was real — it has listed the
 * student's actual codes since Q62 — but clicking one fell through to
 * `COURSES[0]`, so every student on every institution opened the same seeded
 * "CSC 201 — Data structures and algorithms", a course nobody is enrolled on.
 * The Grades tab beneath it then had no real course to match and showed three
 * em dashes for every course in the estate.
 *
 * What the enrolment carries, this states. What it does not carry is absent
 * rather than invented — and the two things it does not carry are the two the
 * fixture was quietly asserting: how far through the course the student is,
 * and what is in it.
 */

/**
 * One enrolment, as the hub draws the course.
 *
 * `modules` is empty and will stay empty until a courseware source exists.
 * Nothing in the estate stores a module, a lesson or a lesson's pages — not a
 * table, not a route, and not the Moodle mirror, which pulls assessments,
 * grades, users and enrolments and no content. The fixture's "Module 1 —
 * Foundations · 4 lessons · complete" was describing a course that has never
 * existed for any student here.
 */
export function toCourse(enrolment: WireEnrollment): Course {
  const course = enrolment.offering.course

  return {
    offeringId: enrolment.offeringId,
    courseId: course.id,
    code: course.code,
    title: course.title,
    lecturer: lecturer(enrolment),
    // Null, not zero: nothing measures per-student progress, and zero is a
    // measurement (Q99). The ring and the bar have drawn unmeasured forms.
    percent: null,
    dot: "var(--accent)",
    meta: meta(enrolment),
    // The fixture's note said what was left to do, which needs a completion
    // source. There is none, so there is no sentence.
    note: "",
    modules: [],
  }
}

/** Enrolled courses only, in the order the server returned them. */
export function toCourses(enrolments: WireEnrollment[]): Course[] {
  return enrolments.filter((e) => e.status === "ENROLLED").map(toCourse)
}

/**
 * "Folake Adeyemi", or every name where a course is taught by more than one.
 *
 * The plain name, because that is the fact the enrolment carries. The fixture
 * wrote "Dr. F. Adeyemi" and nothing stores an honorific: the only other
 * source prefixes the staff RANK instead, which renders "Senior Lecturer
 * Folake Adeyemi" — a worse sentence, not a better one. Reported to Design.
 *
 * Every lecturer, not the first. The payload carries no primary-lecturer flag
 * and no guaranteed ordering, so taking [0] would name one of two teachers by
 * accident.
 *
 * A course with no lecturer assigned yet returns an empty string rather than a
 * placeholder — the header drops the part with its separator, and "Unassigned"
 * would be a claim about a staffing decision nobody has recorded.
 */
export function lecturer(enrolment: WireEnrollment): string {
  return enrolment.offering.lecturers
    .map((l) =>
      `${l.lecturer.user.firstName} ${l.lecturer.user.lastName}`.trim()
    )
    .filter((name) => name !== "")
    .join(" · ")
}

/**
 * "Folake Adeyemi · 3 credit units" — parts drop with their separators.
 *
 * The fixture's version counted modules ("· 3 modules"). Nothing counts
 * modules, so the line states the credit units instead, which the enrolment
 * does carry and which is the other fact a student checks on a course header.
 */
export function meta(enrolment: WireEnrollment): string {
  const units = enrolment.offering.course.creditUnits

  return [
    lecturer(enrolment),
    units > 0 ? `${units} credit unit${units === 1 ? "" : "s"}` : "",
  ]
    .filter((part) => part !== "")
    .join(" · ")
}
