import { describe, expect, it } from "vitest"

import {
  type ProgrammeLogRow,
  programmeLogLines,
  programmeLogMeta,
  programmeLogSentence,
} from "@/modules/platform-programmes/components/programme-history"

const aRow = (over: Partial<ProgrammeLogRow> = {}): ProgrammeLogRow => ({
  id: 1,
  action: "PROGRAMME_CREATED",
  byName: "A. Rivera",
  at: "2026-10-20T09:00:00.000Z",
  oldValues: null,
  newValues: null,
  labels: null,
  ...over,
})

const statusRow = (
  from: string,
  to: string,
  labels: Record<string, unknown> | null = null
): ProgrammeLogRow =>
  aRow({
    action: "PROGRAM_STATUS_CHANGED",
    oldValues: { status: from },
    newValues: { status: to },
    labels,
  })

describe("the five status sentences", () => {
  it("reads an approval", () => {
    expect(programmeLogSentence(statusRow("DRAFT", "APPROVED"))).toBe(
      "Approved"
    )
  })

  it("reads a return to draft", () => {
    expect(programmeLogSentence(statusRow("APPROVED", "DRAFT"))).toBe(
      "Returned to draft"
    )
  })

  it("reads a close", () => {
    expect(programmeLogSentence(statusRow("OPEN", "CLOSED"))).toBe(
      "Enrolment closed"
    )
  })

  /**
   * THE PAIR THAT ONLY THE EDGE TELLS APART. Both of these land on OPEN, and
   * they are different events: the first is a programme going live, the second
   * is one coming back. An implementation reading only `to` prints the same
   * sentence for both, and whichever it picks is wrong half the time.
   *
   * The two rows differ ONLY in `oldValues.status`, so that field is what the
   * assertion turns on.
   */
  it("tells opening from reopening by where it came FROM", () => {
    expect(
      programmeLogSentence(
        statusRow("APPROVED", "OPEN", { intakeSessionName: "2026/2027" })
      )
    ).toBe("Opened for enrolment 2026/2027")

    expect(
      programmeLogSentence(
        statusRow("CLOSED", "OPEN", { intakeSessionName: "2026/2027" })
      )
    ).toBe("Enrolment reopened")
  })

  /** A row with no labels still reads, without a trailing space. */
  it("opens without a session when the row carries no labels", () => {
    const sentence = programmeLogSentence(statusRow("APPROVED", "OPEN"))

    expect(sentence).toBe("Opened for enrolment")
    expect(sentence).not.toMatch(/\s$/)
  })

  /**
   * An unrecognised destination draws nothing rather than a half-sentence.
   *
   * THE VALUE HAD TO CHANGE, and this is the second place in the module where
   * it did. This used "ARCHIVED" as its example of a status the chain does not
   * know — and B107 made ARCHIVED real, so the assertion would have passed for
   * the opposite reason: a KNOWN status that happens to have no sentence. The
   * guard it names — "a destination nobody taught this function about" — would
   * have had no coverage at all.
   *
   * The sibling trap in platform-programmes.service.test.ts was caught when
   * the union widened; this one was not, because nothing compiles against it.
   * One grep for ARCHIVED across the module's tests finds both.
   */
  it("draws nothing for a status it does not know", () => {
    expect(programmeLogSentence(statusRow("OPEN", "WITHDRAWN"))).toBeNull()
  })

  /**
   * WAS "draws nothing yet for an archive or a restore". Its own docblock said
   * that if Design supplied the sentences THIS test would go red and name what
   * to change — B108's canvas supplies both, so it did, and this is the
   * change. The unknown-status guard above stays true, which is why the two
   * were asserted separately.
   *
   * The words are the canvas's own log calls, not the ruling's prose: RULINGS
   * B108 §3 words the note, the edit error and the toasts, and is silent on
   * the History card.
   */
  it("words an archive and a restore", () => {
    expect(programmeLogSentence(statusRow("CLOSED", "ARCHIVED"))).toBe(
      "Archived"
    )
    expect(programmeLogSentence(statusRow("ARCHIVED", "CLOSED"))).toBe(
      "Restored from archive"
    )
  })

  /**
   * AND A RESTORE IS NOT REPORTED AS A CLOSE.
   *
   * This is the defect the arm was added for: the CLOSED branch read only
   * `to`, so ARCHIVED → CLOSED printed "Enrolment closed" — a restore from the
   * archive indistinguishable from somebody closing enrolment, on the surface
   * whose whole job is being the record of what happened. The two rows differ
   * only in `oldValues.status`, which is what makes this discriminating.
   */
  it("does not report a restore as a close", () => {
    expect(programmeLogSentence(statusRow("ARCHIVED", "CLOSED"))).not.toBe(
      "Enrolment closed"
    )

    /* While the ordinary close still reads as one. */
    expect(programmeLogSentence(statusRow("OPEN", "CLOSED"))).toBe(
      "Enrolment closed"
    )
  })
})

