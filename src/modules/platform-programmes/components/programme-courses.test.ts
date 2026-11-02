import { describe, expect, it } from "vitest"

import {
  COHORT_LIST_HEADING,
  COHORT_NOTE,
  LEVEL_SET_ON_THE_COURSE,
  OFF_LADDER_NOTE,
  SEMESTER_NOT_SET,
  addCourseRefusal,
  assignableLecturers,
  courseSemesterTone,
  coursesEmptyLine,
  lecturerFacultyTail,
  nextSemester,
  normalisedCourseCode,
  offLadderCourseLine,
  offLadderHeading,
  courseAcceptsLecturers,
  courseLecturerLabel,
  courseSemesterLabel,
  programmeCourseSummary,
  programmeCoursesAt,
  programmeLevelChips,
} from "@/modules/platform-programmes/components/programme-courses"
import type {
  ProgrammeCourse,
  ProgrammeCourseLadder,
} from "@/modules/platform-programmes/types"

const aCourse = (over: Partial<ProgrammeCourse> = {}): ProgrammeCourse =>
  ({
    id: 1,
    courseId: 11,
    code: "MCB 101",
    title: "Introductory Microbiology",
    creditUnits: 3,
    curriculumSemester: 1,
    isRequired: true,
    levelId: 100,
    levelName: "100 Level",
    otherProgrammeCount: 0,
    offeringId: 55,
    lecturers: [],
    hasNoLecturer: true,
    ...over,
  }) as ProgrammeCourse

const aLadder = (
  over: Partial<ProgrammeCourseLadder> = {}
): ProgrammeCourseLadder =>
  ({
    usesLevels: true,
    courseCount: 2,
    unitTotal: 6,
    withoutLecturerCount: 1,
    levels: [
      {
        id: 100,
        name: "100 Level",
        numericValue: 100,
        courseCount: 2,
        courses: [aCourse(), aCourse({ id: 2, code: "BIO 101" })],
      },
      {
        id: 200,
        name: "200 Level",
        numericValue: 200,
        courseCount: 0,
        courses: [],
      },
    ],
    coursesOutsideTheLadder: [],
    ...over,
  }) as ProgrammeCourseLadder

describe("the card's summary line", () => {
  it("reads courses, units and the lecturer gap", () => {
    expect(programmeCourseSummary(aLadder())).toBe(
      "2 courses · 6 units · 1 without a lecturer"
    )
  })

  /**
   * "ALL ASSIGNED" IS A DIFFERENT SENTENCE, not "0 without a lecturer" — which
   * would read as a complaint about nothing.
   */
  it("says all assigned when none are missing", () => {
    expect(programmeCourseSummary(aLadder({ withoutLecturerCount: 0 }))).toBe(
      "2 courses · 6 units · all assigned"
    )
  })

  it("is singular at one course and one unit", () => {
    expect(
      programmeCourseSummary(
        aLadder({ courseCount: 1, unitTotal: 1, withoutLecturerCount: 0 })
      )
    ).toBe("1 course · 1 unit · all assigned")
  })

  /** An empty programme still reads as a sentence. */
  it("reads for a programme with nothing in it", () => {
    expect(
      programmeCourseSummary(
        aLadder({ courseCount: 0, unitTotal: 0, withoutLecturerCount: 0 })
      )
    ).toBe("0 courses · 0 units · all assigned")
  })
})

