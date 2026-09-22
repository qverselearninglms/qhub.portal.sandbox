"use client"

import { useCallback, useState } from "react"
import { useQuery, keepPreviousData } from "@tanstack/react-query"
import type { GradeFilters } from "../types/grades.types"
import { gradesService } from "../services/grades.service"
import { gradesKeys } from "./query-keys"

// ─── Default Filter State ─────────────────────────────────────────────────────

export const DEFAULT_GRADE_FILTERS: GradeFilters = {
  search: "",
  status: "all",
  academicYearId: "all",
  semesterId: "all",
  programId: "all",
  gradeLetter: "all",
}

// ─── Analytics — retired ─────────────────────────────────────────────────────
// useGradesSummary, useGradeDistributionData, useProgramPerformanceData,
// useCgpaTrendsData and useTopPerformersData each wrapped one of the five
// /results analytics endpoints that were never built (see the "Retired" note
// in ../services/grades.service.ts). Nothing else called them, so they are
// gone with their service methods.

// ─── Grades Hook (paginated + filtered) ──────────────────────────────────────

export function useGrades(initialPageSize = 15) {
  const [filters, setFilters] = useState<GradeFilters>(DEFAULT_GRADE_FILTERS)
  const [page, setPage] = useState(1)
  const pageSize = initialPageSize

  const query = useQuery({
    queryKey: gradesKeys.list(filters, page, pageSize),
    queryFn: () => gradesService.getGrades(filters, page, pageSize),
    placeholderData: keepPreviousData,
  })

  const updateFilters = useCallback((partial: Partial<GradeFilters>) => {
    setFilters((f) => ({ ...f, ...partial }))
    setPage(1)
  }, [])

  const resetFilters = useCallback(() => {
    setFilters(DEFAULT_GRADE_FILTERS)
    setPage(1)
  }, [])

  const goToPage = useCallback((p: number) => setPage(p), [])

  const activeFilterCount = (
    Object.keys(filters) as (keyof GradeFilters)[]
  ).filter((k) => filters[k] !== DEFAULT_GRADE_FILTERS[k]).length

  return {
    grades: query.data?.data ?? [],
    loading: query.isLoading,
    error: query.isError ? "Failed to load grades" : null,
    filters,
    pagination: query.data?.pagination ?? {
      page,
      pageSize,
      total: 0,
      totalPages: 0,
    },
    updateFilters,
    resetFilters,
    goToPage,
    refreshGrades: () => {
      void query.refetch()
    },
    activeFilterCount,
  }
}

// ─── Grouped Grades Hook — retired with GET /results/grades/grouped ──────────

// ─── Student Transcript Hook ──────────────────────────────────────────────────

export function useStudentTranscript(studentId: number | null) {
  const query = useQuery({
    queryKey: gradesKeys.transcript(studentId),
    queryFn: () => gradesService.getStudentTranscript(studentId as number),
    enabled: studentId !== null,
  })

  return {
    data: query.data ?? null,
    transcript: query.data ?? null,
    loading: query.isLoading,
  }
}

// ─── Term Results Hook — retired with GET /students/me/results ───────────────

// ─── Grade Scales Hook ────────────────────────────────────────────────────────

export function useGradeScales() {
  const query = useQuery({
    queryKey: gradesKeys.gradeScales(),
    queryFn: () => gradesService.getGradeScales(),
    staleTime: 1000 * 60 * 10,
  })

  return {
    data: query.data ?? [],
    scales: query.data ?? [],
    loading: query.isLoading,
  }
}
