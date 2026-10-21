import { describe, expect, it } from "vitest"

import type { ProgrammeLadderLevel } from "../types"

import {
  CAPACITY_CEILING,
  CAPACITY_FLOOR,
  capacityRefusal,
  durationToast,
  holdsClause,
  joinWithAnd,
  shortenRefusal,
} from "./programme-duration"

/**
 * B107 rulings 5, 6 and 9 — the sentences a duration change produces.
 *
 * THE RULING'S OWN TWO EXAMPLE SENTENCES ARE ASSERTED CHARACTER FOR
 * CHARACTER, because they are the specification: every other test here
 * describes a case the ruling states a rule for but does not spell out, and
 * those two are the only ones where a wrong comma is provably wrong.
 */
const rung = (
  id: number,
  name: string,
  numericValue: number
): ProgrammeLadderLevel => ({
  id,
  name,
  numericValue,
  courseCount: 0,
  courses: [],
})

describe("joining clauses", () => {
  it("joins two with and, no comma", () => {
    expect(joinWithAnd(["a", "b"])).toBe("a and b")
  })

  /** The ruling's punctuation: no Oxford comma. */
  it("joins three with commas and a final and", () => {
    expect(joinWithAnd(["a", "b", "c"])).toBe("a, b and c")
  })

  it("leaves one alone", () => {
    expect(joinWithAnd(["a"])).toBe("a")
  })

  it("answers nothing for nothing", () => {
    expect(joinWithAnd([])).toBe("")
  })
})

describe("what a level holds", () => {
  it("pluralises each noun against its own figure", () => {
    expect(holdsClause({ courses: 1, students: 40 })).toBe(
      "1 course and 40 students"
    )
  })

  /** Ruling 6's order is courses, admissions, students. */
  it("orders the clauses as the ruling does, not as the keys arrive", () => {
    expect(holdsClause({ students: 3, courses: 7, admissions: 2 })).toBe(
      "7 courses, 2 admissions and 3 students"
    )
  })

  /**
   * The server drops zero counts with `array_filter`. This re-checks, because
   * a zero that did arrive would read "still holds 0 courses" — a refusal
   * denying its own reason.
   */
  it("drops a zero that reached us anyway", () => {
    expect(holdsClause({ courses: 0, students: 5 })).toBe("5 students")
  })

  it("drops an absent key", () => {
    expect(holdsClause({ students: 5 })).toBe("5 students")
  })
})

describe("the shorten refusal — ruling 6", () => {
  /** The ruling's example, verbatim. */
  it("reads exactly as the ruling's example", () => {
    expect(
      shortenRefusal(3, [
        { ...rung(4, "400 Level", 400), holds: { courses: 7, students: 40 } },
      ])
    ).toBe(
      "Can't shorten to 3 years — 400 Level still holds 7 courses and 40 students. First unassign the courses from this programme and move the students to a level that stays."
    )
  })

  it("agrees the verb with the number of levels", () => {
    expect(
      shortenRefusal(2, [
        { ...rung(3, "300 Level", 300), holds: { courses: 1 } },
        { ...rung(4, "400 Level", 400), holds: { students: 2 } },
      ])
    ).toContain("300 Level and 400 Level still hold")
  })

  it("sums the figures across every level that would go", () => {
    expect(
      shortenRefusal(2, [
        { ...rung(3, "300 Level", 300), holds: { courses: 4 } },
        { ...rung(4, "400 Level", 400), holds: { courses: 3, students: 9 } },
      ])
    ).toContain("still hold 7 courses and 9 students")
  })

  /**
   * Ruling 7 — the remedy names the action that clears THIS block. A level
   * holding only students must not be told to unassign courses.
   */
  it("offers only the remedy the block needs", () => {
    const refusal = shortenRefusal(3, [
      { ...rung(4, "400 Level", 400), holds: { students: 12 } },
    ])

    expect(refusal).toContain("First move the students to a level that stays.")
    expect(refusal).not.toContain("unassign")
  })

  it("says unassign and never remove", () => {
    const refusal = shortenRefusal(3, [
      { ...rung(4, "400 Level", 400), holds: { courses: 2 } },
    ])

    expect(refusal).toContain("unassign the courses from this programme")
    expect(refusal).not.toContain("remove")
  })

  /**
   * The ruling's template names courses and students only. An admission is
   * not something this surface moves, so it is counted in the reason and gets
   * no instruction — rather than an invented one.
   */
  it("counts admissions in the reason but invents no remedy for them", () => {
    const refusal = shortenRefusal(3, [
      { ...rung(4, "400 Level", 400), holds: { admissions: 40 } },
    ])

    expect(refusal).toBe(
      "Can't shorten to 3 years — 400 Level still holds 40 admissions."
    )
  })

  it("says year, singular, for a one-year programme", () => {
    expect(
      shortenRefusal(1, [
        { ...rung(2, "200 Level", 200), holds: { courses: 1 } },
      ])
    ).toContain("Can't shorten to 1 year —")
  })
})