describe("the level chips", () => {
  it("draws one per rung with its count", () => {
    expect(programmeLevelChips(aLadder(), null).map((c) => c.label)).toEqual([
      "100 Level · 2",
      "200 Level · 0",
    ])
  })

  /**
   * THE FIRST RUNG IS ACTIVE WHEN NOTHING IS CHOSEN. The canvas's initial `lv`
   * is its first level, so a chip row with nothing selected would draw an
   * empty table under it on arrival.
   */
  it("activates the first rung by default", () => {
    const chips = programmeLevelChips(aLadder(), null)

    expect(chips.filter((c) => c.active).map((c) => c.id)).toEqual([100])
  })

  it("activates the chosen rung instead", () => {
    const chips = programmeLevelChips(aLadder(), 200)

    expect(chips.filter((c) => c.active).map((c) => c.id)).toEqual([200])
  })

  /**
   * KEYED BY ID, NOT BY NAME. The tenant ladder is not canonical —
   * `POST /academic/levels` validates neither against a list nor a step, so
   * two rungs can share a name. None shares an id, and a chip row that
   * highlighted both would be reading the wrong field.
   */
  it("tells two rungs with the same name apart", () => {
    const chips = programmeLevelChips(
      aLadder({
        levels: [
          {
            id: 100,
            name: "100 Level",
            numericValue: 100,
            courseCount: 0,
            courses: [],
          },
          {
            id: 101,
            name: "100 Level",
            numericValue: 100,
            courseCount: 0,
            courses: [],
          },
        ],
      }),
      101
    )

    expect(chips.filter((c) => c.active).map((c) => c.id)).toEqual([101])
  })

  /** A cohort programme has no ladder, so it has no chips. */
  it("draws nothing for a programme with no levels", () => {
    expect(
      programmeLevelChips(aLadder({ usesLevels: false, levels: [] }), null)
    ).toEqual([])
  })
})

describe("the courses at a rung", () => {
  it("answers the chosen rung's courses", () => {
    expect(programmeCoursesAt(aLadder(), 200)).toEqual([])
    expect(programmeCoursesAt(aLadder(), 100).map((c) => c.code)).toEqual([
      "MCB 101",
      "BIO 101",
    ])
  })

  /** Nothing chosen means the first rung, matching the chips' default. */
  it("falls back to the first rung", () => {
    expect(programmeCoursesAt(aLadder(), null).map((c) => c.code)).toEqual([
      "MCB 101",
      "BIO 101",
    ])
  })

  /** A stale level id must not throw or show another rung's courses. */
  it("survives a rung that is no longer there", () => {
    expect(programmeCoursesAt(aLadder(), 999).map((c) => c.code)).toEqual([
      "MCB 101",
      "BIO 101",
    ])
  })

  it("answers nothing when there are no levels at all", () => {
    expect(programmeCoursesAt(aLadder({ levels: [] }), null)).toEqual([])
  })
})

describe("the semester label", () => {
  it("reads 1st and 2nd", () => {
    expect(courseSemesterLabel(1)).toBe("1st")
    expect(courseSemesterLabel(2)).toBe("2nd")
  })

  /**
   * NULL IS NEITHER. `courses.curriculum_semester` is nullable and the
   * canvas's `c.sem === 1 ? "1st" : "2nd"` turns every null into a confident
   * "2nd" — a semester the row does not have, asserted to an operator who
   * cannot tell it is a guess.
   */
  it("does not claim a semester the row has not got", () => {
    expect(courseSemesterLabel(null)).toBe("—")
    expect(courseSemesterLabel(null)).not.toBe("2nd")
  })
})

describe("the lecturer chip", () => {
  it("is the name", () => {
    expect(courseLecturerLabel({ name: "Dr. Amina Yusuf" })).toBe(
      "Dr. Amina Yusuf"
    )
  })

  /**
   * `name` is `trim(first_name.' '.last_name)` server-side, so a row with
   * neither arrives as an empty string and an empty chip is unreadable.
   */
  it("says something when the name is empty", () => {
    expect(courseLecturerLabel({ name: "   " })).toBe("Unnamed lecturer")
  })
})

