import { describe, expect, it } from "vitest"

import {
  LEVELS_NOTE,
  RUNG_NAME_LIMIT,
  defaultRungNames,
  levelsRow,
  rollImportCeiling,
  rollImportWarning,
  rungCount,
  rungNameFromInput,
  suggestedRungNames,
  unplaceableRung,
  type LevelsRowInput,
} from "@/modules/platform-programmes/components/programme-levels"

const row = (over: Partial<LevelsRowInput> = {}) =>
  levelsRow({
    programCategory: "DEGREE",
    isCohortBased: false,
    durationYears: 4,
    savedNames: null,
    draft: null,
    error: "",
    degreeType: "BSC",
    name: "BSc Computer Science",
    ...over,
  })

describe("how many rungs a ladder has", () => {
  /**
   * CLAMPED 1..6, which the canvas does and the server agrees with twice:
   * `ProgrammeRules` caps `durationYears` at 6 on both verbs, and
   * `derivedLevels()` honours a named ladder only at `max(1, duration_years)`.
   */
  it("is the duration, clamped between one and six", () => {
    expect(rungCount({ isCohortBased: false, durationYears: 4 })).toBe(4)
    expect(rungCount({ isCohortBased: false, durationYears: 0 })).toBe(1)
    expect(rungCount({ isCohortBased: false, durationYears: 9 })).toBe(6)
    expect(rungCount({ isCohortBased: false, durationYears: null })).toBe(1)
  })

  /** A cohort programme has no rungs at all, as the reader also answers. */
  it("is none for a cohort programme", () => {
    expect(rungCount({ isCohortBased: true, durationYears: 4 })).toBe(0)
  })
})

describe("the names the chips start with", () => {
  /** The school default, "100 Level" drawn as "100L" — the canvas's own map. */
  it("is the school's default ladder for a degree", () => {
    expect(defaultRungNames(4)).toEqual(["100L", "200L", "300L", "400L"])
    expect(row().chips.map((c) => c.value)).toEqual([
      "100L",
      "200L",
      "300L",
      "400L",
    ])
    expect(row().hint).toBe("school default")
  })

  /**
   * AND ND1/ND2 FOR A DIPLOMA — B161 §6, with the HND variant. THE PAIR is the
   * test: a polytechnic files both an ND and an HND under the same DIPLOMA
   * category, so the category alone cannot say which ladder is meant. The
   * award is the field that knows, which is why both are asserted together.
   */
  it("suggests ND rungs for a diploma and HND rungs for a higher one", () => {
    expect(
      suggestedRungNames(2, "ND", "National Diploma in Computer Science")
    ).toEqual(["ND1", "ND2"])
    expect(
      suggestedRungNames(
        2,
        "HND",
        "Higher National Diploma in Computer Science"
      )
    ).toEqual(["HND1", "HND2"])
  })

  it("reads the award first and falls back to the name", () => {
    expect(suggestedRungNames(1, "Higher National Diploma (HND)", "")).toEqual([
      "HND1",
    ])
    expect(
      suggestedRungNames(1, "", "Higher National Diploma in Estate Management")
    ).toEqual(["HND1"])
    expect(
      suggestedRungNames(1, "National Diploma (ND)", "ND Surveying")
    ).toEqual(["ND1"])
  })

  it("says the diploma suggestion is not saved yet", () => {
    const diploma = row({
      programCategory: "DIPLOMA",
      durationYears: 2,
      degreeType: "ND",
    })

    expect(diploma.chips.map((c) => c.value)).toEqual(["ND1", "ND2"])
    expect(diploma.hint).toBe("suggested for a diploma · not saved yet")
  })

  /** A saved ladder wins over both, and the hint counts it. */
  it("shows what the programme has saved, when it has", () => {
    const saved = row({ savedNames: ["ND1", "ND2", "ND3", "ND4"] })

    expect(saved.chips.map((c) => c.value)).toEqual([
      "ND1",
      "ND2",
      "ND3",
      "ND4",
    ])
    expect(saved.hint).toBe("named for this programme · 4 levels")
  })

  it("says level and not levels for a one-year programme", () => {
    expect(row({ durationYears: 1, savedNames: ["ND1"] }).hint).toBe(
      "named for this programme · 1 level"
    )
  })

  /**
   * A SAVED LADDER OF THE WRONG LENGTH IS IGNORED, which mirrors the server
   * exactly — `derivedLevels()` discards one whose length is not the duration.
   * A programme shortened from four years to two does not run its old four
   * rungs, so the row must not show them as though it did.
   */
  it("ignores a saved ladder that no longer matches the duration", () => {
    const shortened = row({
      durationYears: 2,
      savedNames: ["100L", "200L", "300L", "400L"],
    })

    expect(shortened.chips.map((c) => c.value)).toEqual(["100L", "200L"])
    expect(shortened.hint).toBe("school default")
  })

  /** A draft beats everything: it is what the operator is looking at. */
  it("shows the draft over the saved ladder", () => {
    const drafting = row({
      savedNames: ["100L", "200L", "300L", "400L"],
      draft: ["A", "B", "C", "D"],
    })

    expect(drafting.chips.map((c) => c.value)).toEqual(["A", "B", "C", "D"])
  })
})

