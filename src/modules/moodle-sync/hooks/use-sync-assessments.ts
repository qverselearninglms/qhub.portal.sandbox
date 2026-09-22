"use client"

import { useQuery } from "@tanstack/react-query"
import { moodleSyncService } from "../services/moodle-sync.service"
import { moodleSyncKeys } from "./query-keys"
import type { AssessmentFilter } from "../types"

export function useSyncAssessments(filters?: {
  courseId?: number
  type?: string
}) {
  return useQuery({
    queryKey: moodleSyncKeys.assessments(filters),
    queryFn: () => moodleSyncService.listAssessments(filters),
    staleTime: 5 * 60 * 1000,
  })
}

export function useSyncAssessmentsByCourse(courseOfferingId: number) {
  return useQuery({
    queryKey: moodleSyncKeys.assessmentsByCourse(courseOfferingId),
    queryFn: () => moodleSyncService.listAssessmentsByCourse(courseOfferingId),
    enabled: !!courseOfferingId,
  })
}

export function useUpcomingAssessments() {
  return useQuery({
    queryKey: moodleSyncKeys.assessmentsUpcoming(),
    queryFn: moodleSyncService.listUpcomingAssessments,
    // cron pulls every 30 min server-side; no need to poll aggressively
    staleTime: 5 * 60 * 1000,
  })
}

// ── Paginated/filtered list — Admin & Tutor "browse assessments" screens ───

export function useAssessmentsList(filters?: Partial<AssessmentFilter>) {
  return useQuery({
    queryKey: moodleSyncKeys.assessmentsList(filters),
    queryFn: () => moodleSyncService.listAssessmentsPaginated(filters),
    staleTime: 5 * 60 * 1000,
  })
}

// useAssessment, useMyAssessmentsList, useAssessmentSyncStatus and
// useCaPreview are gone with the four assessment routes that were never
// built — see the "Retired" note in ../services/moodle-sync.service.ts.
