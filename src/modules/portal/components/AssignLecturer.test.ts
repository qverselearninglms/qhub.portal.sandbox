import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  ASSIGN_FAILED,
  ASSIGN_LECTURER,
  LOADING,
  NO_OFFERINGS,
  OFFERING_STATUS,
  assignPayload,
  assignReady,
  lecturerPicker,
  offeringPickerState,
  offeringsForCourse,
  preselectedOffering,
} from "@/modules/portal/components/AssignLecturer"
import type { StaffRow } from "@/modules/portal/data/lecturers"
import type { CourseOffering } from "@/types/school"

/**
 * Bundle 67 ruling 42 (README45:1555-1556): "Assign lecturer: control on the
 * course row (admin), modal = lecturer picker + offering."
 *
 * Before this slice the control did not exist and could not have: the
 * catalogue row read `expandable = !isAdmin && mine`, so an admin's row never
 * opened and had nowhere to draw a row action at all. Half of what is pinned
 * here is therefore structural — that the row opens for an admin, that the
 * ruled control is the ONE thing in it, and that a lecturer's row is
 * unchanged — and the suite has no JSX runner (vitest.config.ts), so that half
 * is pinned by scanning the source that draws it.
 */

const SRC = path.resolve(process.cwd(), "src")

function source(rel: string): string {
  return readFileSync(path.join(SRC, rel), "utf8")
}

/** The source with its comments removed, so only code is scanned. */
function code(rel: string): string {
  return source(rel)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")
}

function staff(over: Partial<StaffRow> = {}): StaffRow {
  return {
    id: 1,
    name: "Dr. A. Bello",
    email: "a.bello@unilag.edu.ng",
    dept: "Mathematics",
    faculty: "Science",
    codes: [],
    students: 0,
    status: "ACTIVE",
    last: "—",
    ...over,
  }
}

function offering(over: Partial<CourseOffering> = {}): CourseOffering {
  return {
    id: 11,
    course_id: 4,
    course_code: "MTH 104",
    course_title: "Linear Algebra",
    academic_session_id: 2,
    semester_id: 1,
    max_capacity: null,
    status: "OPEN",
    created_at: "2026-09-01T00:00:00.000Z",
    updated_at: "2026-09-01T00:00:00.000Z",
    enrolled_count: null,
    ...over,
  }
}

