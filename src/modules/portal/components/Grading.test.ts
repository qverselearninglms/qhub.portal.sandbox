import { createElement, isValidElement, type ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  clamp,
  commitMark,
  Grading,
  shownStatus,
  type SentMarks,
} from "@/modules/portal/components/Grading"
import type { GradebookRow } from "@/modules/portal/seed"

/**
 * A mark cell writes only when its value changed (Q47).
 *
 * The blur fired on every tab through the roster and always wrote, so tabbing
 * across a NOT ENTERED row created an empty DRAFT grade on the server — one
 * that could be submitted, approved and published with no marks in it — and
 * merely focusing a RETURNED cell cleared the head of department's reason.
 *
 * The suite is node-only (no DOM), so the component is rendered through
 * react-dom/server inside a probe: its hooks run under a real render, and the
 * element tree it returns is kept so the cells' own onBlur handlers can be
 * called. Those are the handlers the browser calls.
 */

function row(over: Partial<GradebookRow> = {}): GradebookRow {
  return {
    enrollmentId: 1,
    gradeId: null,
    studentId: 11,
    courseId: 21,
    semesterId: 31,
    name: "Ada Obi",
    matric: "UNILAG/2023/00001",
    course: "CSC 201",
    caScore: null,
    examScore: null,
    ca: "—",
    exam: "—",
    total: "—",
    grade: "—",
    tone: "none",
    status: "NOT_ENTERED",
    remarks: null,
    enrollmentStatus: "ENROLLED",
    caCap: 30,
    examCap: 70,
    editable: true,
    ...over,
  }
}

type Cell = { onBlur: (e: { target: { value: string } }) => void }

/** Every mark input in the tree, in document order: CA then exam, per row. */
function cells(node: ReactNode, out: Cell[] = []): Cell[] {
  if (Array.isArray(node)) {
    for (const child of node) cells(child as ReactNode, out)
  } else if (isValidElement(node)) {
    const props = node.props as { onBlur?: unknown; children?: ReactNode }

    if (node.type === "input" && typeof props.onBlur === "function") {
      out.push(props as Cell)
    }

    cells(props.children, out)
  }

  return out
}

/** Lets a write that was sent settle before the next blur reads the ledger. */
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

/**
 * Renders the roster for one row and returns its CA and exam cells.
 *
 * `write` is what the page does with a mark: nothing here by default, since
 * most of the suite only asks what was sent, and a promise where a test turns
 * on whether the write landed.
 */
function mount(
  r: GradebookRow,
  write: () => void | Promise<unknown> = () => {}
) {
  const onMark = vi.fn(write)
  let tree: ReactNode = null

  function Probe() {
    tree = Grading({
      rows: [r],
      courses: [],
      caps: [],
      terms: [],
      termLabel: "2025/2026 · First semester",
      termReadOnly: false,
      search: "",
      onSearch: () => {},
      course: "All",
      onCourse: () => {},
      onTerm: () => {},
      onMark,
      onSubmitCourse: () => {},
    })

    return null
  }

  renderToStaticMarkup(createElement(Probe))

  const found = cells(tree)
  expect(found).toHaveLength(2)

  const [ca, exam] = found as [Cell, Cell]
  const blur = (cell: Cell, value: string) => cell.onBlur({ target: { value } })

  return { onMark, ca, exam, blur }
}

