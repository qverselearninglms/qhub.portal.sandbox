import { describe, expect, it } from "vitest"

import * as drawn from "@/modules/platform-structure/drawn"
import {
  ADD_A_FACULTY_FIRST,
  ADD_DEPARTMENT,
  ADD_FACULTY,
  CHOOSE_A_FACULTY,
  DEPARTMENTS_NOTE,
  DEPARTMENTS_TITLE,
  DEPARTMENT_CODE_LABEL,
  DEPARTMENT_CODE_PLACEHOLDER,
  DEPARTMENT_COLUMNS,
  DEPARTMENT_EXISTS,
  DEPARTMENT_FACULTY_REQUIRED,
  DEPARTMENT_NAME_REQUIRED,
  DEPARTMENT_PLACEHOLDER,
  FACULTIES_TITLE,
  FACULTY_CODE_LABEL,
  FACULTY_CODE_PLACEHOLDER,
  FACULTY_EXISTS,
  FACULTY_FIRST,
  FACULTY_NAME_REQUIRED,
  FACULTY_PLACEHOLDER,
  NO_DEPARTMENTS,
  NO_FACULTIES,
  REMOVE,
  departmentAdded,
  departmentMadeActive,
  departmentMadeInactive,
  departmentRefusal,
  departmentRows,
  departmentStatus,
  departmentStatusTone,
  facultiesNote,
  facultyAdded,
  facultyDisplayName,
  facultyOptions,
  facultyRefusal,
  facultyRemovable,
  facultyRemoved,
  facultySubLine,
  typedFacultyName,
} from "@/modules/platform-structure/drawn"
import type { StructureFaculty } from "@/modules/platform-structure/types"

/**
 * EVERY DRAWN STRING, ASSERTED CHARACTER FOR CHARACTER — B139 §6b and
 * `Programmes.dc.html:37-58`.
 *
 * Without a DOM: these are the sentences, and `StructureTab.test.ts` is what
 * proves they reach the screen.
 *
 * AND THE FOUR THAT ARE AUTHORED. The module has one fenced authored section,
 * for the Code input the canvas does not draw, and the last describe below
 * pins it: the four strings character for character, and — by ENUMERATING the
 * module's own exports rather than grepping for a phrase — that no fifth
 * authored string has appeared and that none of them is a refusal. A blank
 * code and a taken code are the server's to refuse, and those two sentences
 * are what Design still owes.
 */

const faculty = (over: Partial<StructureFaculty> = {}): StructureFaculty => ({
  id: 1,
  name: "Agriculture",
  code: "AGR",
  isActive: true,
  departments: [],
  ...over,
})

const department = (over: Record<string, unknown> = {}) => ({
  id: 10,
  name: "Agricultural Economics",
  code: "AE",
  isActive: true,
  programmes: 0,
  ...over,
})

describe("the ruling's refusals", () => {
  it("quotes all six, verbatim", () => {
    expect(FACULTY_NAME_REQUIRED).toBe("Enter the faculty's name.")
    expect(FACULTY_EXISTS).toBe("That faculty already exists.")
    expect(FACULTY_FIRST).toBe(
      "Add a faculty first — every department sits in one."
    )
    expect(DEPARTMENT_NAME_REQUIRED).toBe("Enter the department's name.")
    expect(DEPARTMENT_FACULTY_REQUIRED).toBe(
      "Choose the faculty it belongs to."
    )
    expect(DEPARTMENT_EXISTS).toBe(
      "That department already exists in this faculty."
    )
  })

  /**
   * THE DASH IS AN EM DASH, U+2014, in the ruling and in the canvas. Asserted
   * by code point so a tidy-up to a hyphen is not invisible in a diff.
   */
  it("uses an em dash in the faculty-first refusal", () => {
    expect(FACULTY_FIRST).toContain("—")
    expect(FACULTY_FIRST).not.toContain(" - ")
  })

  /**
   * THE ONE REFUSAL THE SERVER OWNS IS NOT HERE.
   *
   * "A faculty with departments can't be removed." is raised by the API as
   * FACULTY_HAS_DEPARTMENTS with the sentence in the envelope, and the surface
   * renders the server's words. A second copy in the client is exactly what
   * drifts: this assertion is what stops one being added back.
   */
  it("keeps no copy of the removal refusal the API owns", () => {
    const everything = [
      FACULTY_NAME_REQUIRED,
      FACULTY_EXISTS,
      FACULTY_FIRST,
      DEPARTMENT_NAME_REQUIRED,
      DEPARTMENT_FACULTY_REQUIRED,
      DEPARTMENT_EXISTS,
      NO_FACULTIES,
      NO_DEPARTMENTS,
      DEPARTMENTS_NOTE,
    ].join(" ")

    expect(everything).not.toContain("can't be removed")
  })
})