describe("the create sentence", () => {
  it("reads Created", () => {
    expect(programmeLogSentence(aRow())).toBe("Created")
  })
})

describe("the type change", () => {
  /**
   * The label from the post-save snapshot, which is already a label.
   *
   * THE TWO SOURCES DISAGREE IN THIS FIXTURE ON PURPOSE. In a real row they
   * agree — both are taken after the save — so a fixture where they match
   * cannot tell which one the code read, and a mutation dropping the snapshot
   * entirely survives. Making them differ is the only way the assertion
   * discriminates: labels says Postgraduate, newValues would say Degree.
   */
  it("prefers the snapshot's label over the raw key", () => {
    expect(
      programmeLogSentence(
        aRow({
          action: "PROGRAMME_TYPE_CHANGED",
          newValues: { program_category: "DEGREE" },
          labels: { typeLabel: "Postgraduate" },
        })
      )
    ).toBe("Type → Postgraduate")
  })

  /**
   * AND FALLS BACK THROUGH THE LABEL MAP, not through the raw key. `labels` is
   * null for every row written before the slice that added it, so without the
   * map a pre-slice row reads "Type → SECONDARY_SCHOOL" — a shouted constant
   * inside a sentence.
   */
  it("maps the raw key when the row has no labels", () => {
    expect(
      programmeLogSentence(
        aRow({
          action: "PROGRAMME_TYPE_CHANGED",
          newValues: { program_category: "SECONDARY_SCHOOL" },
        })
      )
    ).toBe("Type → Secondary school")
  })

  it("draws nothing when neither source has a type", () => {
    expect(
      programmeLogSentence(aRow({ action: "PROGRAMME_TYPE_CHANGED" }))
    ).toBeNull()
  })
})

describe("the duration change", () => {
  it("names the new duration", () => {
    expect(
      programmeLogSentence(
        aRow({
          action: "PROGRAMME_DURATION_CHANGED",
          newValues: { duration_years: 5 },
        })
      )
    ).toBe("Duration → 5 years")
  })

  /** A non-numeric duration is not a sentence — the column is an integer. */
  it("draws nothing without a numeric duration", () => {
    expect(
      programmeLogSentence(
        aRow({
          action: "PROGRAMME_DURATION_CHANGED",
          newValues: { duration_years: "5" },
        })
      )
    ).toBeNull()
  })
})

describe("the coordinator change", () => {
  it("names the new coordinator", () => {
    expect(
      programmeLogSentence(
        aRow({
          action: "PROGRAMME_COORDINATOR_CHANGED",
          labels: { coordinatorName: "Prof. Ibrahim Garba" },
        })
      )
    ).toBe("Coordinator → Prof. Ibrahim Garba")
  })

  /**
   * CLEARING ONE IS AN EDIT, and the row must say so. A template that drew
   * nothing when the name was absent would make "the coordinator was removed"
   * invisible in the trail — while still writing the row.
   */
  it("says none when the coordinator was cleared", () => {
    expect(
      programmeLogSentence(
        aRow({
          action: "PROGRAMME_COORDINATOR_CHANGED",
          newValues: { coordinator_user_id: null },
          labels: { coordinatorName: null },
        })
      )
    ).toBe("Coordinator → none")
  })
})

describe("the actions with no template", () => {
  /**
   * DELIBERATE, EACH FOR ITS OWN REASON, and asserted so a later reader does
   * not "fix" them by inventing label names. The four course/lecturer keys are
   * declared and documented as "nothing emits this yet"; their drawn sentences
   * need a courseCode and a lecturerName, and `snapshot()` carries neither.
   * FACULTY_CHANGED can never be emitted at all while ruling Q4 stands.
   * FIELD_CHANGED is written on purpose and not drawn on purpose.
   */
  it.each([
    "PROGRAMME_FIELD_CHANGED",
    "PROGRAMME_FACULTY_CHANGED",
    "PROGRAMME_COURSE_ADDED",
    "PROGRAMME_COURSE_REMOVED",
    "PROGRAMME_COURSE_LECTURER_ASSIGNED",
    "PROGRAMME_COURSE_LECTURER_UNASSIGNED",
    "PROGRAM_DELETED",
  ])("draws nothing for %s", (action) => {
    expect(programmeLogSentence(aRow({ action }))).toBeNull()
  })
})