describe("a mark cell on blur", () => {
  it("writes nothing when the value is the one already saved", () => {
    const r = row({ gradeId: 7, caScore: 20, examScore: 45, status: "DRAFT" })
    const { onMark, ca, exam, blur } = mount(r)

    blur(ca, "20")
    blur(exam, "45")

    expect(onMark).not.toHaveBeenCalled()
  })

  it("writes nothing when an empty cell with no grade behind it is left empty", () => {
    const { onMark, ca, exam, blur } = mount(row())

    blur(ca, "")
    blur(exam, "")

    expect(onMark).not.toHaveBeenCalled()
  })

  it("writes a changed value once, clamped to the cap", () => {
    const r = row()
    const { onMark, ca, exam, blur } = mount(r)

    blur(ca, "25")

    expect(onMark).toHaveBeenCalledTimes(1)
    expect(onMark).toHaveBeenCalledWith(r, "ca", 25)

    onMark.mockClear()
    blur(exam, "95")

    expect(onMark).toHaveBeenCalledTimes(1)
    expect(onMark).toHaveBeenCalledWith(r, "exam", 70)
  })

  it("leaves a RETURNED row alone when its cell is only focused and left", () => {
    const r = row({
      gradeId: 7,
      caScore: 18,
      examScore: 40,
      status: "RETURNED",
      remarks: "Recheck the exam script",
    })
    const { onMark, ca, exam, blur } = mount(r)

    blur(ca, "18")
    blur(exam, "40")

    expect(onMark).not.toHaveBeenCalled()
  })

  it("writes nothing when the typed value clamps back to the saved mark", () => {
    const r = row({ gradeId: 7, caScore: 30, status: "DRAFT" })
    const { onMark, ca, blur } = mount(r)

    blur(ca, "35")

    expect(onMark).not.toHaveBeenCalled()
  })

  it("still clears a saved mark on an existing grade", () => {
    const r = row({ gradeId: 7, caScore: 20, status: "DRAFT" })
    const { onMark, ca, blur } = mount(r)

    blur(ca, "")

    expect(onMark).toHaveBeenCalledTimes(1)
    expect(onMark).toHaveBeenCalledWith(r, "ca", null)
  })

  it("never writes an empty cell on a row with no grade, whatever the row claims", () => {
    // A row with no grade has no saved marks; if one ever arrived carrying
    // a stale score, an emptied cell still has nothing to create.
    const r = row({ gradeId: null, caScore: 12 })
    const { onMark, ca, blur } = mount(r)

    blur(ca, "")

    expect(onMark).not.toHaveBeenCalled()
  })

  it("writes nothing when a mark saved with a fraction is only focused and left", () => {
    // ca_score is decimal(5,2). A cell left as it reads is taken as it
    // stands; the filter it would otherwise go through keeps the point too.
    const r = row({
      gradeId: 7,
      caScore: 12.5,
      examScore: 40.25,
      status: "RETURNED",
      remarks: "Recheck the exam script",
    })
    const { onMark, ca, exam, blur } = mount(r)

    blur(ca, "12.5")
    blur(exam, "40.25")

    expect(onMark).not.toHaveBeenCalled()
  })

  it("leaves a fractional mark alone when it is retyped in another shape", () => {
    // "12.50" is not the string the cell rendered, so it goes through the
    // filter rather than past it. While the filter dropped the point that
    // read as 1250, clamped to the cap, and overwrote the real mark.
    const r = row({
      gradeId: 7,
      caScore: 12.5,
      status: "RETURNED",
      remarks: "Recheck the exam script",
    })
    const { onMark, ca, blur } = mount(r)

    blur(ca, "12.50")

    expect(onMark).not.toHaveBeenCalled()
  })

  it("writes once when a decimal is typed a point at a time", () => {
    // "12." is the mark the cell already holds with a point half typed onto
    // it; only the figure that follows the point is a new mark.
    const r = row({ gradeId: 7, caScore: 12, status: "DRAFT" })
    const { onMark, ca, blur } = mount(r)

    blur(ca, "12.")
    blur(ca, "12.7")

    expect(onMark.mock.calls).toEqual([[r, "ca", 12.7]])
  })

  it("writes a mark put back before the rows catch up with the one before it", () => {
    // Saved 20. 25 is sent; the rows still say 20 when the lecturer puts 20
    // back. Read against the rows alone, that was no change — and the server
    // kept 25 while the cell showed 20.
    const r = row({ gradeId: 7, caScore: 20, status: "DRAFT" })
    const { onMark, ca, blur } = mount(r)

    blur(ca, "25")
    blur(ca, "20")

    expect(onMark.mock.calls).toEqual([
      [r, "ca", 25],
      [r, "ca", 20],
    ])
  })

  it("clears a mark typed into a new grade before the rows catch up with it", () => {
    // No grade yet: 25 creates one. Emptied before the refetch, the row still
    // says there is no grade — and the server kept a 25 the lecturer deleted.
    const r = row()
    const { onMark, ca, blur } = mount(r)

    blur(ca, "25")
    blur(ca, "")

    expect(onMark.mock.calls).toEqual([
      [r, "ca", 25],
      [r, "ca", null],
    ])
  })

  it("does not send the same mark twice while the rows catch up", () => {
    const r = row({ gradeId: 7, caScore: 20, status: "DRAFT" })
    const { onMark, ca, blur } = mount(r)

    blur(ca, "25")
    blur(ca, "25")

    expect(onMark).toHaveBeenCalledTimes(1)
  })
})

describe("what a cell accepts", () => {
  it("keeps a mark's decimal point", () => {
    expect(clamp("12.5", 30)).toBe(12.5)
    expect(clamp("40.25", 70)).toBe(40.25)
  })

  it("keeps a point still waiting on its figure", () => {
    expect(clamp("12.", 30)).toBe(12)
  })

  it("drops a second point, and any figure past the second decimal", () => {
    expect(clamp("12.5.7", 30)).toBe(12.57)
    expect(clamp("12.567", 30)).toBe(12.56)
  })

  it("drops everything that is neither a figure nor a point", () => {
    expect(clamp("1a2.b5", 30)).toBe(12.5)
    expect(clamp("", 30)).toBeNull()
    expect(clamp(".", 30)).toBeNull()
  })

  it("still holds a mark to its cap", () => {
    expect(clamp("95", 70)).toBe(70)
    expect(clamp("70.5", 70)).toBe(70)
    expect(clamp("95", null)).toBe(95)
  })
})

