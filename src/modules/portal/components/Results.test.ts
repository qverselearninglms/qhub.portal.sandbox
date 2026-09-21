import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { Results } from "@/modules/portal/components/Results"
import type { GradebookRow } from "@/modules/portal/seed"

/**
 * Results draws what the reader may actually do, and says nothing it has not
 * measured (portal-student-24-42:G09 · G11).
 *
 * The surface was drawn for every role that holds the admin shell. A head of
 * department holds grades.approve and not grades.manage (PermissionSeeder),
 * so "Release N approved marks" was a button the server answers 403 to —
 * README product rule 1 ("no dead controls") and rule 2 ("refusals name the
 * missing permission"). The pipeline strip had the same shape of fault in
 * reverse: a read that had not answered, or that a reader may not make, drew
 * four zeros, which is a measurement nobody took.
 *
 * Rendered to markup rather than probed: what is on trial is what the card
 * prints.
 */

const row = (over: Partial<GradebookRow> = {}): GradebookRow => ({
  enrollmentId: 1,
  gradeId: 9,
  studentId: 11,
  courseId: 21,
  semesterId: 31,
  name: "Ada Obi",
  matric: "UNILAG/2023/00001",
  course: "CSC 201",
  caScore: 24,
  examScore: 51,
  ca: "24",
  exam: "51",
  total: "75",
  grade: "A",
  tone: "top",
  status: "SUBMITTED",
  remarks: null,
  enrollmentStatus: "ENROLLED",
  caCap: 30,
  examCap: 70,
  editable: false,
  ...over,
})

function markup(props: {
  rows?: GradebookRow[]
  counts?: Record<string, number> | null
  releasedAt?: string | null
  canApprove?: boolean
  canRelease?: boolean
  loading?: boolean
  failed?: boolean
}) {
  return renderToStaticMarkup(
    createElement(Results, {
      rows: props.rows ?? [],
      counts: props.counts === undefined ? {} : props.counts,
      termLabel: "2026/2027 · 1st semester",
      releasedAt: props.releasedAt ?? null,
      canApprove: props.canApprove ?? true,
      canRelease: props.canRelease ?? true,
      loading: props.loading ?? false,
      failed: props.failed ?? false,
      onRetry: () => {},
      onApprove: () => {},
      onReturn: () => {},
      onRelease: () => {},
    })
  )
}

describe("what a head of department is offered", () => {
  it("has no release control — that permission is the registry's", () => {
    const html = markup({
      rows: [row()],
      counts: { SUBMITTED: 1, APPROVED: 4 },
      canApprove: true,
      canRelease: false,
    })

    // The fault, asserted on the label itself: the button read "Release 4
    // approved marks" and GradeController refuses it with grades.manage.
    expect(html).not.toContain("Release 4 approved marks")
    // The card itself stays: it states the rule, and the RELEASED pill on it
    // is a fact rather than a control.
    expect(html).toContain("Release semester results")
    // Their own two actions stay. `>Approve<` rather than the bare word,
    // which the strip and the subtitle both carry.
    expect(html).toContain(">Approve<")
    expect(html).toContain(">Return with reason<")
  })

  it("keeps the release control for a reader who holds grades.manage", () => {
    const html = markup({
      rows: [row()],
      counts: { SUBMITTED: 1, APPROVED: 4 },
      canRelease: true,
    })

    expect(html).toContain("Release 4 approved marks")
  })

  it("is offered no approval action without grades.approve, and told why", () => {
    const html = markup({
      rows: [row()],
      counts: { SUBMITTED: 1 },
      canApprove: false,
      canRelease: false,
    })

    expect(html).not.toContain(">Approve<")
    expect(html).not.toContain(">Return with reason<")
    // Not "Nothing is waiting", which would be a claim about a queue this
    // reader never read.
    expect(html).not.toContain("Nothing is waiting")
    expect(html).toContain("Missing permission:")
    expect(html).toContain("grades.approve")
  })
})

describe("the pipeline strip", () => {
  it("says — where nothing has been measured, never zero", () => {
    const html = markup({ counts: null })

    expect(html).toContain("—")
    expect(html).not.toContain(">0<")
    expect(html).toContain("Marks awaiting approval")
    expect(html).not.toContain("Nothing awaiting approval")
  })

  it("counts the whole term, not the rows one read carried", () => {
    // 312 submitted marks, a hundred of them in hand: the strip and the
    // heading are the server's tally (README 527-528).
    const html = markup({
      rows: Array.from({ length: 100 }, (_, i) =>
        row({ enrollmentId: i + 1, gradeId: i + 1 })
      ),
      counts: { SUBMITTED: 312, APPROVED: 0, PUBLISHED: 0, DRAFT: 7 },
    })

    expect(html).toContain("312 marks awaiting approval")
    expect(html).toContain(">312<")
    expect(html).not.toContain("100 marks awaiting approval")
  })

  it("names the term's own leftovers in the release confirm", () => {
    // The clause is rendered inside the confirm, which opens on a click; the
    // count it is built from is asserted through the stage tile that shares
    // it, so the source is the one under test.
    const html = markup({ counts: { SUBMITTED: 312, APPROVED: 5 } })

    expect(html).toContain("Release 5 approved marks")
    expect(html).toContain(">312<")
  })
})

describe("the body while the read is out", () => {
  it("draws skeleton rows rather than an empty queue", () => {
    const html = markup({ counts: null, loading: true })

    // Q100's own bars, on this table's grid — the shared primitive rather
    // than a second drawing of it.
    expect(html).toContain(
      "height:12px;border-radius:6px;background:var(--panel)"
    )
    expect(html).toContain("minmax(0,1.6fr) 90px 90px 90px 70px auto")
    expect(html).not.toContain("Nothing is waiting")
  })

  it("replaces the body — and only the body — when it failed", () => {
    const html = markup({ counts: null, failed: true })

    expect(html).toContain("We couldn&#x27;t load this just now")
    expect(html).toContain("try again")
    expect(html).not.toContain("Nothing is waiting")
    // The heading and the sentence under it stand (Q100).
    expect(html).toContain("Submitted by lecturers")
  })

  it("says nothing is waiting only once a read has answered with nothing", () => {
    const html = markup({ counts: { SUBMITTED: 0 } })

    expect(html).toContain("Nothing is waiting")
    expect(html).toContain("Nothing awaiting approval")
  })
})

describe("the release card at rest", () => {
  it("draws nothing beside the sentence with nothing to release", () => {
    const html = markup({ counts: { APPROVED: 0 }, releasedAt: null })

    // G11: not in the canvas (IP:975-986 draws the button or the pill), not
    // in the README — it was written in commit 012b31a.
    expect(html).not.toContain("Nothing approved to release yet")
    expect(html).toContain("One release per semester")
  })

  it("keeps the RELEASED pill for a reader who cannot release", () => {
    const html = markup({
      counts: { APPROVED: 4 },
      releasedAt: "2026-09-02T10:00:00+01:00",
      canRelease: false,
    })

    // A recorded fact about the term, not a control: the button is the thing
    // the permission gates, and with it gone the slot states the fact.
    expect(html).toContain("RELEASED")
    expect(html).not.toContain("Release 4 approved marks")
  })
})