describe("the empty states", () => {
  it("quotes both, verbatim", () => {
    expect(NO_FACULTIES).toBe("No faculties yet. Add the first one below.")
    expect(NO_DEPARTMENTS).toBe(
      "No departments yet — programmes can't be created until there's one."
    )
  })

  it("uses an em dash in the departments empty state", () => {
    expect(NO_DEPARTMENTS).toContain("—")
  })
})

describe("the toasts", () => {
  it("names the department and the faculty it joined", () => {
    expect(departmentAdded("Agricultural Economics", "Agriculture")).toBe(
      "Agricultural Economics added to the Faculty of Agriculture."
    )
  })

  /** The reassurance is the point: the programmes did not go anywhere. */
  it("says existing programmes keep an inactive department", () => {
    expect(departmentMadeInactive("Soil Science")).toBe(
      "Soil Science made inactive. Existing programmes keep it."
    )
  })

  it("says the other direction too, in the canvas's words", () => {
    expect(departmentMadeActive("Soil Science")).toBe(
      "Soil Science made active."
    )
  })

  it("dresses a faculty's name in both faculty toasts", () => {
    expect(facultyAdded("Law")).toBe("Faculty of Law added.")
    expect(facultyRemoved("Law")).toBe("Faculty of Law removed.")
  })
})

describe("the two cards' standing copy", () => {
  it("draws the drawn titles", () => {
    expect(FACULTIES_TITLE).toBe("Faculties")
    expect(DEPARTMENTS_TITLE).toBe("Departments")
  })

  /** `:41` — a drawn sentence the ruling does not quote. */
  it("names the school in the faculties note", () => {
    expect(facultiesNote("KASU")).toBe(
      "Use KASU's own names. A faculty with departments can't be removed."
    )
  })

  it("stands in for a missing short name", () => {
    expect(facultiesNote("  ")).toBe(
      "Use this institution's own names. A faculty with departments can't be removed."
    )
  })

  /** `:48` — the other drawn sentence that is only in the template. */
  it("draws the departments note", () => {
    expect(DEPARTMENTS_NOTE).toBe(
      "Every programme sits in a department. An inactive one stays on its programmes but can't be chosen for new ones."
    )
  })

  it("draws the four columns in the drawn order", () => {
    expect([...DEPARTMENT_COLUMNS]).toEqual([
      "DEPARTMENT",
      "FACULTY",
      "PROGRAMMES",
      "STATUS",
    ])
  })

  it("draws the drawn placeholders and buttons", () => {
    expect(FACULTY_PLACEHOLDER).toBe("e.g. Agriculture")
    expect(DEPARTMENT_PLACEHOLDER).toBe("e.g. Agricultural Economics")
    expect(ADD_FACULTY).toBe("Add faculty")
    expect(ADD_DEPARTMENT).toBe("Add department")
    expect(REMOVE).toBe("Remove")
  })
})

describe("the Faculty of prefix", () => {
  /** §6b: the prefix is added ON DISPLAY, so the stored name is bare. */
  it("dresses a stored name", () => {
    expect(facultyDisplayName("Agriculture")).toBe("Faculty of Agriculture")
  })

  /**
   * AN OPERATOR READING A LIST OF "Faculty of …" ROWS TYPES THE PREFIX BACK,
   * and the row must not then read "Faculty of Faculty of Agriculture".
   */
  it("strips a prefix the operator typed, in any case", () => {
    expect(typedFacultyName("Faculty of Agriculture")).toBe("Agriculture")
    expect(typedFacultyName("  faculty of  Law ")).toBe("Law")
    expect(typedFacultyName("Agriculture")).toBe("Agriculture")
  })

  /** The space in the pattern is load-bearing: this name survives. */
  it("leaves a faculty genuinely called Faculty of alone", () => {
    expect(typedFacultyName("Faculty of")).toBe("Faculty of")
  })
})

describe("a faculty's sub-line", () => {
  it("counts its departments, singular and plural", () => {
    expect(facultySubLine(1)).toBe("1 department")
    expect(facultySubLine(4)).toBe("4 departments")
  })

  it("says so when it has none", () => {
    expect(facultySubLine(0)).toBe("No departments yet")
  })
})

