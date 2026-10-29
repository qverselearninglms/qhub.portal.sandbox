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
  codeAlreadyUsed,
  codeHelper,
  codeRefusal,
  codeToSend,
} from "@/modules/platform-structure/drawn"
import type { StructureFaculty } from "@/modules/platform-structure/types"

/**
 * EVERY DRAWN STRING, ASSERTED CHARACTER FOR CHARACTER — B139 §6b and
 * `Programmes.dc.html:37-58`.
 *
 * Without a DOM: these are the sentences, and `StructureTab.test.ts` is what
 * proves they reach the screen.
 *
 * AND THE TWO THAT ARE STILL AUTHORED. This used to be four, with a note
 * that "a blank code and a taken code are the server's to refuse, and those
 * two sentences are what Design still owes". B142 §2 and §3 delivered them —
 * "Add a code.", "Keep the code to 10 characters or fewer." and the three
 * holder-naming sentences — and replaced both placeholders with its own. So
 * the fence now holds only the two accessible names, which §2 did not give
 * because neither box has a visible label.
 *
 * The last describe below still ENUMERATES the module's own exports rather
 * than grepping for a phrase, so a fifth authored string cannot appear
 * unnoticed.
 */

/*
 * THE FIXTURE STORES THE WHOLE NAME — B142 §4. It used to be "Agriculture",
 * because §6b stored the bare name and added "Faculty of" on display. §4
 * overturned that: `faculties.name` now holds what the school's own dialog
 * collects, prefix and all. A fixture left bare would make every label
 * assertion below pass against a convention production no longer has.
 */
const faculty = (over: Partial<StructureFaculty> = {}): StructureFaculty => ({
  id: 1,
  name: "Faculty of Agriculture",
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
    expect(
      departmentAdded("Agricultural Economics", "Faculty of Agriculture")
    ).toBe("Agricultural Economics added to Faculty of Agriculture.")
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
    /* §4 — the prefix moved into the operand; the rendering is unchanged. */
    expect(facultyAdded("Faculty of Law")).toBe("Faculty of Law added.")
    expect(facultyRemoved("Faculty of Law")).toBe("Faculty of Law removed.")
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
    /* B142 §4 — the whole name, see the Code box block below. */
    expect(FACULTY_PLACEHOLDER).toBe("e.g. Faculty of Science")
    expect(DEPARTMENT_PLACEHOLDER).toBe("e.g. Agricultural Economics")
    expect(ADD_FACULTY).toBe("Add faculty")
    expect(ADD_DEPARTMENT).toBe("Add department")
    expect(REMOVE).toBe("Remove")
  })
})