describe("the assignable lecturers", () => {
  const roster = [
    { id: 9, name: "Dr. Amina Yusuf", faculty: "Science" },
    { id: 10, name: "Dr. Tunde Ojo", faculty: "Engineering" },
    { id: 11, name: "Mrs. Ladi Audu", faculty: null },
  ]

  it("offers everyone not already on the course", () => {
    const course = aCourse({
      lecturers: [
        {
          lecturerId: 9,
          name: "Dr. Amina Yusuf",
          designation: null,
          role: "PRIMARY",
          facultyName: "Science",
          isCrossFaculty: false,
        },
      ],
      hasNoLecturer: false,
    })

    expect(
      assignableLecturers(course, roster, "Science").map((o) => o.id)
    ).toEqual([10, 11])
  })

  it("suffixes the faculty only for somebody teaching in from outside", () => {
    const offered = assignableLecturers(aCourse(), roster, "Science")

    expect(offered.map((o) => o.label)).toEqual([
      "Dr. Amina Yusuf",
      "Dr. Tunde Ojo · Engineering",
      "Mrs. Ladi Audu",
    ])
  })

  /**
   * THE COMMON PRODUCTION CASE: the programme has no faculty, because
   * `programs.department_id` is nullable and the shipped wizard sets none. The
   * canvas's bare `l.faculty === p.faculty` would suffix EVERY lecturer; "from
   * another faculty" is not a claim that can be made when there is no faculty
   * to be outside of, which is the rule the server itself applies.
   */
  it("suffixes nobody when the programme has no faculty", () => {
    const offered = assignableLecturers(aCourse(), roster, null)

    expect(offered.map((o) => o.label)).toEqual([
      "Dr. Amina Yusuf",
      "Dr. Tunde Ojo",
      "Mrs. Ladi Audu",
    ])
    expect(offered.some((o) => o.label.includes("·"))).toBe(false)
  })

  /**
   * A ROW MISSING `faculty` NEVER LABELS ITSELF "· undefined".
   *
   * The type says `string | null` so this is defence — but `!== null` admits
   * `undefined`, and a fixture omitting the key printed exactly that into an
   * option label on screen before the check was tightened.
   */
  it("never prints undefined as a faculty", () => {
    const offered = assignableLecturers(
      aCourse(),
      [{ id: 12, name: "Dr. Rukayya Bawa" } as never],
      "Science"
    )

    expect(offered.map((o) => o.label)).toEqual(["Dr. Rukayya Bawa"])
    expect(offered[0]?.label).not.toContain("undefined")
  })

  /** An empty-string faculty is not a faculty either. */
  it("treats a blank faculty as none", () => {
    expect(
      assignableLecturers(
        aCourse(),
        [{ id: 12, name: "Dr. Rukayya Bawa", faculty: "  " }],
        "Science"
      ).map((o) => o.label)
    ).toEqual(["Dr. Rukayya Bawa"])
  })

  it("offers nobody when everyone is already on it", () => {
    const course = aCourse({
      lecturers: roster.map((row) => ({
        lecturerId: row.id,
        name: row.name,
        designation: null,
        role: "PRIMARY",
        facultyName: row.faculty,
        isCrossFaculty: false,
      })),
      hasNoLecturer: false,
    })

    expect(assignableLecturers(course, roster, "Science")).toEqual([])
  })
})

describe("whether a course can take a lecturer at all", () => {
  it("can when it is offered this semester", () => {
    expect(courseAcceptsLecturers(aCourse({ offeringId: 55 }))).toBe(true)
  })

  /**
   * AN ASSIGNMENT IS TO AN OFFERING, so a course nobody is teaching this
   * semester has nothing to attach one to. The control is absent rather than
   * present and failing — the state has no drawn treatment, which the backlog
   * records.
   */
  it("cannot when it is not offered", () => {
    expect(courseAcceptsLecturers(aCourse({ offeringId: null }))).toBe(false)
  })
})

/**
 * B107 ruling 4 — the courses card's two empty states and the cohort note.
 *
 * The mounted assertions live in ProgrammesTab.test.tsx; these pin the
 * sentences themselves, which is where the module keeps its copy.
 */
