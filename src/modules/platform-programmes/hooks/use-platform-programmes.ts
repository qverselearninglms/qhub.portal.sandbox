"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import {
  platformProgrammeKeys,
  platformProgrammesService,
} from "@/modules/platform-programmes/services/platform-programmes.service"
import type {
  AddCoursePayload,
  CreateProgrammePayload,
  ProgrammeStatus,
  UpdateProgrammePayload,
} from "@/modules/platform-programmes/types"

/** Both card reads are enabled only once a school AND a programme are chosen. */
const picked = (tenantId: number | null, programmeId: number | null): boolean =>
  tenantId !== null &&
  programmeId !== null &&
  Number.isFinite(tenantId) &&
  Number.isFinite(programmeId)

/**
 * A school's programmes. Disabled until a school is chosen, because the
 * console's view starts with nothing picked — there is no estate-wide
 * programme read, and an id of NaN would fetch a path with "NaN" in it.
 */
export function usePlatformProgrammes(tenantId: number | null) {
  return useQuery({
    queryKey: platformProgrammeKeys.list(tenantId ?? 0),
    queryFn: () => platformProgrammesService.list(tenantId as number),
    enabled: tenantId !== null && Number.isFinite(tenantId),
  })
}

/**
 * One programme, with its approval checklist.
 *
 * SEPARATE FROM THE LIST ON PURPOSE. The server omits the checklist from the
 * index because it costs four queries per programme — a school with fifty
 * would pay two hundred to draw a list that shows none of it — so the detail
 * is its own read, taken when a programme is opened.
 */
export function usePlatformProgramme(
  tenantId: number | null,
  programmeId: number | null
) {
  return useQuery({
    queryKey: platformProgrammeKeys.detail(tenantId ?? 0, programmeId ?? 0),
    queryFn: () =>
      platformProgrammesService.show(tenantId as number, programmeId as number),
    enabled:
      tenantId !== null &&
      programmeId !== null &&
      Number.isFinite(tenantId) &&
      Number.isFinite(programmeId),
  })
}

/**
 * The school's departments, for the record card's picker and the create
 * dialog — B107 ruling 1.
 *
 * ONE READ PER SCHOOL, not per programme: the rows are the school's, so
 * switching between its programmes reuses them.
 */
export function useTenantDepartments(tenantId: number | null) {
  return useQuery({
    queryKey: platformProgrammeKeys.departments(tenantId ?? 0),
    queryFn: () => platformProgrammesService.departments(tenantId as number),
    enabled: tenantId !== null && Number.isFinite(tenantId),
  })
}

/**
 * One programme's history — the drawn History card.
 *
 * ITS OWN QUERY, NOT PART OF THE DETAIL. A status move changes the history and
 * leaves the course ladder alone; adding a course does the reverse. Folding
 * either into the detail read would make one card's refetch drag the other's
 * request along with it.
 */
export function useProgrammeHistory(
  tenantId: number | null,
  programmeId: number | null,
  limit?: number
) {
  return useQuery({
    queryKey: platformProgrammeKeys.history(tenantId ?? 0, programmeId ?? 0),
    queryFn: () =>
      platformProgrammesService.changeLog(
        tenantId as number,
        programmeId as number,
        limit
      ),
    enabled: picked(tenantId, programmeId),
  })
}

/** One programme's courses by level — the drawn Courses & lecturers card. */
export function useProgrammeCourseLadder(
  tenantId: number | null,
  programmeId: number | null
) {
  return useQuery({
    queryKey: platformProgrammeKeys.ladder(tenantId ?? 0, programmeId ?? 0),
    queryFn: () =>
      platformProgrammesService.courseLadder(
        tenantId as number,
        programmeId as number
      ),
    enabled: picked(tenantId, programmeId),
  })
}

/**
 * EVERY WRITE INVALIDATES BOTH READS, and the list is not optional.
 *
 * A create adds a row and moves a status count. An edit can change the name,
 * the faculty and the derived level ladder, all of which the list draws. A
 * status move changes which chip the row sits under. And a delete removes it.
 * Patching one row in place would leave the counts stale, which is the half
 * an operator reads first.
 */
function useProgrammeWrite<TArgs extends { tenantId: number }, TResult>(
  act: (args: TArgs) => Promise<TResult>
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: act,
    onSuccess: (_answer, { tenantId }: TArgs) => {
      void queryClient.invalidateQueries({
        queryKey: platformProgrammeKeys.list(tenantId),
      })
      void queryClient.invalidateQueries({
        queryKey: platformProgrammeKeys.all,
      })
    },
  })
}

/**
 * NAME THIS PROGRAMME'S RUNGS — B160 §6's Levels row.
 *
 * `useProgrammeWrite` AND NOT `useLecturerWrite`, because a ladder change is
 * one of the things that hook's own docblock names as list-visible: "an edit
 * can change the name, the faculty and the derived level ladder, all of which
 * the list draws". The list's sub-line draws the rungs, so patching the detail
 * alone would leave the row beside it stale.
 *
 * NO ONERROR HERE. The refusal is B161 §2's sentence and the card draws it in
 * its own error line, keyed to the chip at fault — so the caller reads
 * `error` off the mutation rather than this hook deciding what to do with a
 * message it cannot place.
 */
