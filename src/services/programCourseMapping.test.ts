import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * GET /courses/programs/:programId answers with junction rows: `id` is the
 * program_courses row and `courseId` is the course it points at
 * (CourseController::programCourses). The wire type used to declare only
 * `id`, so the surface read the junction id as a course id and sent it to the
 * two endpoints that are keyed by the course — DELETE
 * /courses/programs/:programId/:courseId, which resolves the row by
 * `course_id`, and POST /courses/programs/:programId, which validates
 * `exists:courses,id` (routes/api/course.php:9-11). Normally that 404s; where
 * a junction id collided with a course id it unmapped the wrong course.
 *
 * Every fixture below keeps the two ids disjoint, because a row whose junction
 * id equals its course id cannot tell the two readings apart.
 */

const {
  get,
  post,
  delete: del,
} = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  delete: vi.fn(),
}))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get, post, delete: del },
  createApiQueryOptions: <T>(options: T) => options,
  createApiMutationOptions: <T>(options: T) => options,
}))

import { programCoursesApi } from "./courseManagementApi"

const AUTH = { access_token: true }

const PROGRAM_ID = 5

/** Junction ids 1 and 2; the courses they point at are 404 and 77. */
const WIRE_MAPPINGS = [
  {
    id: 1,
    courseId: 404,
    code: "CSC101",
    title: "Introduction to Computing",
    creditUnits: 3,
    isRequired: true,
  },
  {
    id: 2,
    courseId: 77,
    code: "MTH102",
    title: "Calculus II",
    creditUnits: 2,
    isRequired: false,
  },
]

beforeEach(() => {
  get.mockReset()
  post.mockReset()
  del.mockReset()
  get.mockImplementation((url: string) => {
    if (url === `/courses/programs/${PROGRAM_ID}`)
      return Promise.resolve({ data: WIRE_MAPPINGS })
    throw new Error(`unexpected GET ${url}`)
  })
  post.mockResolvedValue({ data: {} })
  del.mockResolvedValue(undefined)
})

describe("programCoursesApi.listByProgram", () => {
  it("reads `id` as the course the row points at", async () => {
    const res = await programCoursesApi.listByProgram(PROGRAM_ID)

    expect(res.data.map((m) => m.id)).toEqual([404, 77])
  })

  it("keeps the junction row's own id beside it", async () => {
    const res = await programCoursesApi.listByProgram(PROGRAM_ID)

    expect(res.data.map((m) => m.mapping_id)).toEqual([1, 2])
  })

  it("exposes no junction id as a course id", async () => {
    // The assign dropdown filters `allCourses` by `id`, so a junction id
    // leaking in as `id` leaves already-assigned courses assignable.
    const res = await programCoursesApi.listByProgram(PROGRAM_ID)
    const junctionIds = WIRE_MAPPINGS.map((m) => m.id)

    expect(res.data.some((m) => junctionIds.includes(m.id))).toBe(false)
  })

  it("carries isRequired through for the toggle to read", async () => {
    const res = await programCoursesApi.listByProgram(PROGRAM_ID)

    expect(res.data.map((m) => m.is_required)).toEqual([true, false])
  })
})

describe("unmapping a course from a program", () => {
  it("names the course in the URL, not the junction row", async () => {
    const [mapping] = (await programCoursesApi.listByProgram(PROGRAM_ID)).data

    await programCoursesApi.remove(PROGRAM_ID, mapping.id)

    expect(del).toHaveBeenCalledWith(
      `/courses/programs/${PROGRAM_ID}/404`,
      AUTH
    )
    expect(del).not.toHaveBeenCalledWith(
      `/courses/programs/${PROGRAM_ID}/1`,
      AUTH
    )
  })
})

describe("toggling isRequired", () => {
  it("removes and reassigns the same course id", async () => {
    // The toggle is a remove-then-reassign because no update-mapping endpoint
    // exists; both legs are keyed by the course.
    const [, mapping] = (await programCoursesApi.listByProgram(PROGRAM_ID)).data

    await programCoursesApi.remove(PROGRAM_ID, mapping.id)
    await programCoursesApi.assign({
      program_id: PROGRAM_ID,
      course_id: mapping.id,
      is_required: !mapping.is_required,
    })

    expect(del).toHaveBeenCalledWith(`/courses/programs/${PROGRAM_ID}/77`, AUTH)
    expect(post).toHaveBeenCalledWith(
      `/courses/programs/${PROGRAM_ID}`,
      { courseId: 77, isRequired: true },
      AUTH
    )
  })
})