describe("the row's meta line", () => {
  it("reads who and when", () => {
    expect(programmeLogMeta(aRow())).toBe("A. Rivera · 20 Oct 2026")
  })

  /** The row outlives the person; the date still reads, with no stray separator. */
  it("drops a missing actor rather than doubling the separator", () => {
    const meta = programmeLogMeta(aRow({ byName: null }))

    expect(meta).toBe("20 Oct 2026")
    expect(meta).not.toContain(" ·  ")
    expect(meta.startsWith("·")).toBe(false)
  })

  it("drops a missing timestamp", () => {
    expect(programmeLogMeta(aRow({ at: null }))).toBe("A. Rivera")
  })

  it("is empty when it knows neither", () => {
    expect(programmeLogMeta(aRow({ byName: null, at: null }))).toBe("")
  })
})

describe("the eight drawn rows", () => {
  it("keeps the server's order and does not re-sort", () => {
    const rows = [
      aRow({
        id: 9,
        action: "PROGRAM_STATUS_CHANGED",
        oldValues: { status: "DRAFT" },
        newValues: { status: "APPROVED" },
      }),
      aRow({ id: 3, action: "PROGRAMME_CREATED" }),
    ]

    expect(programmeLogLines(rows).map((l) => l.id)).toEqual([9, 3])
  })

  /**
   * UNTEMPLATED ROWS ARE DROPPED, WHICH CAN LEAVE FEWER THAN EIGHT. That is
   * the documented consequence of FIELD_CHANGED having no sentence: rename a
   * programme repeatedly and the card thins out. Asserted so the behaviour is
   * a decision on the record rather than a surprise.
   */
  it("omits the rows it has no sentence for", () => {
    const rows = [
      aRow({ id: 1, action: "PROGRAMME_FIELD_CHANGED" }),
      aRow({ id: 2, action: "PROGRAMME_CREATED" }),
      aRow({ id: 3, action: "PROGRAMME_FIELD_CHANGED" }),
    ]

    const lines = programmeLogLines(rows)

    expect(lines).toHaveLength(1)
    expect(lines[0]?.sentence).toBe("Created")
  })

  /** Eight is the cap. */
  it("draws at most eight", () => {
    const rows = Array.from({ length: 12 }, (_, i) =>
      aRow({ id: i + 1, action: "PROGRAMME_CREATED" })
    )

    expect(programmeLogLines(rows)).toHaveLength(8)
  })

  /**
   * AND THE CAP IS APPLIED AFTER THE DROP, NOT BEFORE.
   *
   * Capping first would count the rows that are never drawn against the eight
   * slots: these twelve rows start with four renames, so a cap-then-filter
   * would take eight rows, throw four of them away and draw four — a
   * programme that had been renamed recently would show a thinner history
   * than one that had not, for no reason the operator could see.
   *
   * Both orders pass a fixture of twelve drawable rows, and both pass a
   * fixture of three with no cap in play. Only >8 rows WITH untemplated ones
   * among them tells them apart.
   */
  it("counts only the rows it draws against the eight", () => {
    const rows = [
      ...Array.from({ length: 4 }, (_, i) =>
        aRow({ id: 100 + i, action: "PROGRAMME_FIELD_CHANGED" })
      ),
      ...Array.from({ length: 10 }, (_, i) =>
        aRow({ id: i + 1, action: "PROGRAMME_CREATED" })
      ),
    ]

    expect(programmeLogLines(rows)).toHaveLength(8)
  })

  /** Every drawn line carries both halves the markup renders. */
  it("carries a sentence and a meta for each line", () => {
    const [line] = programmeLogLines([aRow()])

    expect(line?.sentence).toBe("Created")
    expect(line?.meta).toBe("A. Rivera · 20 Oct 2026")
  })

  it("draws nothing from nothing", () => {
    expect(programmeLogLines([])).toEqual([])
  })
})

/**
 * B162 §2'S TWO SENTENCES — entries 15 and 16.
 *
 * No row of either kind can arrive yet: §2 rules a levels change school-staff
 * only and there is no school-staff path to a programme's levels. These assert
 * the template against the contract `ProgrammeChangeLog::LEVEL_NAMES_LABEL`
 * pins, which is what makes drawing them now something other than a guess.
 */
