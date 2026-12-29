import { describe, expect, it } from "vitest"

import {
  addEntryLabel,
  addSittingLabel,
  blankSitting,
  canAddEntry,
  canAddSitting,
  canRemoveEntry,
  entriesOf,
  entryTitle,
  examYears,
  itemNoun,
  resultsTally,
  rowsAfterRemoving,
  showsTally,
  sittingTitle,
  sittingsOf,
  subControl,
  subInputType,
  subjectsOfferedTo,
  tallySaid,
} from "@/modules/registration-form/components/composite-controls"
import type {
  RenderableField,
  ResultsSitting,
} from "@/modules/registration-form/components/field-renderer"

/**
 * HOW B209'S TWO COMPOSITE CONTROLS BEHAVE — against the canvas.
 *
 * Every rule asserted here is `fx()` in `Registration Form.dc.html:271-299`
 * or `resultsTally` in `regform.js:225`. The cases that matter most are the
 * ones where the obvious implementation is wrong: an unanswered grid draws one
 * sitting rather than none, a group opens with its MINIMUM already there, a
 * resit counts the better grade, and an unknown credit passes everything.
 */

const field = (over: Partial<RenderableField> = {}): RenderableField => ({
  id: 1,
  position: 1,
  type: "results",
  label: "O-level results",
  help: null,
  required: true,
  locked: null,
  condition: null,
  ...over,
})

const sitting = (
  exam: string,
  year: string,
  rows: [string, string][]
): ResultsSitting => ({
  exam,
  year,
  no: "1234567",
  rows: rows.map(([s, g]) => ({ s, g })),
})

describe("what a results grid opens with", () => {
  /**
   * ⚠ ONE BLANK SITTING, NOT NONE — and this is why the server's "nothing
   * filled" check cannot simply test for an empty list. An untouched grid
   * posts one blank sitting.
   */
  it("draws one blank sitting when nothing has been answered", () => {
    expect(sittingsOf(undefined)).toHaveLength(1)
    expect(sittingsOf([])).toHaveLength(1)
    expect(sittingsOf(null)).toHaveLength(1)
  })

  /** Five rows, because a candidate needs five credits for a typical rule. */
  it("seeds a blank sitting with five rows", () => {
    expect(blankSitting().rows).toHaveLength(5)
    expect(
      blankSitting().rows.every((row) => row.s === "" && row.g === "")
    ).toBe(true)
  })

  it("keeps the answer it already has", () => {
    const answered = [sitting("WAEC (WASSCE)", "2025", [["Mathematics", "A1"]])]

    expect(sittingsOf(answered)).toBe(answered)
  })

  it("offers this year and twenty-five back", () => {
    const years = examYears(2026)

    expect(years[0]).toBe("2026")
    expect(years[years.length - 1]).toBe("2001")
    expect(years).toHaveLength(26)
  })
})

describe("what a sitting's card is called", () => {
  /**
   * "RESULT" ONLY WHEN A SECOND CAN NEVER BE DRAWN. A field that ALLOWS two
   * reads "SITTING 1" while only one is filled, because the second is one
   * button away.
   */
  it("says RESULT when only one sitting is ever possible", () => {
    expect(sittingTitle(field({ sittings: 1 }), 0, 1)).toBe("RESULT")
  })

  it("numbers the sitting once a second is possible", () => {
    expect(sittingTitle(field({ sittings: 2 }), 0, 1)).toBe("SITTING 1")
    expect(sittingTitle(field({ sittings: 2 }), 1, 2)).toBe("SITTING 2")
  })

  /** A field with no sittings set behaves as one, which is `+f.sittings || 1`. */
  it("treats an unset sittings count as one", () => {
    expect(sittingTitle(field({ sittings: null }), 0, 1)).toBe("RESULT")
    expect(canAddSitting(field({ sittings: null }), 1)).toBe(false)
  })

  it("offers a second sitting only up to the field's limit", () => {
    expect(canAddSitting(field({ sittings: 2 }), 1)).toBe(true)
    expect(canAddSitting(field({ sittings: 2 }), 2)).toBe(false)
  })

  it("names the sitting it would add", () => {
    expect(addSittingLabel(1)).toBe("+ Add a second sitting")
    expect(addSittingLabel(2)).toBe("+ Add a third sitting")
  })
})