describe("the empty state under the course table", () => {
  const byLevel = {
    usesLevels: true,
    courseCount: 0,
    unitTotal: 0,
    withoutLecturerCount: 0,
    coursesOutsideTheLadder: [],
    levels: [
      {
        id: 1,
        name: "100 Level",
        numericValue: 100,
        courseCount: 0,
        courses: [],
      },
      {
        id: 2,
        name: "200 Level",
        numericValue: 200,
        courseCount: 0,
        courses: [],
      },
    ],
  }

  it("names the active rung", () => {
    expect(coursesEmptyLine(byLevel, 2)).toBe("No courses at 200 Level yet.")
  })

  /** The chips default to the first rung, and so does this. */
  it("names the first rung when none is active", () => {
    expect(coursesEmptyLine(byLevel, null)).toBe("No courses at 100 Level yet.")
  })

  /**
   * A cohort programme has no rungs, so the sentence cannot name one — and
   * must not fall through to naming the first of an empty list.
   */
  it("names the cohort instead of a level", () => {
    expect(
      coursesEmptyLine({ ...byLevel, usesLevels: false, levels: [] }, null)
    ).toBe("No courses in this cohort yet.")
  })

  /**
   * THE FLAG DECIDES, NOT THE EMPTINESS. A ladder that said cohort while
   * carrying rungs would still be a cohort — naming one of its rungs would
   * contradict the note drawn above the table.
   */
  it("names the cohort even if rungs somehow arrived with it", () => {
    expect(coursesEmptyLine({ ...byLevel, usesLevels: false }, 2)).toBe(
      "No courses in this cohort yet."
    )
  })

  it("falls back to this level when the ladder has not loaded", () => {
    expect(coursesEmptyLine(undefined, 2)).toBe("No courses at this level yet.")
  })

  it("falls back rather than naming the wrong rung for an unknown id", () => {
    expect(coursesEmptyLine({ ...byLevel, levels: [] }, 99)).toBe(
      "No courses at this level yet."
    )
  })

  /**
   * RULINGS_B158 §5 REPLACED B107 ruling 4's wording, and the bundle states
   * its own precedence. Pinned on the exact string because that is the whole
   * point of the assertion: a `toContain` would still pass against the
   * superseded sentence, which is the one failure this test exists to catch.
   */
  it("holds B158 §5's cohort note and not the superseded one", () => {
    expect(COHORT_NOTE).toBe(
      "Cohort programme · no levels. Courses are listed in the order they're taught."
    )
    expect(COHORT_NOTE).not.toContain("runs as a cohort")
  })

  it("heads a cohort programme's list, which has no chip to head it", () => {
    expect(COHORT_LIST_HEADING).toBe("Courses")
  })
})

/** B107 ruling 15 — the course row's chips and cells. */
describe("the cross-faculty chip tail", () => {
  it("trails the faculty when the server says cross-faculty", () => {
    expect(
      lecturerFacultyTail({ facultyName: "Science", isCrossFaculty: true })
    ).toBe("Science")
  })

  /**
   * `isCrossFaculty` IS THE SERVER'S ANSWER. It is stricter than comparing the
   * two faculties here would be — a programme with no faculty has nothing to
   * be outside of, and most production programmes have none.
   */
  it("trails nothing when the lecturer is in the programme's own faculty", () => {
    expect(
      lecturerFacultyTail({ facultyName: "Science", isCrossFaculty: false })
    ).toBe("")
  })

  it("trails nothing rather than a dangling separator with no faculty", () => {
    expect(
      lecturerFacultyTail({ facultyName: null, isCrossFaculty: true })
    ).toBe("")
  })
})

describe("the semester cycle", () => {
  it("goes first to second", () => {
    expect(nextSemester(1)).toBe(2)
  })

  it("goes second back to first", () => {
    expect(nextSemester(2)).toBe(1)
  })

  /**
   * NULL ENTERS THE CYCLE AND NOTHING LEAVES IT. "Not set" is a real stored
   * state, but the cycle is the way out of it — tapping through must never
   * return a course to unknown.
   */
  it("enters the cycle at first from not set", () => {
    expect(nextSemester(null)).toBe(1)
  })

  it("never answers null", () => {
    expect([null, 1, 2].map(nextSemester)).toEqual([1, 2, 1])
  })

  it("warns the unset cell and not a set one", () => {
    expect(courseSemesterTone(null)).toBe("var(--warn)")
    expect(courseSemesterTone(1)).toBe("var(--txt2)")
    expect(courseSemesterTone(2)).toBe("var(--txt2)")
  })

  /**
   * A VALUE THE COLUMN CANNOT HOLD is still not a semester. `in:1,2` is the
   * rule, so 3 can only arrive from a corrupted row — and "Not set" is the
   * honest reading of a number that names no semester.
   */
  it("warns a value that is not a semester at all", () => {
    expect(courseSemesterTone(3)).toBe("var(--warn)")
  })

  it("holds the ruling's words for an unset semester", () => {
    expect(SEMESTER_NOT_SET).toBe("Not set")
  })
})

