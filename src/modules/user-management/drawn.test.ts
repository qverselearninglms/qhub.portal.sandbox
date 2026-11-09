import { describe, expect, it } from "vitest"

import {
  EXTRA_YEAR_VARIANT,
  STATUS_VARIANT,
  owedLine,
  studentStatusChip,
} from "@/modules/user-management/drawn"
import type { StudentStatus } from "@/types/users"

/**
 * THE STUDENT ROLL'S STATUS CHIP — B174, as corrected by B175 §1.
 *
 * B174 drew this cell as `/^EXTRA YEAR/.test(s2.status)`: a regex over the
 * status string, with the ordinal inside it. `students.status` is a MySQL
 * enum that cannot hold "EXTRA YEAR 1", so that tone would never have fired —
 * and nothing on the screen would have looked broken, which is why the rule
 * has cases of its own rather than only a surface.
 *
 * B175 §1: "The server composes the label … The client draws the label in
 * place of the status pill when it's present, and NEVER PARSES A STATUS
 * STRING."
 */
const plain = (
  over: Partial<Parameters<typeof studentStatusChip>[0]> = {}
) => ({
  status: "ACTIVE" as StudentStatus,
  extra_year_n: null,
  extra_year_label: null,
  ...over,
})

describe("the student roll's status chip", () => {
  it("draws the extra-year label in place of the status, in warn tone", () => {
    const chip = studentStatusChip(
      plain({ extra_year_n: 1, extra_year_label: "EXTRA YEAR 1" })
    )

    expect(chip.label).toBe("EXTRA YEAR 1")
    expect(chip.variant).toBe(EXTRA_YEAR_VARIANT)
    expect(chip.variant).toBe("warning")
  })

  it("leaves an ordinary student's pill exactly as it was", () => {
    /*
     * THE PAIR, and it is what says the branch is a branch. The same status
     * on a student with no ordinal keeps its own tone — so a chip that had
     * started returning warn for everybody, or that had stopped reading the
     * status at all, fails here rather than on the screen.
     */
    const chip = studentStatusChip(plain())

    expect(chip.label).toBe("ACTIVE")
    expect(chip.variant).toBe("success")
    expect(chip.variant).not.toBe(EXTRA_YEAR_VARIANT)
  })

  it("takes the tone from the ordinal and never from the label's text", () => {
    /*
     * THE CASE THE WHOLE CORRECTION EXISTS FOR, inverted so it can fail.
     * A label with no ordinal beside it is a server that has not been
     * deployed, or a cached row from before the field existed — and the
     * rejected shape (match the words) would tone it warn on the strength of
     * the string alone.
     *
     * `extra_year_n` is the fact; the label is only the words. That is why
     * B175 §1 serves two fields.
     */
    const chip = studentStatusChip(
      plain({ extra_year_n: null, extra_year_label: "EXTRA YEAR 1" })
    )

    expect(chip.variant).toBe("success")
    expect(chip.label).toBe("ACTIVE")
  })

  it("treats a zero ordinal as no extra year", () => {
    /*
     * The console's half of the API's `min:1` rule. The audience predicate
     * there is `extra_year_n IS NOT NULL`, so a 0 arriving on the wire — from
     * an older server, a bad default, a mapper that wrote `?? 0` — must not
     * draw "EXTRA YEAR 0" in warn on a student who is not in one.
     */
    const chip = studentStatusChip(
      plain({ extra_year_n: 0, extra_year_label: "EXTRA YEAR 0" })
    )

    expect(chip.label).toBe("ACTIVE")
    expect(chip.variant).toBe("success")
  })

  it("falls back to the status when the ordinal has no label", () => {
    /*
     * The canvas's own `extraYearLabel || s2.status`. An empty pill would
     * read as a rendering fault; the true status is worse than the label and
     * better than nothing.
     */
    const chip = studentStatusChip(
      plain({ extra_year_n: 2, extra_year_label: null })
    )

    expect(chip.label).toBe("ACTIVE")
    expect(chip.variant).toBe(EXTRA_YEAR_VARIANT)
  })

  it("keeps the six shipped statuses and adds no seventh", () => {
    /*
     * B175 §1's structural half: `status` stays ACTIVE and `StudentStatus`
     * gains NO member, because ten API call sites gate on that literal and
     * three of them are the things the feature needs working. An EXTRA_YEAR
     * member appearing in this map is the shape that was rejected.
     */
    expect(Object.keys(STATUS_VARIANT).sort()).toEqual([
      "ACTIVE",
      "DEFERRED",
      "GRADUATED",
      "RUSTICATED",
      "SUSPENDED",
      "WITHDRAWN",
    ])

    for (const status of Object.keys(STATUS_VARIANT) as StudentStatus[]) {
      expect(studentStatusChip(plain({ status })).label).toBe(status)
    }
  })
})

describe("the owed line", () => {
  it("draws the server's sentence as it arrives", () => {
    expect(owedLine("Owes CSC 402, GST 302")).toBe("Owes CSC 402, GST 302")
  })

  it("draws nothing for a student with nothing owed", () => {
    /*
     * The canvas's `owesOn: !!s2.owes`. Blank and whitespace are nothing too:
     * the API answers null, but an empty label would otherwise draw an empty
     * warn-coloured row under the level — indistinguishable from a rendering
     * fault rather than from a fact.
     */
    for (const nothing of [null, undefined, "", "   "]) {
      expect(owedLine(nothing)).toBeNull()
    }
  })
})
