"use client"

import { AlertCircle } from "lucide-react"
import { GradesFiltersBar } from "../filters-bar"
import { GradesExportToolbar } from "../export-toolbar"
import { GradesTable } from "../grades-table"
import { GradeDetailModal } from "../modals/grade-detail-modal"
import { TranscriptModal } from "../modals/transcript-modal"
import { useGrades, useStudentTranscript } from "../../hooks/use-grades-data"
import { useGradesExport } from "../../hooks/use-grades-export"
import { useGradesStore } from "../../store/gradesStore"

// The "Grouped" view and its Group-by selector are gone. They were the only
// callers of GET /results/grades/grouped, a route routes/api/result.php never
// registered, so the view 404d wherever it was opened; grouping the real list
// client-side would be a different answer, not the same one. The table view
// below reads the real GET /results/grades and is unchanged. `canAnalyze`
// stays on the props so the shells keep compiling and so the permission is
// still available to whatever replaces the grouping.

interface GradesResultsPageProps {
  canViewAll?: boolean
  canManage?: boolean
  canExport?: boolean
  /** Still accepted by the shells; nothing on this page reads it now. */
  canAnalyze?: boolean
  /**
   * Whether to offer "Submit for Approval" in the grade detail modal. False
   * on the admin and manager Results surface: PATCH /results/grades/{id}/
   * submit runs assertMaySubmit, which calls assertTeachesOffering, so a
   * registry admin or an HOD who does not teach the offering is refused with
   * 403 however the button looks. The tutor grade book, where the reader does
   * teach, passes true.
   */
  canSubmit?: boolean
}

export default function GradesResultsPage({
  canViewAll = false,
  canManage = false,
  canExport = false,
  canSubmit = false,
}: GradesResultsPageProps) {
  const {
    grades,
    filters,
    pagination,
    loading,
    error,
    updateFilters,
    resetFilters,
    goToPage,
    activeFilterCount,
  } = useGrades(15)
  const { exporting, exportCSV, exportExcel, exportPDF } = useGradesExport()

  const {
    gradeDetailOpen,
    closeGradeDetail,
    openGradeDetail,
    openTranscript,
    transcriptOpen,
    closeTranscript,
    transcriptStudentId,
  } = useGradesStore()

  const { transcript, loading: transcriptLoading } =
    useStudentTranscript(transcriptStudentId)

  // If user doesn't have view permission, show nothing
  if (!canViewAll && !canManage) return null

  return (
    <div className="space-y-4">
      {/* Toolbar row */}
      <div className="flex flex-wrap items-center justify-end gap-3">
        <div className="flex items-center gap-2">
          {/* Export toolbar - only show if user can export */}
          {canExport && (
            <GradesExportToolbar
              grades={grades}
              exporting={exporting}
              onExportCSV={exportCSV}
              onExportExcel={exportExcel}
              onExportPDF={exportPDF}
              totalCount={pagination.total}
            />
          )}
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-destructive/20 bg-destructive/10 px-4 py-3 text-xs text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {/* Filters */}
      <GradesFiltersBar
        filters={filters}
        onChange={updateFilters}
        onReset={resetFilters}
        activeFilterCount={activeFilterCount}
      />

      {/* Main content */}
      <GradesTable
        grades={grades}
        loading={loading}
        pagination={pagination}
        onPageChange={goToPage}
        onViewGrade={openGradeDetail}
        onViewTranscript={(grade) => openTranscript(grade.studentId)}
        canManage={canManage}
      />

      {/* Modals */}
      <GradeDetailModal
        open={gradeDetailOpen}
        onClose={closeGradeDetail}
        canManage={canManage}
        canSubmit={canSubmit}
      />
      <TranscriptModal
        open={transcriptOpen}
        onClose={closeTranscript}
        transcript={transcript ?? null}
        loading={transcriptLoading}
        canManage={canManage}
      />
    </div>
  )
}