describe("a levels change", () => {
  const namedRow = (labels: Record<string, unknown> | null): ProgrammeLogRow =>
    aRow({ action: "PROGRAMME_LEVELS_NAMED", labels })

  it("lists the saved names joined with the canvas's separator", () => {
    expect(programmeLogSentence(namedRow({ levelNames: ["ND1", "ND2"] }))).toBe(
      "Levels → ND1 · ND2"
    )
  })

  /** §2's own example, which is the four-rung case and a different joiner count. */
  it("draws §2's worked example verbatim", () => {
    expect(
      programmeLogSentence(
        namedRow({ levelNames: ["ND1", "ND2", "HND1", "HND2"] })
      )
    ).toBe("Levels → ND1 · ND2 · HND1 · HND2")
  })

  /**
   * LADDER ORDER, NOT ALPHABETICAL. "HND1" sorts before "ND1", so a template
   * that sorted — or that a future reader "tidied" by sorting — would print a
   * ladder the programme does not run. The pair is chosen so the two orders
   * differ.
   */
  it("keeps the server's ladder order rather than sorting", () => {
    expect(
      programmeLogSentence(namedRow({ levelNames: ["ND1", "HND1"] }))
    ).toBe("Levels → ND1 · HND1")
  })

  /**
   * THE LABEL KEY IS PART OF A CROSS-REPO CONTRACT. The API pins it as
   * `ProgrammeChangeLog::LEVEL_NAMES_LABEL = 'levelNames'`; a TypeScript file
   * cannot import a PHP constant, so the literal is asserted from this side
   * too. If either moves, the card silently stops drawing entry 15 — a row
   * with no match prints nothing either way.
   */
  it("reads the names from `levelNames` and from no other key", () => {
    expect(programmeLogSentence(namedRow({ levelNames: ["ND1"] }))).toBe(
      "Levels → ND1"
    )
    expect(programmeLogSentence(namedRow({ rungNames: ["ND1"] }))).toBeNull()
    expect(programmeLogSentence(namedRow({ levels: ["ND1"] }))).toBeNull()
  })

  /**
   * NULL RATHER THAN A BARE "Levels → ". `labels` is null on every row written
   * before the slice that added it and on any row the audit service's retry
   * had to strip, which is why every other slot reading it falls back too.
   */
  it("draws nothing when there are no names to list", () => {
    expect(programmeLogSentence(namedRow(null))).toBeNull()
    expect(programmeLogSentence(namedRow({}))).toBeNull()
    expect(programmeLogSentence(namedRow({ levelNames: [] }))).toBeNull()
    expect(
      programmeLogSentence(namedRow({ levelNames: ["", "  "] }))
    ).toBeNull()
  })

  /** `labels` is JSON off the wire, so the element type is guaranteed by nothing. */
  it("drops an element that is not a name instead of printing it", () => {
    expect(
      programmeLogSentence(
        namedRow({ levelNames: ["ND1", null, 200, { name: "ND2" }, "HND1"] })
      )
    ).toBe("Levels → ND1 · HND1")
  })

  it("is not thrown off by a levelNames that is not a list", () => {
    expect(
      programmeLogSentence(namedRow({ levelNames: "ND1 · ND2" }))
    ).toBeNull()
  })

  /** Entry 16 reads differently because nothing is named. */
  it("says the levels went back to the default", () => {
    expect(
      programmeLogSentence(aRow({ action: "PROGRAMME_LEVELS_RESET" }))
    ).toBe("Levels reset to default")
  })

  /**
   * AND IT READS NO NAMES, which is why §2 gives it a key of its own. A reset
   * row that happened to carry a stale `levelNames` must not read as a naming.
   */
  it("ignores any names on a reset row", () => {
    expect(
      programmeLogSentence(
        aRow({
          action: "PROGRAMME_LEVELS_RESET",
          labels: { levelNames: ["ND1", "ND2"] },
        })
      )
    ).toBe("Levels reset to default")
  })

  /** And both reach the card, rather than being drawn and then filtered out. */
  it("puts both on the card", () => {
    const lines = programmeLogLines([
      aRow({ id: 2, action: "PROGRAMME_LEVELS_RESET" }),
      aRow({
        id: 1,
        action: "PROGRAMME_LEVELS_NAMED",
        labels: { levelNames: ["ND1", "ND2"] },
      }),
    ])

    expect(lines.map((line) => line.sentence)).toEqual([
      "Levels reset to default",
      "Levels → ND1 · ND2",
    ])
  })
})