describe("which subjects a row may still choose", () => {
  /**
   * A SUBJECT SAT IN THIS SITTING IS WITHDRAWN FROM THE OTHER ROWS — the
   * control's half of the duplicate rule the server refuses with
   * RESULTS_SUBJECT_LISTED_TWICE.
   */
  it("withdraws a subject another row in the same sitting already took", () => {
    const offered = subjectsOfferedTo(
      ["Mathematics", "English Language", "Biology"],
      sitting("WAEC (WASSCE)", "2025", [
        ["Mathematics", "A1"],
        ["", ""],
      ]),
      1
    )

    expect(offered).toEqual(["English Language", "Biology"])
  })

  /**
   * ⚠ A ROW KEEPS ITS OWN SUBJECT OFFERED, or selecting it would immediately
   * blank the select it was chosen in.
   */
  it("keeps the row's own subject on its list", () => {
    const offered = subjectsOfferedTo(
      ["Mathematics", "Biology"],
      sitting("WAEC (WASSCE)", "2025", [
        ["Mathematics", "A1"],
        ["Biology", "B2"],
      ]),
      0
    )

    expect(offered).toContain("Mathematics")
    expect(offered).not.toContain("Biology")
  })
})

describe("removing a subject row", () => {
  /** A sitting with no rows has no way back, since Add sits below them. */
  it("never leaves the sitting with no rows at all", () => {
    const one = sitting("WAEC (WASSCE)", "2025", [["Mathematics", "A1"]])

    expect(rowsAfterRemoving(one, 0)).toEqual([{ s: "", g: "" }])
  })

  it("drops only the row asked for", () => {
    const three = sitting("WAEC (WASSCE)", "2025", [
      ["Mathematics", "A1"],
      ["Biology", "B2"],
      ["Chemistry", "C4"],
    ])

    expect(rowsAfterRemoving(three, 1).map((row) => row.s)).toEqual([
      "Mathematics",
      "Chemistry",
    ])
  })
})