describe("the faculty name, after B142 §4 overturned the prefix rule", () => {
  /**
   * THE DISPLAY DRESSES NOTHING NOW, and this is the assertion that catches a
   * revert. §6b stored "Science" and rendered "Faculty of Science"; the
   * school's own dialog collects "Faculty of Science" into the same column
   * (`FacultyFormDialog.tsx:101`), so a school-created faculty rendered as
   * "Faculty of Faculty of Science". §4 keeps the school's convention.
   */
  it("returns the stored name unchanged", () => {
    expect(facultyDisplayName("Faculty of Agriculture")).toBe(
      "Faculty of Agriculture"
    )
  })

  /**
   * AND THE POINT OF §4 IS THE NAMES NO PREFIX RULE COULD HAVE SERVED.
   * "'Faculty of' was never universal: colleges and schools exist, and a
   * blanket prefix was wrong for them too." Under §6b a College of Medicine
   * could only be stored as "Medicine" and would have displayed as "Faculty
   * of Medicine" — wrong, and unfixable from the display side.
   */
  it("carries a college or a school through intact", () => {
    expect(facultyDisplayName("College of Medicine")).toBe(
      "College of Medicine"
    )
    expect(facultyDisplayName("School of Postgraduate Studies")).toBe(
      "School of Postgraduate Studies"
    )
  })

  /**
   * THE STRIP IS GONE. `typedFacultyName()` removed a leading "Faculty of "
   * from what the operator typed, which under §4 would store "Science" for a
   * faculty correctly called "Faculty of Science" and make the console's rows
   * disagree with the school's own. It is deleted rather than neutered, so
   * this asserts the module no longer exports it at all.
   */
  it("no longer exports a strip", async () => {
    const drawn = await import("@/modules/platform-structure/drawn")

    expect("typedFacultyName" in drawn).toBe(false)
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
      name: "Faculty of Agriculture",
      departments: [
        department({ id: 10, name: "Agricultural Economics", programmes: 2 }),
        department({ id: 11, name: "Soil Science", isActive: false }),
      ],
    }),
    faculty({
      id: 2,
      name: "Faculty of Law",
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
    expect(
      facultyOptions([faculty({ id: 3, name: "Faculty of Law" })])
    ).toEqual([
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
    expect(facultyRefusal("faculty of agriculture", [faculty()], "X")).toBe(
      FACULTY_EXISTS
    )
    expect(facultyRefusal("Faculty of Agriculture", [faculty()], "X")).toBe(
      FACULTY_EXISTS
    )
  })

  /**
   * AND A BARE NAME IS NO LONGER THE SAME FACULTY. Under §6b "Agriculture"
   * and "Faculty of Agriculture" both normalised to "Agriculture", so either
   * was refused as a duplicate. §4 compares the stored name as typed, so a
   * school that really has both — which the school's own screen permits,
   * since nothing there strips either — gets two rows and the console says so.
   */
  it("compares the whole name, so a bare one is a different faculty", () => {
    expect(facultyRefusal("Agriculture", [faculty()], "AGR2")).toBeNull()
  })

  it("passes a new name with a code", () => {
    expect(facultyRefusal("Faculty of Law", [faculty()], "LAW")).toBeNull()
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
    expect(
      departmentRefusal("Agricultural Economics", 2, faculties, "AE2")
    ).toBeNull()
  })

  it("passes a new name in a chosen faculty", () => {
    expect(departmentRefusal("Soil Science", 1, faculties, "SOI")).toBeNull()
  })
})

describe("the Code box, drawn by B142 §2 and §3", () => {
  /**
   * THE PLACEHOLDERS ARE DESIGN'S NOW, and they are the two examples the
   * estate already documents: the school's own faculty dialog says "e.g.,
   * Faculty of Science (code: SCI)" with the box reading `SCI`, and the
   * department dialog's are "Department of Computer Science (code: CSC)" and
   * `CSC`. Ours were "e.g. AGR" and "e.g. AEC".
   */
  it("places the two examples the estate already documents", () => {
    expect(FACULTY_CODE_PLACEHOLDER).toBe("e.g. SCI")
    expect(DEPARTMENT_CODE_PLACEHOLDER).toBe("e.g. CSC")

    for (const placeholder of [
      FACULTY_PLACEHOLDER,
      DEPARTMENT_PLACEHOLDER,
      FACULTY_CODE_PLACEHOLDER,
      DEPARTMENT_CODE_PLACEHOLDER,
    ]) {
      expect(placeholder.startsWith("e.g. ")).toBe(true)
    }
  })

  /**
   * AND THE NAME BOX NOW SHOWS THE PREFIX — B142 §4. "e.g. Faculty of
   * Science", not "e.g. Agriculture": the placeholder is what tells an
   * operator the whole name is wanted, and under §4 it is the only thing that
   * does.
   */
  it("shows the whole name in the faculty placeholder", () => {
    expect(FACULTY_PLACEHOLDER).toBe("e.g. Faculty of Science")

    /*
     * THE DEPARTMENT'S IS UNCHANGED, because §4 changed only the faculty
     * convention — "Departments: unchanged, bare name, no prefix anywhere".
     * So this stays §6b's drawn example and is asserted so that a tidy-up
     * does not make the pair "consistent" by changing drawn copy.
     */
    expect(DEPARTMENT_PLACEHOLDER).toBe("e.g. Agricultural Economics")
  })

  /** §2's two refusals, and the order between them. */
  it("asks for a code, then bounds it", () => {
    expect(codeRefusal("")).toBe("Add a code.")
    expect(codeRefusal("   ")).toBe("Add a code.")
    expect(codeRefusal("SCI")).toBeNull()
    expect(codeRefusal("ABCDEFGHIJ")).toBeNull()
    expect(codeRefusal("ABCDEFGHIJK")).toBe(
      "Keep the code to 10 characters or fewer."
    )
  })

  /**
   * THE CODE REFUSAL IS LAST IN BOTH ROWS, which one error slot makes a real
   * decision rather than an ordering detail. A blank name AND a blank code
   * must show the name's sentence: the name is the field the row is named for
   * and the one the operator filled first.
   */
  it("lets the name's refusal win when both are wrong", () => {
    expect(facultyRefusal("", [], "")).toBe(FACULTY_NAME_REQUIRED)
    expect(departmentRefusal("", 1, [faculty()], "")).toBe(
      DEPARTMENT_NAME_REQUIRED
    )

    /* And with the name good, the code's sentence is reached. */
    expect(facultyRefusal("Faculty of Law", [], "")).toBe("Add a code.")
    expect(departmentRefusal("Private Law", 1, [faculty()], "")).toBe(
      "Add a code."
    )
  })

  /**
   * §3's THREE SENTENCES, and which one applies is decided by what the server
   * could read — not by the caller.
   */
  it("names the holder for a faculty", () => {
    expect(
      codeAlreadyUsed(
        { subject: "faculty", value: "SCI", holder: "Faculty of Science" },
        "ESUT"
      )
    ).toBe("SCI is already used by Faculty of Science.")
  })

  it("names the holder and its faculty for a department", () => {
    expect(
      codeAlreadyUsed(
        {
          subject: "department",
          value: "CSC",
          holder: "Computer Science",
          holderFaculty: "Faculty of Science",
        },
        "ESUT"
      )
    ).toBe("CSC is already used by Computer Science, in Faculty of Science.")
  })

  /**
   * THE FALLBACK IS FOR THE RACE, where the holding row was removed between
   * the server's check and this render. It is the only one of the three that
   * needs the school's short name.
   */
  it("falls back to naming the school when the holder cannot be read", () => {
    expect(codeAlreadyUsed({ subject: "faculty", value: "SCI" }, "ESUT")).toBe(
      "Another faculty at ESUT already uses SCI."
    )

    expect(
      codeAlreadyUsed({ subject: "department", value: "CSC", holder: "" }, null)
    ).toBe("Another department at this institution already uses CSC.")
  })

  /**
   * AND A DEPARTMENT WHOSE FACULTY IS UNREADABLE TAKES THE SHORTER SENTENCE
   * rather than one ending ", in .". `holderFaculty` comes from a LEFT JOIN,
   * so a department whose faculty row has gone answers null for it.
   */
  it("drops the faculty clause rather than leaving it empty", () => {
    expect(
      codeAlreadyUsed(
        { subject: "department", value: "CSC", holder: "Computer Science" },
        "ESUT"
      )
    ).toBe("CSC is already used by Computer Science.")
  })

  /**
   * WITH NO CODE THERE IS NO SENTENCE. All three name the code, so an
   * envelope missing `value` cannot compose any of them and the caller shows
   * §3's unmapped sentence instead of "is already used by Faculty of
   * Science.".
   */
  it("returns null when the code itself is missing", () => {
    expect(
      codeAlreadyUsed({ subject: "faculty", holder: "X" }, "ESUT")
    ).toBeNull()
    expect(codeAlreadyUsed({}, "ESUT")).toBeNull()
  })

  /** §2's helper line, which is where the permanence warning lives. */
  it("warns that the code is permanent, in the helper line", () => {
    expect(codeHelper("ESUT")).toBe(
      "The short code ESUT uses on transcripts and timetables. It can't be changed later."
    )

    expect(codeHelper(null)).toContain("this institution")
    expect(codeHelper("")).toContain("this institution")

    /*
     * THE WARNING IS THE REASON THIS LINE EXISTS. §5 makes the server refuse
     * a change, so this sentence is the only thing that tells an operator
     * before they commit to a value they cannot take back.
     */
    expect(codeHelper("ESUT")).toContain("can't be changed later")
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
   * AND THE AUTHORED SECTION HAS SHRUNK TO TWO, which is the point of §2
   * landing: both placeholders became Design's. Enumerated by name rather
   * than phrase-matched, so a third authored string cannot appear unnoticed.
   */
  it("leaves exactly two authored strings for the box", () => {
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

  /** The drawn name refusals still say nothing about a code. */
  it("keeps the name refusals about names", () => {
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

describe("codeToSend — B144 §B3's guarantee on the wire", () => {
  /**
   * SEPARATE FROM THE BOX, AND THAT IS THE POINT. The console's code box
   * uppercases as you type (§B3's own clause), so the same call written inline
   * at the two mutate sites was unobservable through any render: a mutant that
   * deleted it survived every test in the module. The guarantee is what a
   * paste the change handler never saw, or a control that set the state
   * directly, would otherwise break.
   */
  it("uppercases whatever it is handed", () => {
    expect(codeToSend("agric")).toBe("AGRIC")
    expect(codeToSend("Csc")).toBe("CSC")
    expect(codeToSend("SCI")).toBe("SCI")
  })

  /** Trimmed, to agree with `codeRefusal()`, which validates the trimmed value. */
  it("trims, so a code is not stored with the spaces the check ignored", () => {
    expect(codeToSend("  csc  ")).toBe("CSC")
    expect(codeRefusal("  csc  ")).toBeNull()
  })

  /** §B3: "any characters up to 10; 'CSC-BSC' stays legal." */
  it("filters nothing out", () => {
    expect(codeToSend("csc-bsc")).toBe("CSC-BSC")
    expect(codeToSend("b.sc/1")).toBe("B.SC/1")
  })
})