describe("a mark whose write did not land", () => {
  it("is sent again the next time the cell is left on it", async () => {
    const r = row({ gradeId: 7, caScore: 20, status: "DRAFT" })
    const { onMark, ca, blur } = mount(r, () =>
      Promise.reject(new Error("offline"))
    )

    blur(ca, "25")
    await flush()
    blur(ca, "25")

    expect(onMark.mock.calls).toEqual([
      [r, "ca", 25],
      [r, "ca", 25],
    ])
  })

  it("is not sent again once the write landed", async () => {
    const r = row({ gradeId: 7, caScore: 20, status: "DRAFT" })
    const { onMark, ca, blur } = mount(r, () => Promise.resolve())

    blur(ca, "25")
    await flush()
    blur(ca, "25")

    expect(onMark).toHaveBeenCalledTimes(1)
  })

  it("does not take a later mark on the same cell down with it", async () => {
    // 25 fails, but 30 was typed over it first and is the newer truth: the
    // cell is read against 30, so leaving it on 30 sends nothing.
    const sent: SentMarks = new Map()
    const rejects: ((e: Error) => void)[] = []
    const onMark = vi.fn(
      (
        _row: GradebookRow,
        _field: "ca" | "exam",
        _value: number | null
      ): Promise<void> =>
        new Promise((_resolve, reject) => rejects.push(reject))
    )
    const r = row({ gradeId: 7, caScore: 20, status: "DRAFT" })

    commitMark(sent, r, "ca", "25", onMark)
    commitMark(sent, r, "ca", "30", onMark)
    rejects[0]?.(new Error("offline"))
    await flush()

    commitMark(sent, r, "ca", "30", onMark)

    expect(onMark.mock.calls.map((c) => c[2])).toEqual([25, 30])
  })
})

describe("what a cell last sent", () => {
  const saved = (over: Partial<GradebookRow>) =>
    row({ gradeId: 7, status: "DRAFT", ...over })

  it("gives way to the rows once they show it landed", () => {
    const sent: SentMarks = new Map()
    const onMark = vi.fn()

    commitMark(sent, saved({ caScore: 20 }), "ca", "25", onMark)
    // The refetch lands with 25: the rows are the base again.
    commitMark(sent, saved({ caScore: 25 }), "ca", "25", onMark)

    expect(onMark).toHaveBeenCalledTimes(1)
    expect(sent.size).toBe(0)
  })

  it("holds against rows that have not caught up with a later write", () => {
    const sent: SentMarks = new Map()
    const onMark = vi.fn()

    commitMark(sent, saved({ caScore: 20 }), "ca", "25", onMark)
    commitMark(sent, saved({ caScore: 20 }), "ca", "20", onMark)
    // The refetch after 25 lands while 20 is still on its way.
    commitMark(sent, saved({ caScore: 25 }), "ca", "25", onMark)

    expect(onMark.mock.calls.map((c) => c[2])).toEqual([25, 20, 25])
  })

  it("is kept per enrolment and per field", () => {
    const sent: SentMarks = new Map()
    const onMark = vi.fn()
    const first = saved({ enrollmentId: 1, caScore: 20, examScore: 20 })
    const second = saved({ enrollmentId: 2, caScore: 20, examScore: 20 })

    commitMark(sent, first, "ca", "25", onMark)
    commitMark(sent, first, "exam", "20", onMark)
    commitMark(sent, second, "ca", "20", onMark)

    expect(onMark).toHaveBeenCalledTimes(1)
  })
})

describe("the status a row shows while a mark is being typed", () => {
  it("is DRAFT once a NOT ENTERED row has a mark typed", () => {
    expect(shownStatus(row(), { ca: 25 })).toBe("DRAFT")
  })

  it("stays NOT ENTERED when the typed mark is emptied again", () => {
    expect(shownStatus(row(), { ca: null })).toBe("NOT_ENTERED")
  })

  it("stays RETURNED when the edit is back at the saved mark", () => {
    const r = row({ gradeId: 7, caScore: 18, status: "RETURNED" })

    expect(shownStatus(r, { ca: 18 })).toBe("RETURNED")
    expect(shownStatus(r, { ca: 19 })).toBe("DRAFT")
  })

  it("is the server's status when nothing was edited", () => {
    expect(shownStatus(row({ status: "SUBMITTED" }), undefined)).toBe(
      "SUBMITTED"
    )
  })
})