describe("what a set of sittings adds up to", () => {
  const graded = (over: Partial<RenderableField> = {}): RenderableField =>
    field({ credit: "C6", minCredits: 0, mustSubjects: [], ...over })

  /**
   * ⚠ A RESIT COUNTS THE BETTER GRADE, WHICHEVER SITTING IT WAS SAT IN. This
   * is the whole reason a grid holds more than one sitting, and it must hold
   * in both directions so an implementation that simply took the last grade
   * seen would fail.
   */
  it("counts the better grade across sittings, either way round", () => {
    const improved = resultsTally(graded(), [
      sitting("WAEC (WASSCE)", "2024", [["Mathematics", "D7"]]),
      sitting("NECO (SSCE)", "2025", [["Mathematics", "C5"]]),
    ])

    expect(improved.credits).toEqual(["Mathematics"])

    const declined = resultsTally(graded(), [
      sitting("WAEC (WASSCE)", "2024", [["Mathematics", "C4"]]),
      sitting("NECO (SSCE)", "2025", [["Mathematics", "E8"]]),
    ])

    expect(declined.credits).toEqual(["Mathematics"])
  })

  it("does not count a grade below the credit", () => {
    const tally = resultsTally(graded(), [
      sitting("WAEC (WASSCE)", "2025", [
        ["Mathematics", "A1"],
        ["Biology", "D7"],
      ]),
    ])

    expect(tally.credits).toEqual(["Mathematics"])
  })

  /** An unranked grade marks the subject as sat but never as a credit. */
  it("never counts a grade outside the scale", () => {
    const tally = resultsTally(graded(), [
      sitting("WAEC (WASSCE)", "2025", [["Mathematics", "Z9"]]),
    ])

    expect(tally.credits).toEqual([])
  })

  /** ...and it does not displace a real grade for the same subject. */
  it("lets a real grade stand beside an unranked one", () => {
    const tally = resultsTally(graded(), [
      sitting("WAEC (WASSCE)", "2024", [["Mathematics", "B2"]]),
      sitting("NECO (SSCE)", "2025", [["Mathematics", "Z9"]]),
    ])

    expect(tally.credits).toEqual(["Mathematics"])
  })

  /**
   * ⚠ AN UNKNOWN CREDIT PASSES EVERY SUBJECT. `cut < 0 ? true : …` — with
   * nothing to rank against, the canvas counts every sat subject rather than
   * none. Deliberately unlike `ExamResults::meetsCredit`, which answers false
   * for an unknown grade.
   */
  it("counts every sat subject when the credit is off the scale", () => {
    const tally = resultsTally(graded({ credit: "Z9" }), [
      sitting("WAEC (WASSCE)", "2025", [
        ["Mathematics", "F9"],
        ["Biology", "E8"],
      ]),
    ])

    expect(tally.credits.sort()).toEqual(["Biology", "Mathematics"])
  })

  it("defaults the credit to C6", () => {
    const tally = resultsTally(graded({ credit: null }), [
      sitting("WAEC (WASSCE)", "2025", [
        ["Mathematics", "C6"],
        ["Biology", "D7"],
      ]),
    ])

    expect(tally.credits).toEqual(["Mathematics"])
  })

  /** A half-filled row counts for nothing. */
  it("ignores a row missing its subject or its grade", () => {
    const tally = resultsTally(graded(), [
      sitting("WAEC (WASSCE)", "2025", [
        ["Mathematics", ""],
        ["", "A1"],
      ]),
    ])

    expect(tally.credits).toEqual([])
  })

  it("reports the required subjects that have no credit", () => {
    const tally = resultsTally(
      graded({ mustSubjects: ["English Language", "Mathematics"] }),
      [sitting("WAEC (WASSCE)", "2025", [["Mathematics", "A1"]])]
    )

    expect(tally.missing).toEqual(["English Language"])
    expect(tally.ok).toBe(false)
  })

  /** `ok` needs BOTH halves, so an `||` in its place would pass these. */
  it("is only ok when the count and the required subjects are both met", () => {
    expect(
      resultsTally(graded({ minCredits: 2, mustSubjects: ["Mathematics"] }), [
        sitting("WAEC (WASSCE)", "2025", [
          ["Mathematics", "A1"],
          ["Biology", "B2"],
        ]),
      ]).ok
    ).toBe(true)

    expect(
      resultsTally(graded({ minCredits: 3, mustSubjects: ["Mathematics"] }), [
        sitting("WAEC (WASSCE)", "2025", [
          ["Mathematics", "A1"],
          ["Biology", "B2"],
        ]),
      ]).ok
    ).toBe(false)

    expect(
      resultsTally(graded({ minCredits: 1, mustSubjects: ["Chemistry"] }), [
        sitting("WAEC (WASSCE)", "2025", [["Mathematics", "A1"]]),
      ]).ok
    ).toBe(false)
  })
})

describe("the tally line", () => {
  const graded = field({ credit: "C6", minCredits: 5, mustSubjects: [] })

  it("is hidden until a subject and grade are entered", () => {
    const blank = [blankSitting()]

    expect(showsTally(graded, blank, resultsTally(graded, blank))).toBe(false)
  })

  it("is hidden when the field asks for no credits at all", () => {
    const relaxed = field({ credit: "C6", minCredits: 0, mustSubjects: [] })
    const sits = [sitting("WAEC (WASSCE)", "2025", [["Mathematics", "A1"]])]

    expect(showsTally(relaxed, sits, resultsTally(relaxed, sits))).toBe(false)
  })

  it("shows once a row is complete and the field asks for credits", () => {
    const sits = [sitting("WAEC (WASSCE)", "2025", [["Mathematics", "A1"]])]

    expect(showsTally(graded, sits, resultsTally(graded, sits))).toBe(true)
  })

  it("reads the count against the requirement, ticked only when met", () => {
    const short = field({ credit: "C6", minCredits: 5, mustSubjects: [] })
    const sits = [sitting("WAEC (WASSCE)", "2025", [["Mathematics", "A1"]])]

    expect(tallySaid(short, resultsTally(short, sits))).toBe(
      "1 of 5 credits (C6 or better)"
    )

    const met = field({ credit: "C6", minCredits: 1, mustSubjects: [] })

    expect(tallySaid(met, resultsTally(met, sits))).toBe(
      "✓ 1 of 1 credits (C6 or better)"
    )
  })

  it("marks each required subject with a tick or a cross", () => {
    const must = field({
      credit: "C6",
      minCredits: 1,
      mustSubjects: ["English Language", "Mathematics"],
    })

    const sits = [sitting("WAEC (WASSCE)", "2025", [["Mathematics", "A1"]])]

    expect(tallySaid(must, resultsTally(must, sits))).toBe(
      "1 of 1 credits (C6 or better) · English Language ✕ · Mathematics ✓"
    )
  })
})

