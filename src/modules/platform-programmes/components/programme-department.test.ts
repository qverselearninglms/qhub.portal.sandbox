import { describe, expect, it } from "vitest"

import type { ConsoleDepartment } from "../types"

import {
  CHOOSE_DEPARTMENT,
  FACULTY_FOLLOWS_DEPARTMENT,
  departmentBorderTone,
  departmentFacultyLine,
  departmentFacultyTone,
  departmentOptionLabel,
  noDepartmentsSentence,
  selectableDepartments,
} from "./programme-department"

/**
 * The record card's department picker — B107 ruling 1.
 *
 * THE FIXTURE CARRIES TWO ACTIVE DEPARTMENTS IN DIFFERENT FACULTIES and one
 * retired one. Two actives are what make the "offers the active ones" and the
 * faculty-line assertions discriminate: with a single active department, a
 * filter that returned everything and a filter that returned nothing-but-the-
 * first would both pass, and a faculty line that returned the first row's
 * faculty would look correct for whichever id was asked for.
 */
const departments: ConsoleDepartment[] = [
  {
    id: 11,
    name: "Microbiology",
    code: "MCB",
    facultyName: "Science",
    isActive: true,
  },
  {
    id: 12,
    name: "Public Law",
    code: "PBL",
    facultyName: "Law",
    isActive: true,
  },
  {
    id: 13,
    name: "Physics",
    code: "PHY",
    facultyName: "Science",
    isActive: false,
  },
]

describe("the picker's options", () => {
  it("offers the active departments and not the retired one", () => {
    expect(selectableDepartments(departments, null).map((d) => d.id)).toEqual([
      11, 12,
    ])
  })

  /**
   * Ruling 1's inactive rule. Without this a programme pointing at a retired
   * department would render as the placeholder — a select whose value is
   * absent from its options shows nothing — and an operator saving any other
   * choice would read it as a change from nothing.
   */
  it("keeps a retired department the programme already points at", () => {
    expect(selectableDepartments(departments, 13).map((d) => d.id)).toEqual([
      11, 12, 13,
    ])
  })

  it("does not offer a retired department a different programme points at", () => {
    expect(selectableDepartments(departments, 12).map((d) => d.id)).toEqual([
      11, 12,
    ])
  })

  it("keeps the order the server sent", () => {
    expect(selectableDepartments(departments, 13).map((d) => d.name)).toEqual([
      "Microbiology",
      "Public Law",
      "Physics",
    ])
  })

  it("labels an option {department} · {faculty}", () => {
    expect(departmentOptionLabel(departments[1]!)).toBe("Public Law · Law")
  })

  it("appends · inactive to a retired one", () => {
    expect(departmentOptionLabel(departments[2]!)).toBe(
      "Physics · Science · inactive"
    )
  })

  /**
   * `departments.faculty_id` is NOT NULL so this cannot arise from the schema,
   * but the endpoint left-joins and the type is nullable. The label must read
   * as a name, not as a name with a dangling separator.
   */
  it("drops the faculty segment rather than drawing a placeholder", () => {
    expect(
      departmentOptionLabel({ ...departments[0]!, facultyName: null })
    ).toBe("Microbiology")
  })

  it("names an unnamed department instead of labelling it with the separator", () => {
    expect(departmentOptionLabel({ ...departments[0]!, name: "  " })).toBe(
      "Unnamed department · Science"
    )
  })

  it("opens with the ruling's placeholder", () => {
    expect(CHOOSE_DEPARTMENT).toBe("Choose a department")
  })
})

describe("the faculty line", () => {
  it("reads the chosen department's faculty", () => {
    expect(departmentFacultyLine(departments, 12)).toBe("Law")
  })

  it("says the department sets it when nothing is chosen", () => {
    expect(departmentFacultyLine(departments, null)).toBe(
      "Set by the department"
    )
  })

  /** A stale card after a department was deleted under the operator. */
  it("falls back when the chosen id matches nothing served", () => {
    expect(departmentFacultyLine(departments, 999)).toBe(
      "Set by the department"
    )
  })

  it("falls back when the chosen department has no faculty", () => {
    expect(
      departmentFacultyLine([{ ...departments[0]!, facultyName: null }], 11)
    ).toBe("Set by the department")
  })

  it("dims the fallback and not a real faculty", () => {
    expect(departmentFacultyTone(departments, null)).toBe("var(--txt4)")
    expect(departmentFacultyTone(departments, 12)).toBe("var(--txt)")
  })

  /**
   * The case the canvas does not have: keyed off the id alone the colour would
   * say "real faculty" over the fallback sentence.
   */
  it("dims a resolved department that has no faculty", () => {
    expect(
      departmentFacultyTone([{ ...departments[0]!, facultyName: null }], 11)
    ).toBe("var(--txt4)")
  })
})

describe("the empty state", () => {
  /**
   * ENDS AT "yet." — the ruling's ⚠ said to stop there if Academics →
   * Departments is not a console destination, and it is not. This assertion is
   * what stops the second sentence coming back in a later edit.
   */
  it("names the school and sends the operator nowhere", () => {
    expect(noDepartmentsSentence("Kano Poly")).toBe(
      "No departments set up for Kano Poly yet."
    )
  })

  it("does not point at a screen the console has no route for", () => {
    expect(noDepartmentsSentence("Kano Poly")).not.toContain("Academics")
    expect(noDepartmentsSentence("Kano Poly")).not.toContain("Departments")
  })

  it("stands in for a missing short name", () => {
    expect(noDepartmentsSentence("  ")).toBe(
      "No departments set up for this institution yet."
    )
  })
})

describe("the unset border", () => {
  it("warns while nothing is chosen", () => {
    expect(departmentBorderTone(null)).toBe("var(--warn)")
  })

  it("goes neutral once a department is chosen", () => {
    expect(departmentBorderTone(13)).toBe("var(--line-strong)")
  })
})

describe("the contract the helpers hold to", () => {
  it("exports the fallback sentence both the line and the tone key on", () => {
    expect(FACULTY_FOLLOWS_DEPARTMENT).toBe("Set by the department")
  })
})