describe("whether the row is drawn at all", () => {
  /**
   * DEGREE AND DIPLOMA ONLY — the canvas's gate, and narrower than "uses
   * levels". A certificate runs weeks, a secondary school runs terms, and a
   * postgraduate programme has one rung by B156 §10 — naming that would be
   * naming the thing the ruling fixed.
   */
  it("is drawn for a degree and a diploma", () => {
    expect(row({ programCategory: "DEGREE" }).shown).toBe(true)
    expect(row({ programCategory: "DIPLOMA" }).shown).toBe(true)
  })

  it("is not drawn for the categories that do not name rungs", () => {
    for (const category of [
      "CERTIFICATE",
      "POSTGRADUATE",
      "SECONDARY_SCHOOL",
    ]) {
      expect(row({ programCategory: category }).shown, category).toBe(false)
    }
  })

  it("is not drawn for a cohort programme", () => {
    expect(row({ isCohortBased: true }).shown).toBe(false)
  })
})

describe("which chip the error is about", () => {
  /**
   * THE PAIR, AND IT IS THE POINT OF THE BORDER: only the chip at fault turns
   * `--neg`. A version that reddened every chip while any one was wrong would
   * pass an assertion about the broken one and tell the operator nothing about
   * which box to fix.
   */
  it("reddens the blank chip and leaves the others alone", () => {
    const chips = row({
      draft: ["100L", "  ", "300L", "400L"],
      error: "Each level needs a name.",
    }).chips

    expect(chips.map((c) => c.borderToken)).toEqual([
      "var(--line-strong)",
      "var(--neg)",
      "var(--line-strong)",
      "var(--line-strong)",
    ])
  })

  /** Both halves of a duplicate are at fault, case-insensitively. */
  it("reddens both chips of a duplicated name, whatever the case", () => {
    const chips = row({
      draft: ["ND1", "nd1", "300L", "400L"],
      error: "Level names must be different.",
    }).chips

    expect(chips.map((c) => c.borderToken)).toEqual([
      "var(--neg)",
      "var(--neg)",
      "var(--line-strong)",
      "var(--line-strong)",
    ])
  })

  /**
   * AND NOTHING IS REDDENED WITHOUT AN ERROR. A blank chip is an ordinary
   * state while the operator is still typing — the row only marks boxes once
   * the server has refused the save.
   */
  it("reddens nothing while there is no error", () => {
    const chips = row({ draft: ["100L", "", "300L", "400L"], error: "" }).chips

    expect(chips.every((c) => c.borderToken === "var(--line-strong)")).toBe(
      true
    )
    expect(row().errorShown).toBe(false)
  })
})

describe("whether there is anything to save", () => {
  it("is nothing for a degree showing the school default", () => {
    expect(row().dirty).toBe(false)
  })

  it("is something as soon as the operator types", () => {
    expect(row({ draft: ["100L", "200L", "300L", "X"] }).dirty).toBe(true)
  })

  /**
   * AND A DIPLOMA WITH AN UNSAVED SUGGESTION IS DIRTY — the canvas's rule, and
   * what puts "Save levels" in front of somebody who has just created an ND
   * programme. Without it the chips would read ND1/ND2 and look saved when
   * nothing is.
   */
  it("is something for a diploma that has never saved its suggestion", () => {
    expect(row({ programCategory: "DIPLOMA", durationYears: 2 }).dirty).toBe(
      true
    )
  })

  it("is nothing once that diploma has saved it", () => {
    expect(
      row({
        programCategory: "DIPLOMA",
        durationYears: 2,
        savedNames: ["ND1", "ND2"],
      }).dirty
    ).toBe(false)
  })
})

describe("typing into a chip", () => {
  /**
   * TWELVE CHARACTERS, WHICH IS THE CANVAS'S NUMBER AND NOT THE COLUMN'S.
   * `levels.name` is varchar(20) and the server refuses above that, so this is
   * the stricter of the two: the chip is 92px wide and a longer name would not
   * fit it.
   */
  it("stops at the drawn limit", () => {
    expect(RUNG_NAME_LIMIT).toBe(12)
    expect(rungNameFromInput("ND1")).toBe("ND1")
    expect(rungNameFromInput("A".repeat(30))).toHaveLength(12)
  })
})

