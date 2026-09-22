"use client"

import { useDirectorStore } from "../store/director.store"
import type { DirectorFilter, GradeReport } from "../types/director.types"

export const directorGradeReportKeys = {
  all: ["director", "grade-report"] as const,
  report: (filter: DirectorFilter) =>
    [...directorGradeReportKeys.all, filter] as const,
}

// Nothing reads a grade report any more. This hook fetched GET
// /results/reports/director-grade-summary — the contract designed in
// sandbox/result/missing_grade_apis.readme.md §8, and a route the API never
// registered — so every load 404d and the page has always shown its own
// "Failed to load grade report" banner. The call is gone (see
// ../services/director.service.ts), and with it the banner: an unmeasured
// figure reads "—", which is what /director/grades renders while
// `gradeReport` is null, and a read that is no longer attempted is not a
// read that failed.
//
// The filter itself stays live: the same Zustand store backs the Financial
// and Statistical tabs, so the filter bar on this page still sets what they
// read.
export function useDirectorGrades() {
  const { filter, setFilter, resetFilter } = useDirectorStore()

  // Written as casts, not annotations: TypeScript narrows a `const` declared
  // `T | null` and initialised to `null` down to `null` at every use, which
  // would collapse the page's `report ? … : "—"` branches to `never`.
  const gradeReport = null as GradeReport | null
  const error = null as string | null

  return {
    gradeReport,
    filter,
    isLoading: false,
    error,
    setFilter,
    resetFilter,
    refetch: (nextFilter?: DirectorFilter) => {
      if (nextFilter) setFilter(nextFilter)
    },
  }
}