export function useNameProgrammeLevels() {
  return useProgrammeWrite(
    ({
      tenantId,
      programmeId,
      names,
    }: {
      tenantId: number
      programmeId: number
      names: readonly string[]
    }) => platformProgrammesService.nameLevels(tenantId, programmeId, names)
  )
}

/**
 * Reset to the school's default ladder — B161 §2, a REMOVAL and not a write.
 *
 * Same invalidation, for the same reason: the list's sub-line goes back to
 * what the duration derives.
 */
export function useResetProgrammeLevels() {
  return useProgrammeWrite(
    ({ tenantId, programmeId }: { tenantId: number; programmeId: number }) =>
      platformProgrammesService.resetLevels(tenantId, programmeId)
  )
}

/**
 * ASSIGNING A LECTURER INVALIDATES THE LADDER, NOT THE LIST.
 *
 * It changes who teaches a course, which is the ladder's business and the
 * approval checklist's — `COURSES_WITHOUT_LECTURER` is a warning the detail
 * read carries. The list's rows and status counts are untouched, so the
 * generic write hook below would refetch two reads that cannot have changed.
 */
function useLecturerWrite<
  TArgs extends { tenantId: number; programmeId: number },
>(act: (args: TArgs) => Promise<unknown>) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: act,
    onSuccess: (_answer, { tenantId, programmeId }: TArgs) => {
      void queryClient.invalidateQueries({
        queryKey: platformProgrammeKeys.ladder(tenantId, programmeId),
      })

      /* The checklist's lecturer warning lives on the detail read. */
      void queryClient.invalidateQueries({
        queryKey: platformProgrammeKeys.detail(tenantId, programmeId),
      })
    },
  })
}

/**
 * Edit a course on this programme — B107 ruling 15.
 *
 * REUSES `useLecturerWrite`'s invalidation: the ladder is what redraws, and
 * the detail read carries the checklist. A semester change touches neither
 * the listing nor the history, so neither is invalidated.
 */
export function useUpdateProgrammeCourse() {
  return useLecturerWrite(
    ({
      tenantId,
      programmeId,
      courseId,
      payload,
    }: {
      tenantId: number
      programmeId: number
      courseId: number
      payload: { curriculumSemester?: number }
    }) =>
      platformProgrammesService.updateCourse(
        tenantId,
        programmeId,
        courseId,
        payload
      )
  )
}

/**
 * Add a course to this programme at a level — S8.15.
 *
 * It is what makes a programme openable: approval wants a course on the
 * programme's first level, and the only other way to put one there was the
 * bulk course import, so a pilot school with one programme could never open
 * it from the console.
 *
 * Shares `useLecturerWrite` with the other two course writes, so it
 * invalidates the same reads — the course ladder it adds a row to, and the
 * programme whose approval checklist the row may clear.
 */
export function useAddProgrammeCourse() {
  return useLecturerWrite(
    ({
      tenantId,
      programmeId,
      levelId,
      payload,
    }: {
      tenantId: number
      programmeId: number
      levelId: number
      payload: AddCoursePayload
    }) =>
      platformProgrammesService.addCourse(
        tenantId,
        programmeId,
        levelId,
        payload
      )
  )
}

/** Unassign a course from this programme — B107 ruling 7. */
export function useRemoveProgrammeCourse() {
  return useLecturerWrite(
    ({
      tenantId,
      programmeId,
      courseId,
    }: {
      tenantId: number
      programmeId: number
      courseId: number
    }) =>
      platformProgrammesService.removeCourse(tenantId, programmeId, courseId)
  )
}

export function useAssignLecturer() {
  return useLecturerWrite(
    ({
      tenantId,
      programmeId,
      offeringId,
      lecturerId,
    }: {
      tenantId: number
      programmeId: number
      offeringId: number
      lecturerId: number
    }) =>
      platformProgrammesService.assignLecturer(
        tenantId,
        programmeId,
        offeringId,
        lecturerId
      )
  )
}

export function useUnassignLecturer() {
  return useLecturerWrite(
    ({
      tenantId,
      programmeId,
      offeringId,
      lecturerId,
    }: {
      tenantId: number
      programmeId: number
      offeringId: number
      lecturerId: number
    }) =>
      platformProgrammesService.unassignLecturer(
        tenantId,
        programmeId,
        offeringId,
        lecturerId
      )
  )
}

export function useCreateProgramme() {
  return useProgrammeWrite(
    ({
      tenantId,
      payload,
    }: {
      tenantId: number
      payload: CreateProgrammePayload
    }) => platformProgrammesService.create(tenantId, payload)
  )
}

export function useUpdateProgramme() {
  return useProgrammeWrite(
    ({
      tenantId,
      programmeId,
      payload,
    }: {
      tenantId: number
      programmeId: number
      payload: UpdateProgrammePayload
    }) => platformProgrammesService.update(tenantId, programmeId, payload)
  )
}

export function useMoveProgrammeStatus() {
  return useProgrammeWrite(
    ({
      tenantId,
      programmeId,
      status,
    }: {
      tenantId: number
      programmeId: number
      status: ProgrammeStatus
    }) => platformProgrammesService.moveStatus(tenantId, programmeId, status)
  )
}

export function useDeleteProgramme() {
  return useProgrammeWrite(
    ({ tenantId, programmeId }: { tenantId: number; programmeId: number }) =>
      platformProgrammesService.remove(tenantId, programmeId)
  )
}
