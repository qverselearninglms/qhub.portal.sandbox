import apiClient from "@/lib/clients/apiClient"
import {
  createApiMutationOptions,
  createApiQueryOptions,
} from "@/lib/clients/apiClient"

// Real backend contract per bruno/academic and bruno/course (the sole source
// of truth for this feature — see CONVENTIONS.md §13).
//
// `curriculumSemester` NOW EXISTS. `courses.curriculum_semester` shipped with
// the tenant migration `2026_11_28_000001`, `UpdateCourseRequest` takes it as
// `sometimes|nullable|integer|in:1,2`, and both `GET /courses/programs/{id}`
// and the PATCH response carry it. Until then this file's header said the
// field did not exist on the model — which was true, and the planner was
// PATCHing it anyway and reporting success.
//
// TWO IDS COME BACK AND THEY ARE NOT THE SAME NUMBER. `id` is the
// `program_courses` MAPPING's and `courseId` is the course's. The planner
// was sending `id` to `PATCH /courses/{id}`, so a term set on one course was
// written to whichever course happened to carry that mapping id, or 404'd.

export interface CurriculumProgram {
  id: number
  name: string
  code: string
  departmentId: number
}

export interface CurriculumCourse {
  /** The `program_courses` mapping's id. NOT the course's — see above. */
  id: number
  /** The course's own id, which is what every /courses/{id} route takes. */
  courseId: number
  code: string
  title: string
  creditUnits: number
  levelId: number
  curriculumSemester: number | null
}

/**
 * The id a `/courses/{id}` route takes — the COURSE's, never the mapping's.
 *
 * THE PARAMETER TYPE IS THE POINT. `Pick<…, "courseId">` means the mapping
 * id is not reachable through it, so the confusion that produced the bug
 * cannot be expressed: passing a whole row works, and a caller that tries
 * to hand over `row.id` instead has nothing to pass it to.
 *
 * Both ids are numbers on the same row and neither name says which route
 * takes it, which is why this is a named function rather than a field read
 * at the call site.
 */
export function courseRouteId(
  course: Pick<CurriculumCourse, "courseId">
): number {
  return course.courseId
}

const AUTH = { access_token: true } as const

export const curriculumApi = {
  listPrograms: async (): Promise<CurriculumProgram[]> => {
    const res = await apiClient.get<{ data: CurriculumProgram[] }>(
      "/academic/programs",
      AUTH
    )
    return res.data
  },

  listProgramCourses: async (
    programId: number
  ): Promise<CurriculumCourse[]> => {
    const res = await apiClient.get<{ data: CurriculumCourse[] }>(
      `/courses/programs/${programId}`,
      AUTH
    )
    return res.data
  },

  updateCourseCurriculumSemester: async (
    courseId: number,
    curriculumSemester: 1 | 2 | null
  ): Promise<CurriculumCourse> => {
    const res = await apiClient.patch<{ data: CurriculumCourse }>(
      `/courses/${courseId}`,
      { curriculumSemester },
      AUTH
    )
    return res.data
  },
}

export const curriculumKeys = {
  all: ["curriculum"] as const,
  programs: () => [...curriculumKeys.all, "programs"] as const,
  courses: (programId: number) =>
    [...curriculumKeys.all, "courses", programId] as const,
}

export const curriculumQueryOptions = {
  programs: () =>
    createApiQueryOptions({
      queryKey: curriculumKeys.programs(),
      queryFn: () => curriculumApi.listPrograms(),
    }),
  programCourses: (programId: number) =>
    createApiQueryOptions({
      queryKey: curriculumKeys.courses(programId),
      queryFn: () => curriculumApi.listProgramCourses(programId),
    }),
}

export const curriculumMutationOptions = {
  updateCourseCurriculumSemester: () =>
    createApiMutationOptions<
      CurriculumCourse,
      { courseId: number; curriculumSemester: 1 | 2 | null }
    >({
      mutationKey: [...curriculumKeys.all, "update-course-semester"],
      mutationFn: ({ courseId, curriculumSemester }) =>
        curriculumApi.updateCourseCurriculumSemester(
          courseId,
          curriculumSemester
        ),
    }),
}