describe("the ruled control, and only on an admin's row", () => {
  const page = code("app/(portal)/portal/page.tsx")

  it("carries the ruling's own label, character for character", () => {
    expect(ASSIGN_LECTURER).toBe("Assign lecturer")
  })

  it("opens the catalogue row for an admin, which is where the control lives", () => {
    const catalogue = code("modules/portal/components/CourseCatalogue.tsx")

    // The row action is drawn inside the expansion. `!isAdmin && mine` shut
    // an admin out of it entirely, so the ruled control had no place to be.
    expect(catalogue).toMatch(/const expandable = isAdmin \|\| mine/)
    expect(catalogue).not.toMatch(/const expandable = !isAdmin && mine/)
  })

  it("gives the admin row that one action and no other", () => {
    const admin = page.slice(
      page.indexOf("actionsFor={(c) =>"),
      page.indexOf('label: "Create lesson"')
    )

    expect(admin).toContain("admin")
    expect(admin).toContain("label: ASSIGN_LECTURER")
    // The five teaching actions belong to the lecturer's branch. The canvas
    // draws them in a row it opens only for `!isAdmin && mine` (IP:3073), so
    // an admin has never been offered them and is not offered them now.
    expect(admin).not.toContain("Schedule live class")
    expect(admin).not.toContain("Open gradebook")
  })

  it("leaves the lecturer's five drawn actions alone, and adds nothing to them", () => {
    const lecturer = page.slice(page.indexOf('label: "Create lesson"'))
    const five = lecturer.slice(0, lecturer.indexOf('label: "Open gradebook"'))

    for (const label of [
      "Create lesson",
      "Schedule live class",
      "New quiz or exam",
      "Start discussion",
    ]) {
      expect(five).toContain(`label: "${label}"`)
    }
    expect(five).not.toContain("ASSIGN_LECTURER")
  })

  it("opens the modal from the row it was pressed in", () => {
    expect(page).toContain("run: () => setAssignCourse(c)")
    expect(page).toContain("course={assignCourse}")
    expect(page).toMatch(/assignCourse !== null && \(/)
  })
})

describe("the lecturer picker lists the staff already loaded", () => {
  it("is handed the Lecturers screen's own rows, not a second read of them", () => {
    const page = code("app/(portal)/portal/page.tsx")
    const dialog = page.slice(page.indexOf("<AssignLecturer"))

    expect(dialog.slice(0, dialog.indexOf("/>"))).toContain(
      "lecturers={mergeStaffRows(invited, staff)}"
    )
  })

  it("searches name, department and email, as the staff table does", () => {
    const all = [
      staff({ id: 1, name: "Dr. A. Bello", dept: "Mathematics" }),
      staff({
        id: 2,
        name: "Dr. A. Bello",
        dept: "Physics",
        email: "bello.a@unilag.edu.ng",
      }),
    ]

    // Two people with one name stay reachable by address.
    expect(lecturerPicker(all, "bello.a@").shown.map((l) => l.id)).toEqual([2])
    expect(lecturerPicker(all, "physics").shown.map((l) => l.id)).toEqual([2])
    expect(lecturerPicker(all, "").shown).toHaveLength(2)
  })

  it("stays a chip row until the list is longer than eight, then gains its search", () => {
    const eight = Array.from({ length: 8 }, (_, i) => staff({ id: i + 1 }))
    const nine = Array.from({ length: 9 }, (_, i) => staff({ id: i + 1 }))

    expect(lecturerPicker(eight, "").searchable).toBe(false)
    expect(lecturerPicker(nine, "").searchable).toBe(true)
    // At most eight chips are ever drawn — the shape inviteLecturer.ts:355
    // already ships for departments (IP:3037).
    expect(lecturerPicker(nine, "").shown).toHaveLength(8)
  })
})

describe("the offerings are that course's, and only that course's", () => {
  it("never offers another course's offering", () => {
    const all = [
      offering({ id: 11, course_code: "MTH 104" }),
      offering({ id: 12, course_code: "CSC 201" }),
      offering({ id: 13, course_code: "MTH 104", status: "PLANNED" }),
    ]

    expect(offeringsForCourse(all, "MTH 104").map((o) => o.id)).toEqual([
      11, 13,
    ])
    expect(offeringsForCourse(all, "CSC 201").map((o) => o.id)).toEqual([12])
    expect(offeringsForCourse(all, "PHY 101")).toEqual([])
  })

  it("answers a question with one answer, and asks the rest", () => {
    expect(preselectedOffering([offering({ id: 11 })])).toBe(11)
    // Two, and the admin says which: the wrong one teaches nobody.
    expect(
      preselectedOffering([offering({ id: 11 }), offering({ id: 12 })])
    ).toBeNull()
    expect(preselectedOffering([])).toBeNull()
  })

  it("does not let an unanswered read read as a course with no offerings", () => {
    expect(offeringPickerState(true, null)).toBe("loading")
    expect(offeringPickerState(false, null)).toBe("ready")
    expect(offeringPickerState(false, new Error("403"))).toBe("refused")
    // A refusal outranks the pending flag: a read that failed is not a read
    // still going.
    expect(offeringPickerState(true, new Error("403"))).toBe("refused")
  })

  it("draws the in-flight line the catalogue already ships", () => {
    expect(LOADING).toBe("Loading…")
    expect(source("modules/portal/components/CourseCatalogue.tsx")).toContain(
      "Loading…"
    )
  })

  it("reads the running term only, so the assignment can show in the cell it redraws", () => {
    const modal = code("modules/portal/components/AssignLecturer.tsx")

    // CourseCatalogueAggregates::lecturerNames joins
    // `o.semester_id = <is_active semester>`, so an assignment against any
    // other term returns 201 and redraws the LECTURER cell identically. The
    // read is narrowed rather than the answer filtered, so the offering that
    // could not show its result is never offered.
    expect(modal).toContain("enrollmentsQueryOptions.activeSemester()")
    expect(modal).toContain("const semesterId = activeSemesterQuery.data?.id")
    expect(modal).toMatch(
      /courseOfferingQueryOptions\.list\(\s*semesterId === null \? undefined : \{ semesterId \}\s*\)/
    )
    expect(modal).toContain("enabled: semesterId !== null")
    // The unscoped read is gone: six other dialogs hold that key's cache.
    expect(modal).not.toMatch(/courseOfferingQueryOptions\.list\(\)/)
  })

  it("holds the picker in flight until the term is known, and refuses in either server's words", () => {
    const modal = code("modules/portal/components/AssignLecturer.tsx")

    expect(modal).toContain(
      "activeSemesterQuery.isPending || offeringsQuery.isPending"
    )
    expect(modal).toContain(
      "const readError = activeSemesterQuery.error ?? offeringsQuery.error"
    )
    expect(modal).toContain("errorMessage(readError, ASSIGN_FAILED)")
    // A disabled query still answers from the unscoped key's cache, and a
    // chip out of that cache would be preselected while the picker still says
    // LOADING — so nothing is narrowed until the picker is ready.
    expect(modal).toMatch(/state === "ready"\s*\?\s*offeringsForCourse\(/)
  })

  it("says a course is not offered this term, instead of drawing nothing", () => {
    const modal = code("modules/portal/components/AssignLecturer.tsx")

    // preselectedOffering([]) is null forever, so an empty chip row is a modal
    // whose submit can never enable and which never says why.
    expect(preselectedOffering([])).toBeNull()
    expect(modal).toContain('state === "ready" && offerings.length === 0')
    expect(modal).toContain("{NO_OFFERINGS}")
    expect(modal).toContain('state === "ready" && offerings.length > 0')
  })

  it("reuses the line this product already ships for that fact", () => {
    expect(NO_OFFERINGS).toBe("No offerings yet")
    expect(
      source(
        "modules/academics/_components/courses-management/components/OfferingsManager.tsx"
      )
    ).toContain(NO_OFFERINGS)
  })

  it("tells two offerings apart in the words this repo already renders them in", () => {
    expect(OFFERING_STATUS).toEqual({
      PLANNED: "Planned",
      OPEN: "Open",
      CLOSED: "Closed",
      CANCELLED: "Cancelled",
    })
  })
})

describe("submitting", () => {
  it("posts the two picks and the role, and nothing else", () => {
    expect(assignPayload(11, 7)).toEqual({
      offering_id: 11,
      lecturer_id: 7,
      role: "primary",
    })
  })

  it('puts { lecturerId, role: "primary" } on the wire', () => {
    // The mapper is the client's, not this modal's; what is pinned here is
    // that the payload this modal builds still arrives in those names.
    const client = code("services/courseOfferingApi.ts")
    const assign = client.slice(client.indexOf("async assign(payload"))

    expect(assign.slice(0, assign.indexOf("},"))).toContain(
      "lecturerId: payload.lecturer_id"
    )
    expect(assign).toContain('role: payload.role ?? "primary"')
  })

  it("sends once: neither pick made, or a request already out, and it will not", () => {
    expect(assignReady(11, 7, false)).toBe(true)
    expect(assignReady(null, 7, false)).toBe(false)
    expect(assignReady(11, null, false)).toBe(false)
    // The second press, while the first is still out.
    expect(assignReady(11, 7, true)).toBe(false)
  })

  it("guards the send itself, not only the button that is disabled", () => {
    const modal = code("modules/portal/components/AssignLecturer.tsx")

    expect(modal).toMatch(
      /if \(offeringId === null \|\| lecturerId === null \|\| assign\.isPending\) return/
    )
    expect(modal).toContain("disabled={!ready}")
  })

  it("invalidates the catalogue, so the LECTURER cell redraws from the server", () => {
    const modal = code("modules/portal/components/AssignLecturer.tsx")
    const success = modal.slice(modal.indexOf("onSuccess:"))

    expect(success.slice(0, success.indexOf("onError"))).toContain(
      "queryKey: courseManagementKeys.courses.all"
    )
  })
})

describe("a refusal", () => {
  const modal = code("modules/portal/components/AssignLecturer.tsx")

  it("is said in the server's own words", () => {
    expect(modal).toContain("setRefusal(errorMessage(error, ASSIGN_FAILED))")
  })

  it("falls back only to a line this product already ships", () => {
    expect(ASSIGN_FAILED).toBe(
      "Something went wrong on our side — nothing changed. Try again."
    )
    expect(source("lib/auth/recovery.ts")).toContain(ASSIGN_FAILED)
  })

  it("lands inline, under the picker that caused it — never in the bell", () => {
    expect(modal).toMatch(/refusal !== null && \(/)
    expect(modal).toContain('color: "var(--neg)"')
    // Bundle 67 ruling 42 puts row refusals on an inline neg line. A toast
    // would take the sentence away from the control that earned it.
    expect(modal).not.toContain("setBell")
    expect(modal).not.toContain("onNotice")
  })

  it("clears when either pick changes, so a stale refusal never outlives it", () => {
    expect(modal.match(/setRefusal\(null\)/g) ?? []).toHaveLength(3)
  })
})

describe("the catalogue's empty line is not printed over a read in flight", () => {
  const page = code("app/(portal)/portal/page.tsx")

  it("holds the lecturer's catalogue in its loading state until myCodes is known", () => {
    // myCodes comes off the gradebook (:1445), not off coursesQuery. With the
    // gradebook unanswered a lecturer filters to zero rows while `loading` is
    // false, and the catalogue prints ruling 42's "No courses assigned yet —
    // your admin assigns them from the catalogue." at somebody who may well
    // have courses.
    expect(page).toContain(
      "coursesQuery.isPending || (!admin && gradebook === undefined)"
    )
  })

  it("is the guard this page already uses twice for the same bug", () => {
    expect(page).toContain(
      "mediaQuery.data === undefined || gradebook === undefined ? null : mediaShelf"
    )
    expect(page).toContain(
      "myCoursesTile(gradebook === undefined ? null : myCodes)"
    )
  })

  it("does not hold an admin's, whose rows never depended on that read", () => {
    expect(page).toMatch(/const myCodes = admin \? \[\] :/)
  })
})
