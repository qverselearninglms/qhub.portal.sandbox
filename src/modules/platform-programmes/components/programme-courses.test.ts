import { describe, expect, it } from "vitest"

import {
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