describe("the note", () => {
  /** B161 §2, verbatim — the reason reading (b) was chosen. */
  it("tells the operator the names are this programme's alone", () => {
    expect(LEVELS_NOTE).toBe("Names apply to this programme only.")
    expect(row().note).toBe(LEVELS_NOTE)
  })
})

/**
 * B161'S "BACKLOG ITEM 11" — the roll importer's ceiling.
 *
 * Nothing draws this yet: the ruling gives the sentence and names the surface
 * ("the programme card") but no canvas carries the line, so the treatment is
 * a filed design request. The derivation is asserted here so that when the
 * line is drawn it is a few lines of markup over logic that already holds.
 */
describe("the roll importer's ceiling", () => {
  const rung = (name: string, numericValue: number) => ({ name, numericValue })

  /** `RunRollImport::levelRejection()` — `max(100, duration_years * 100)`. */
  it("is the server's own figure", () => {
    expect(rollImportCeiling(1)).toBe(100)
    expect(rollImportCeiling(2)).toBe(200)
    expect(rollImportCeiling(4)).toBe(400)
    expect(rollImportCeiling(6)).toBe(600)
  })

  /**
   * AND IT IS NOT CAPPED AT 600, where `derivedLevels()` is. The two rules
   * genuinely disagree and item 11 is the record of it — a ceiling that
   * silently borrowed the 600 cap would be this file inventing a
   * reconciliation the ruling says is still open.
   */
  it("has no 600 cap, unlike the duration rule", () => {
    expect(rollImportCeiling(7)).toBe(700)
    expect(rollImportCeiling(9)).toBe(900)
  })

  /** A floor of 100, so a zero or absent duration cannot reject everything. */
  it("never falls below 100", () => {
    expect(rollImportCeiling(0)).toBe(100)
    expect(rollImportCeiling(null)).toBe(100)
    expect(rollImportCeiling(undefined)).toBe(100)
  })

  /** Item 11's worked case: a two-year HND named 210/220 against a ceiling of 200. */
  it("warns about the HND case item 11 names", () => {
    expect(rollImportWarning([rung("HND1", 210), rung("HND2", 220)], 2)).toBe(
      "Roll import can't place students on HND2 yet."
    )
  })

  /** The ND ladder on the same two years is inside the ceiling and says nothing. */
  it("says nothing about an ND ladder on the same duration", () => {
    expect(rollImportWarning([rung("ND1", 110), rung("ND2", 120)], 2)).toBe("")
  })

  /**
   * A DERIVED LADDER CAN NEVER TRIP IT, which is why the ruling says "named".
   * A four-year degree's top rung is 400 and its ceiling is 400 — equal, and
   * the comparison must be strict. A `>=` here would warn about every ordinary
   * degree in the catalogue, which is the failure mode this case exists for.
   */
  it("does not warn when the top rung sits exactly on the ceiling", () => {
    const derived = [
      rung("100L", 100),
      rung("200L", 200),
      rung("300L", 300),
      rung("400L", 400),
    ]

    expect(rollImportWarning(derived, 4)).toBe("")
    expect(unplaceableRung(derived, 4)).toBeNull()
  })

  /** One rung over is enough, and it is the one named. */
  it("names the rung that is over, not the first in the list", () => {
    expect(
      unplaceableRung([rung("ND1", 110), rung("Industrial Year", 310)], 2)
    ).toBe("Industrial Year")
  })

  /**
   * THE TOP RUNG BY VALUE, NOT BY POSITION. `program_levels.position` has no
   * tiebreaker on the read, so the array's order is not guaranteed to be the
   * ladder's — reading the last element would name whichever row MySQL
   * happened to return last.
   */
  it("reads the highest value rather than the last element", () => {
    expect(unplaceableRung([rung("HND2", 220), rung("HND1", 210)], 2)).toBe(
      "HND2"
    )
  })

  /** A cohort programme has no ladder at all, so there is nothing to warn about. */
  it("says nothing for a programme with no levels", () => {
    expect(rollImportWarning([], 2)).toBe("")
    expect(rollImportWarning(null, 2)).toBe("")
    expect(rollImportWarning(undefined, 2)).toBe("")
  })

  /** And nothing rather than a sentence with a hole in it. */
  it("says nothing when the offending rung has no name to print", () => {
    expect(rollImportWarning([rung("   ", 220)], 2)).toBe("")
  })
})