describe("the shrink toast — ruling 5", () => {
  const ladder = {
    usesLevels: true,
    levels: [
      rung(1, "100 Level", 100),
      rung(2, "200 Level", 200),
      rung(3, "300 Level", 300),
      rung(4, "400 Level", 400),
      rung(5, "500 Level", 500),
      rung(6, "600 Level", 600),
    ],
  }

  /**
   * The ruling's example, verbatim. The rungs are named because the guard
   * ALREADY let the change through — it counts courses, admissions and
   * students and refuses if any is non-zero — so "were empty" is the server's
   * judgement being reported, not ours being made.
   */
  it("reads exactly as the ruling's example", () => {
    expect(durationToast(2, ladder, 6)).toBe(
      "Duration → 2 years. 300 Level, 400 Level, 500 Level and 600 Level were empty and have been removed."
    )
  })

  it("agrees the verbs for a single removed level", () => {
    expect(durationToast(5, ladder, 6)).toBe(
      "Duration → 5 years. 600 Level was empty and has been removed."
    )
  })

  /** Growing removes nothing, so there is nothing to name. */
  it("stays plain when the duration grows", () => {
    expect(durationToast(6, ladder, 4)).toBe("Duration → 6 years")
  })

  it("stays plain when the duration does not change", () => {
    expect(durationToast(4, ladder, 4)).toBe("Duration → 4 years")
  })

  /**
   * The card paints from the listing row first and the ladder lands after, so
   * a duration change can be made before it arrives. A toast must not claim a
   * removal it cannot name.
   */
  it("stays plain before the ladder has loaded", () => {
    expect(durationToast(2, undefined, 6)).toBe("Duration → 2 years")
  })

  it("stays plain for a cohort programme, which has no rungs", () => {
    expect(durationToast(2, { usesLevels: false, levels: [] }, 6)).toBe(
      "Duration → 2 years"
    )
  })

  /**
   * A school with fewer level rows than the programme's duration has a short
   * ladder; shrinking to a length it already is removes nothing.
   */
  it("stays plain when the ladder is shorter than the new duration", () => {
    expect(
      durationToast(
        4,
        { usesLevels: true, levels: ladder.levels.slice(0, 3) },
        6
      )
    ).toBe("Duration → 4 years")
  })

  it("says year, singular, for one", () => {
    expect(durationToast(1, ladder, 6)).toContain("Duration → 1 year.")
  })
})

describe("intake capacity — ruling 9", () => {
  /** Blank means no limit, so it is not a refusal. */
  it("accepts blank", () => {
    expect(capacityRefusal("")).toBeNull()
    expect(capacityRefusal("   ")).toBeNull()
  })

  it("refuses zero and says what to do instead", () => {
    expect(capacityRefusal("0")).toBe(
      "Enter at least 1, or leave it blank for no limit."
    )
  })

  it("accepts the floor", () => {
    expect(capacityRefusal(String(CAPACITY_FLOOR))).toBeNull()
  })

  it("accepts the ceiling", () => {
    expect(capacityRefusal(String(CAPACITY_CEILING))).toBeNull()
  })

  it("refuses one above the ceiling", () => {
    expect(capacityRefusal("100001")).toBe(
      "That's more than 100,000 — check the number."
    )
  })

  it("holds the ruling's bounds", () => {
    expect(CAPACITY_FLOOR).toBe(1)
    expect(CAPACITY_CEILING).toBe(100000)
  })
})