describe("what a repeating group opens with", () => {
  const group = (over: Partial<RenderableField> = {}): RenderableField =>
    field({
      type: "group",
      label: "Next of kin",
      itemLabel: "Next of kin",
      ...over,
    })

  /**
   * ⚠ A GROUP OPENS WITH ITS MINIMUM ALREADY DRAWN. A group asking for two
   * shows two empty cards, not one card and an add button.
   */
  it("draws as many blank entries as the minimum asks for", () => {
    expect(entriesOf(group({ minItems: 2 }), undefined)).toHaveLength(2)
    expect(entriesOf(group({ minItems: 3 }), [])).toHaveLength(3)
  })

  /** Never none, even when the minimum is zero — `Math.max(1, …)`. */
  it("draws one entry even when the minimum is zero", () => {
    expect(entriesOf(group({ minItems: 0 }), undefined)).toHaveLength(1)
    expect(entriesOf(group({ minItems: null }), undefined)).toHaveLength(1)
  })

  it("keeps the entries it already has", () => {
    const answered = [{ "101": "Ada Obi" }]

    expect(entriesOf(group({ minItems: 2 }), answered)).toBe(answered)
  })

  it("titles the card with the item noun, upper-cased", () => {
    expect(entryTitle(group({ maxItems: 1 }), 0, 1)).toBe("NEXT OF KIN")
    expect(entryTitle(group({ maxItems: 2 }), 0, 1)).toBe("NEXT OF KIN 1")
    expect(entryTitle(group({ maxItems: 2 }), 1, 2)).toBe("NEXT OF KIN 2")
  })

  it("falls back to Entry when the group names no noun", () => {
    expect(itemNoun(group({ itemLabel: null }))).toBe("Entry")
    expect(entryTitle(group({ itemLabel: "", maxItems: 1 }), 0, 1)).toBe(
      "ENTRY"
    )
  })

  it("offers another entry only up to the maximum", () => {
    expect(canAddEntry(group({ maxItems: 2 }), 1)).toBe(true)
    expect(canAddEntry(group({ maxItems: 2 }), 2)).toBe(false)
  })

  it("names the entry it would add, lowercased", () => {
    expect(addEntryLabel(group())).toBe("+ Add another next of kin")
  })

  /**
   * ⚠ REMOVE IS MEASURED AGAINST THE MINIMUM, NOT AGAINST ONE. A group asking
   * for two draws two cards and offers Remove on neither, because removing one
   * would leave an answer the field itself refuses.
   */
  it("offers Remove only above the minimum", () => {
    expect(canRemoveEntry(group({ minItems: 2 }), 2)).toBe(false)
    expect(canRemoveEntry(group({ minItems: 2 }), 3)).toBe(true)
    expect(canRemoveEntry(group({ minItems: 0 }), 1)).toBe(false)
    expect(canRemoveEntry(group({ minItems: 0 }), 2)).toBe(true)
  })
})

describe("which control a sub-question draws", () => {
  it("maps the types a group may hold", () => {
    expect(subControl("text")).toBe("text")
    expect(subControl("phone")).toBe("text")
    expect(subControl("email")).toBe("text")
    expect(subControl("number")).toBe("text")
    expect(subControl("select")).toBe("select")
    expect(subControl("date")).toBe("date")
  })

  it("gives a text-ish sub-question its input type", () => {
    expect(subInputType("email")).toBe("email")
    expect(subInputType("number")).toBe("number")
    expect(subInputType("phone")).toBe("tel")
    expect(subInputType("text")).toBe("text")
  })
})
