"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import {
  enrollmentMutationOptions,
  enrollmentKeys,
} from "../services/enrollment.service"

export function useCreateEnrollment() {
  const qc = useQueryClient()
  return useMutation({
    ...enrollmentMutationOptions.create(),
    onSuccess: () => qc.invalidateQueries({ queryKey: enrollmentKeys.all }),
  })
}

export function useBulkEnroll() {
  const qc = useQueryClient()
  return useMutation({
    ...enrollmentMutationOptions.bulkCreate(),
    onSuccess: () => qc.invalidateQueries({ queryKey: enrollmentKeys.all }),
  })
}

export function useDropEnrollment() {
  const qc = useQueryClient()
  return useMutation({
    ...enrollmentMutationOptions.drop(),
    onSuccess: () => qc.invalidateQueries({ queryKey: enrollmentKeys.all }),
  })
}

// useLaunchMoodleCourse is gone with GET /students/me/courses/{id}/launch —
// see the note in ../services/enrollment.service.ts.