describe("courses outside the ladder", () => {
  it("heads the box with the count", () => {
    expect(offLadderHeading(3)).toBe("Not on any level · 3")
  })

  /** B108 ruling 4 — both sentences, the second saying why there is no control. */
  it("explains why they matter and why nothing can be done here", () => {
    expect(OFF_LADDER_NOTE).toBe(
      "Linked to this programme but placed at no level, so no student is registered for them. A course's level is set on the course itself, which other programmes share, so it can't be changed here."
    )
  })

  it("says the level is set on the course, not which level it is", () => {
    expect(LEVEL_SET_ON_THE_COURSE).toBe("Level set on the course")
  })

  it("reads the row as title · units", () => {
    expect(
      offLadderCourseLine({ title: "Advanced Virology", creditUnits: 4 })
    ).toBe("Advanced Virology · 4 units")
  })
})

/**
 * THE ADD ROW'S REFUSALS — S8.15, and the reason a programme could not be
 * opened from the console at all.
 *
 * A programme needs a course on its first level before it can be approved, and
 * the only way to put one there was the bulk course import. A pilot school with
 * one programme could be provisioned, clear every other go-live clause, and
 * never open it.
 *
 * Every sentence below is the canvas's (`Programmes.dc.html`'s `nc.add`),
 * copied rather than written.
 */
describe("the add-course row", () => {
  const none: Array<{ code: string }> = []

  it("asks for a code in the drawn shape", () => {
    expect(
      addCourseRefusal({ code: "nope", title: "T", units: "3" }, none, "100L")
    ).toBe("Course codes look like MCB 103.")
  })

  /*
   * ACCEPTS THE UNSPACED FORM, because the operator may type either and the
   * canvas normalises rather than refuses. The API's regex requires the space,
   * so the normalisation is what keeps one spelling in the column.
   */
  it("accepts a code typed without its space, and spaces it", () => {
    expect(
      addCourseRefusal({ code: "MCB103", title: "T", units: "3" }, none, "100L")
    ).toBeNull()

    expect(normalisedCourseCode("MCB103")).toBe("MCB 103")
    expect(normalisedCourseCode("  MCB 103 ")).toBe("MCB 103")
  })

  /*
   * THE DUPLICATE IS PER LEVEL AND SPACE-BLIND. Comparing raw strings would
   * send "MCB103" against a stored "MCB 103" and earn a 422 the operator
   * cannot read as a duplicate.
   */
  it("names the level a duplicate already sits on", () => {
    expect(
      addCourseRefusal(
        { code: "MCB 103", title: "T", units: "3" },
        [{ code: "MCB103" }],
        "100L"
      )
    ).toBe("MCB 103 is already at 100L.")
  })

  it("asks for the title and holds units to one through six", () => {
    expect(
      addCourseRefusal(
        { code: "MCB 103", title: "  ", units: "3" },
        none,
        "100L"
      )
    ).toBe("Add the course title.")

    // Both edges inside, both just outside, and a blank — the units box is
    // free text, so "" must not read as zero-and-fine.
    for (const units of ["1", "6"]) {
      expect(
        addCourseRefusal({ code: "MCB 103", title: "T", units }, none, "100L")
      ).toBeNull()
    }

    for (const units of ["0", "7", ""]) {
      expect(
        addCourseRefusal({ code: "MCB 103", title: "T", units }, none, "100L")
      ).toBe("Units must be 1–6.")
    }
  })

  /*
   * THE ORDER IS THE CANVAS'S. A row that is wrong in two ways is told about
   * the code first; reversing this walks the operator through the same form
   * differently.
   */
  it("reports the code before the title", () => {
    expect(
      addCourseRefusal({ code: "bad", title: "", units: "99" }, none, "100L")
    ).toBe("Course codes look like MCB 103.")
  })
})