describe("Remove", () => {
  /** §6b: removable only while it has no departments. */
  it("is offered on an empty faculty", () => {
    expect(facultyRemovable(faculty())).toBe(true)
  })

  it("is withheld as soon as it has one", () => {
    expect(facultyRemovable(faculty({ departments: [department()] }))).toBe(
      false
    )
  })
})

describe("the status cell", () => {
  it("draws the drawn words and tones", () => {
    expect(departmentStatus(true)).toBe("Active")
    expect(departmentStatus(false)).toBe("Inactive")
    expect(departmentStatusTone(true)).toBe("var(--accent)")
    expect(departmentStatusTone(false)).toBe("var(--txt4)")
  })
})

describe("the departments table's rows", () => {
  const faculties = [
    faculty({
      id: 1,
      name: "Agriculture",
      departments: [
        department({ id: 10, name: "Agricultural Economics", programmes: 2 }),
        department({ id: 11, name: "Soil Science", isActive: false }),
      ],
    }),
    faculty({
      id: 2,
      name: "Law",
      departments: [department({ id: 12, name: "Private Law" })],
    }),
  ]

  it("flattens the nested read in the server's order", () => {
    expect(departmentRows(faculties).map((row) => row.name)).toEqual([
      "Agricultural Economics",
      "Soil Science",
      "Private Law",
    ])
  })

  it("dresses each row's faculty for the FACULTY column", () => {
    expect(departmentRows(faculties).map((row) => row.facultyLabel)).toEqual([
      "Faculty of Agriculture",
      "Faculty of Agriculture",
      "Faculty of Law",
    ])
  })

  /**
   * AN INACTIVE DEPARTMENT IS IN THE TABLE. §6b's promise is that it STAYS on
   * its programmes; a table that hid it would assert the opposite and leave no
   * way back from Inactive.
   */
  it("keeps the inactive ones, with their programme counts", () => {
    const rows = departmentRows(faculties)

    expect(rows[1]?.isActive).toBe(false)
    expect(rows[0]?.programmes).toBe(2)
  })

  it("is empty for a school with faculties and no departments", () => {
    expect(departmentRows([faculty()])).toEqual([])
  })
})

describe("the faculty select", () => {
  it("offers every faculty, dressed, behind the chooser", () => {
    expect(facultyOptions([faculty({ id: 3, name: "Law" })])).toEqual([
      { value: "", label: CHOOSE_A_FACULTY },
      { value: "3", label: "Faculty of Law" },
    ])
  })

  /** `:238` — with none, the first option gives the instruction itself. */
  it("says to add one first when there are none", () => {
    expect(facultyOptions([])).toEqual([
      { value: "", label: ADD_A_FACULTY_FIRST },
    ])
    expect(CHOOSE_A_FACULTY).toBe("Choose a faculty")
    expect(ADD_A_FACULTY_FIRST).toBe("Add a faculty first")
  })

  /**
   * AN INACTIVE FACULTY IS STILL OFFERED. §6b gives a faculty no active state
   * and the card draws none, so there is nothing here to filter on — and the
   * school's own portal can deactivate one.
   */
  it("does not filter on a state the card does not draw", () => {
    expect(facultyOptions([faculty({ isActive: false })])).toHaveLength(2)
  })
})

describe("the add-faculty refusal, in the drawn order", () => {
  it("asks for a name first", () => {
    expect(facultyRefusal("   ", [])).toBe(FACULTY_NAME_REQUIRED)
  })

  it("refuses a duplicate, whatever its case", () => {
    expect(facultyRefusal("agriculture", [faculty()])).toBe(FACULTY_EXISTS)
    expect(facultyRefusal("Faculty of Agriculture", [faculty()])).toBe(
      FACULTY_EXISTS
    )
  })

  it("passes a new name", () => {
    expect(facultyRefusal("Law", [faculty()])).toBeNull()
  })
})

