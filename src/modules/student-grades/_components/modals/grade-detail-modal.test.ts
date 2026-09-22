import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import type { Grade } from "@/modules/student-grades/types/grades.types"

/**
 * The legacy grade detail modal draws only what the API will accept.
 *
 * Two faults, both carried into wave 4 from wave 1's close-out:
 *
 * "Submit for Approval" is PATCH /results/grades/{id}/submit, which runs
 * ResultService::assertMaySubmit → assertTeachesOffering. A registry admin or
 * an HOD who does not teach the offering is refused with 403 whatever the
 * button looks like, and this modal is rendered on the admin and manager
 * Results pages as well as on the tutor grade book — so the button is offered
 * only where the surface says the reader teaches the mark.
 *
 * "Confirm Reject" is PATCH /results/grades/{id}/reject, whose
 * RejectGradeRequest requires `min:5`. The modal used to check only that the
 * field was non-empty, so one to four characters bought a 422 instead of a
 * refusal the reader could see coming.
 *
 * Rendered to markup rather than probed: what is on trial is what the footer
 * prints. The store and the mutations are stubbed because neither is what is
 * being tested — and because zustand answers a server render with its
 * *initial* state, so setState could not stage a selected grade here.
 */

const grade = (over: Partial<Grade> = {}): Grade => ({
  id: 9,
  studentId: 11,
  studentName: "Ada Obi",
  studentMatric: "UNILAG/2023/00001",
  studentEmail: "ada.obi@example.test",
  programId: "prog-1",
  programName: "Computer Science",
  programCode: "CSC",
  courseId: 21,
  courseName: "Data Structures",
  courseCode: "CSC 201",
  creditUnits: 3,
  semesterId: "sem-31",
  semesterName: "First Semester",
  academicYearId: "ay-1",
  academicYear: "2025/2026",
  caScore: 24,
  examScore: 51,
  totalScore: 75,
  gradeScaleId: 1,
  gradeLetter: "A",
  gradePoint: 5,
  status: "DRAFT",
  hasOutstandingFees: false,
  createdAt: "2026-09-01T09:00:00.000Z",
  updatedAt: "2026-09-01T09:00:00.000Z",
  ...over,
})

const selected = vi.hoisted(() => ({ current: null as Grade | null }))

vi.mock("@/modules/student-grades/store/gradesStore", () => ({
  useGradesStore: () => ({
    selectedGrade: selected.current,
    updateGradeInStore: () => {},
  }),
}))

vi.mock("@/modules/student-grades/hooks/use-grades-mutations", () => {
  const idle = () => ({ isPending: false, mutateAsync: async () => ({}) })

  return {
    useSubmitGrade: idle,
    useApproveGrade: idle,
    useRejectGrade: idle,
  }
})

const { GradeDetailModal, rejectionReasonReady } =
  await import("@/modules/student-grades/_components/modals/grade-detail-modal")

function markup(props: {
  grade: Grade
  canManage: boolean
  canSubmit?: boolean
}) {
  selected.current = props.grade

  return renderToStaticMarkup(
    createElement(GradeDetailModal, {
      open: true,
      onClose: () => {},
      canManage: props.canManage,
      canSubmit: props.canSubmit,
    })
  )
}

describe("the legacy grade detail modal", () => {
  it("draws the mark it was opened on", () => {
    // The guard against a render that quietly produced nothing, which would
    // let every "does not contain" below pass on an empty string.
    const html = markup({ grade: grade(), canManage: true })

    expect(html).toContain("CSC 201")
    expect(html).toContain("Ada Obi")
  })

  it("does not offer Submit for Approval where the server refuses it", () => {
    // The admin and manager Results surface: canSubmit defaults to false.
    const html = markup({ grade: grade({ status: "DRAFT" }), canManage: true })

    expect(html).not.toContain("Submit for Approval")
  })

  it("still offers it on the grade book, where the reader teaches the mark", () => {
    const html = markup({
      grade: grade({ status: "DRAFT" }),
      canManage: true,
      canSubmit: true,
    })

    expect(html).toContain("Submit for Approval")
  })

  it("leaves approve and reject alone — those are the reviewer's own", () => {
    const html = markup({
      grade: grade({ status: "SUBMITTED" }),
      canManage: true,
    })

    expect(html).toContain("Approve Grade")
    expect(html).toContain("Reject")
    expect(html).not.toContain("Submit for Approval")
  })

  it("will not send a rejection reason the API would refuse", () => {
    // The reject form opens on a click, which a server render cannot make, so
    // the rule itself is exported: Confirm Reject's `disabled` and
    // handleReject's own guard both read it.
    expect(rejectionReasonReady("")).toBe(false)
    expect(rejectionReasonReady("   ")).toBe(false)
    expect(rejectionReasonReady("n")).toBe(false)
    expect(rejectionReasonReady("na")).toBe(false)
    expect(rejectionReasonReady("oops")).toBe(false)
    // Four characters and padding is still four characters.
    expect(rejectionReasonReady("  oops  ")).toBe(false)
    expect(rejectionReasonReady("wrong")).toBe(true)
    expect(rejectionReasonReady("CA and exam swapped")).toBe(true)
  })
})
