import { describe, expect, it } from "vitest"

import { courseRouteId } from "@/services/curriculumApi"

/**
 * `GET /courses/programs/{id}` returns TWO numeric ids per row — `id` is the
 * `program_courses` mapping's and `courseId` is the course's — and the
 * Curriculum Planner sent the first one to `PATCH /courses/{id}`. A term set
 * on one course was written to whichever course carried that mapping id, or
 * 404'd, and the planner reported success either way.
 */
describe("which id a /courses route takes", () => {
  it("is the course's, not the mapping's", () => {
    // The two differ, which is the only fixture that can tell them apart.
    const row = { id: 41, courseId: 7 }

    expect(courseRouteId(row)).toBe(7)
    expect(courseRouteId(row)).not.toBe(row.id)
  })

  /**
   * AND THE MAPPING ID CANNOT BE PASSED AT ALL. The parameter is
   * `Pick<CurriculumCourse, "courseId">`, so a caller holding only the
   * mapping id has nothing to hand over — the confusion is unrepresentable
   * rather than merely tested for. This asserts the runtime half; `tsc`
   * holds the other.
   */
  it("reads only the field it names", () => {
    expect(courseRouteId({ courseId: 7, id: 41 } as never)).toBe(7)
  })
})