describe("the add-department refusal, in the drawn order", () => {
  const faculties = [
    faculty({
      id: 1,
      departments: [department({ name: "Agricultural Economics" })],
    }),
    faculty({ id: 2, name: "Law", departments: [] }),
  ]

  it("asks for a faculty before anything else", () => {
    expect(departmentRefusal("", null, [])).toBe(FACULTY_FIRST)
  })

  it("asks for the name second", () => {
    expect(departmentRefusal("  ", 1, faculties)).toBe(DEPARTMENT_NAME_REQUIRED)
  })

  it("asks which faculty third", () => {
    expect(departmentRefusal("Soil Science", null, faculties)).toBe(
      DEPARTMENT_FACULTY_REQUIRED
    )
  })

  it("refuses a duplicate within the faculty", () => {
    expect(departmentRefusal("agricultural economics", 1, faculties)).toBe(
      DEPARTMENT_EXISTS
    )
  })

  /**
   * PER FACULTY, WHICH IS WHAT THE SENTENCE SAYS. Two faculties may each have
   * a department of the same name, and a school-wide check would refuse the
   * second one.
   */
  it("allows the same name in another faculty", () => {
    expect(departmentRefusal("Agricultural Economics", 2, faculties)).toBeNull()
  })

  it("passes a new name in a chosen faculty", () => {
    expect(departmentRefusal("Soil Science", 1, faculties)).toBeNull()
  })
})

describe("the authored section — the Code box the canvas does not draw", () => {
  /** The exact four, and the two placeholders follow the drawn "e.g. …". */
  it("authors two placeholders in the drawn pattern and the school's convention", () => {
    expect(FACULTY_CODE_PLACEHOLDER).toBe("e.g. AGR")
    expect(DEPARTMENT_CODE_PLACEHOLDER).toBe("e.g. AEC")

    /* The pattern is the drawn boxes' own. */
    for (const placeholder of [FACULTY_PLACEHOLDER, DEPARTMENT_PLACEHOLDER]) {
      expect(placeholder.startsWith("e.g. ")).toBe(true)
    }

    /* And the examples are three letters, as SCI and CSC are. */
    for (const placeholder of [
      FACULTY_CODE_PLACEHOLDER,
      DEPARTMENT_CODE_PLACEHOLDER,
    ]) {
      expect(placeholder.startsWith("e.g. ")).toBe(true)
      expect(placeholder.slice("e.g. ".length)).toMatch(/^[A-Z]{3}$/)
    }
  })

  /**
   * THE TWO ACCESSIBLE NAMES ARE DISTINCT, which is not cosmetic: the two
   * boxes are the only controls on this screen with no visible label, and one
   * name on both would leave a keyboard or screen-reader operator unable to
   * tell the faculty row's from the department row's.
   */
  it("authors a distinct accessible name for each box", () => {
    expect(FACULTY_CODE_LABEL).toBe("Faculty code")
    expect(DEPARTMENT_CODE_LABEL).toBe("Department code")
    expect(FACULTY_CODE_LABEL).not.toBe(DEPARTMENT_CODE_LABEL)
  })

  /**
   * NO REFUSAL WAS AUTHORED FOR THE CODE, and this enumerates rather than
   * phrase-matches: every string this module exports is read, and the only
   * ones that mention a code at all are the two accessible names. A
   * "Enter the faculty's code." or a copy of "The code has already been
   * taken." reddens here by appearing in this list, whatever it is named.
   */
  it("authors no sentence about the code — both refusals are the server's", () => {
    const mentioningCode = Object.entries(drawn)
      .filter(([, value]) => typeof value === "string" && /code/i.test(value))
      .map(([name]) => name)
      .sort()

    expect(mentioningCode).toEqual([
      "DEPARTMENT_CODE_LABEL",
      "FACULTY_CODE_LABEL",
    ])
  })

  /**
   * AND THE AUTHORED SECTION HAS NOT GROWN. Four strings were sanctioned for
   * this control; a fifth is authored copy nobody approved, so the whole set
   * of `*_CODE_*` exports is pinned by name.
   */
  it("authors exactly four strings for the box and no more", () => {
    expect(
      Object.keys(drawn)
        .filter((name) => name.includes("_CODE_"))
        .sort()
    ).toEqual([
      "DEPARTMENT_CODE_LABEL",
      "DEPARTMENT_CODE_PLACEHOLDER",
      "FACULTY_CODE_LABEL",
      "FACULTY_CODE_PLACEHOLDER",
    ])
  })

  /** The drawn refusals are untouched by any of this. */
  it("leaves the drawn refusals saying nothing about a code", () => {
    for (const refusal of [
      FACULTY_NAME_REQUIRED,
      FACULTY_EXISTS,
      FACULTY_FIRST,
      DEPARTMENT_NAME_REQUIRED,
      DEPARTMENT_FACULTY_REQUIRED,
      DEPARTMENT_EXISTS,
    ]) {
      expect(refusal.toLowerCase()).not.toContain("code")
    }
  })
})
