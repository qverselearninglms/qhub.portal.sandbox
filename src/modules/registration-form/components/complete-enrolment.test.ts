import { describe, expect, it } from "vitest"

import {
  CHOOSE_PLACEHOLDER,
  GENDER_OPTIONS,
  COMPLETE_ENROLMENT_HEADING,
  COMPLETE_ENROLMENT_NOTE,
  CREATE_STUDENT_RECORD,
  GO_LIVE_TEST_LINE,
  NO_CHOICES,
  PICK_LABELS,
  PICK_ORDER,
  afterProgrammeChange,
  chosenProgramme,
  unavailableProgrammeNote,
  enrolmentRefusalSentence,
  goLiveTestLineShown,
  levelNeeded,
  levelOptions,
  missingPicks,
  picksMissingSentence,
  repairPanelShown,
  studentRecordCreatedLine,
  studentRecordLineShown,
} from "@/modules/registration-form/components/complete-enrolment"
import type {
  EnrolmentPicks,
  PickChoices,
} from "@/modules/registration-form/components/complete-enrolment"
import { REFUSAL_FALLBACK } from "@/modules/registration-form/components/refusal-copy"
import type { SubmissionEnrolmentState } from "@/modules/registration-form/components/submissions"

/**
 * THE TWO PROGRAMMES DIFFER IN THE ONE DIMENSION THE RULES READ: a ladder or
 * none. `levelNeeded()` reads nothing else, so a pair that both had levels
 * would leave the cohort arm — the arm B157 §3 exists for — untested while
 * every assertion passed.
 */
const picks = (over: Partial<EnrolmentPicks> = {}): EnrolmentPicks => ({
  programmes: [
    {
      id: 11,
      name: "Laddered Programme",
      levels: [
        { id: 1, name: "100 Level" },
        { id: 2, name: "200 Level" },
      ],
    },
    { id: 12, name: "Cohort Programme", levels: [] },
  ],
  entryModes: ["UTME", "Direct entry", "Transfer"],
  modesOfStudy: ["Full-time", "Part-time", "Sandwich", "Distance"],
  /*
   * THE QUIET CASE IS THE DEFAULT. Almost every registration resolves its
   * own gender and has an open programme, so the fixture defaults to the
   * four-select panel with no note; the tests that want §5 or §6 ask for
   * them by name, which is what makes those cases legible.
   */
  genderNeeded: false,
  unavailableProgramme: null,
  ...over,
})

const chose = (over: Partial<PickChoices> = {}): PickChoices => ({
  ...NO_CHOICES,
  ...over,
})

/**
 * A refusal in the shape `apiClient` hands a caller — `{ status, data: {
 * error: { code, …operands } } }`, the same fixture `refusal-copy.test.ts`
 * uses. `envelopeOf()` reads `.data.error` and nothing else, so a plausible
 * near-miss (an axios-style `.response.data`) resolves to no code at all and
 * every sentence below falls back, which looks exactly like a broken switch.
 */
const refusal = (code: string, operands: Record<string, unknown> = {}) => ({
  status: 422,
  data: { error: { code, ...operands } },
})

describe("the panel's drawn copy", () => {
  it("carries the canvas's heading and button verbatim", () => {
    expect(COMPLETE_ENROLMENT_HEADING).toBe("Complete enrolment")
    expect(CREATE_STUDENT_RECORD).toBe("Create student record")
  })

  it("names all four picks in the note, as `:406` does", () => {
    expect(COMPLETE_ENROLMENT_NOTE).toContain(
      "didn't ask for programme, level, entry mode or mode of study"
    )
    expect(COMPLETE_ENROLMENT_NOTE).toContain("Choose them to create it.")
  })

  it("uses the single-character ellipsis the canvas types", () => {
    // `Choose...` and `Choose…` are different bytes and look nearly the same
    // in a diff. The canvas's `<option value="">` is the character.
    expect(CHOOSE_PLACEHOLDER).toBe("Choose…")
    expect(CHOOSE_PLACEHOLDER).not.toContain("...")
  })

  it("labels the five selects in the canvas's drawn order", () => {
    // Gender is LAST — B168 §5 appends it to the same grid rather than
    // inserting it among the four, and `:673`'s missing-list appends it too.
    expect(PICK_ORDER.map((key) => PICK_LABELS[key])).toEqual([
      "Programme",
      "Level",
      "Entry mode",
      "Mode of study",
      "Gender",
    ])
  })

  it("offers the two values the column holds", () => {
    // Drawn labels, not stored members: `students.gender` holds FEMALE and
    // MALE, and `genderWord()` folds "female"/"f" and "male"/"m" onto them.
    expect([...GENDER_OPTIONS]).toEqual(["Female", "Male"])
  })

  it("composes B168 §6's sentence for a closed programme", () => {
    expect(
      unavailableProgrammeNote({
        name: "B.Sc. Computer Science",
        state: "CLOSED",
      })
    ).toBe(
      "B.Sc. Computer Science is closed. Reopen it in Programmes to " +
        "complete this enrolment, or choose another open programme."
    )
  })

  it("tells an archived programme to be restored FIRST — B169 §2", () => {
    // `Program::transitions()` gives ARCHIVED only [CLOSED], and the drawn
    // label for that press is "Restore to closed". B168's "Reopen it" would
    // send a registrar looking for a button that is not offered.
    expect(
      unavailableProgrammeNote({ name: "LL.B Law", state: "ARCHIVED" })
    ).toBe(
      "LL.B Law is archived. Restore it to closed, then reopen it in " +
        "Programmes to complete this enrolment, or choose another open " +
        "programme."
    )
  })

  it("says a draft or approved programme is not open YET — B169 §2", () => {
    // Neither has ever admitted anyone, so "is closed" would be untrue of
    // them. §2 groups the two under one sentence.
    const said =
      "Economics isn't open for enrolment yet. Open it in Programmes to " +
      "complete this enrolment, or choose another open programme."

    expect(
      unavailableProgrammeNote({ name: "Economics", state: "DRAFT" })
    ).toBe(said)
    expect(
      unavailableProgrammeNote({ name: "Economics", state: "APPROVED" })
    ).toBe(said)
  })

  it("gives the three cases three different instructions", () => {
    // THE DEFECT IN ONE ASSERTION. What shipped before B169 drew B168's
    // "Reopen it" for CLOSED only and nothing at all for the rest; a lazy
    // widening would draw one sentence for all four states.
    const said = (["CLOSED", "ARCHIVED", "DRAFT"] as const).map((state) =>
      unavailableProgrammeNote({ name: "X", state })
    )

    expect(new Set(said).size).toBe(3)
  })

  it("always offers the second road, whatever the state", () => {
    // The picker offers open programmes only, so "choose another open
    // programme" is the one instruction a registrar can always act on.
    for (const state of ["CLOSED", "ARCHIVED", "DRAFT", "APPROVED"] as const) {
      expect(unavailableProgrammeNote({ name: "X", state })).toContain(
        "or choose another open programme."
      )
    }
  })

  it("quotes the tag inside the success line, with the curly quotes", () => {
    const said = studentRecordCreatedLine("REG-2026-0007")

    expect(said).toBe(
      "✓ Student record created. They now appear on Students, tagged " +
        "“Registered · REG-2026-0007”."
    )
    expect(said).not.toContain('"')
  })

  it("carries B160 §0's go-live sentence verbatim", () => {
    expect(GO_LIVE_TEST_LINE).toBe(
      "Go-live test · no student record. This registration proves the form " +
        "and payment path; it is never added to the roll, and Complete " +
        "enrolment isn't offered."
    )
  })
})

describe("which block a state draws", () => {
  it("offers the repair for exactly one state", () => {
    const states: SubmissionEnrolmentState[] = [
      "ENROLLED",
      "LINKED",
      "PROGRAMME_NEEDED",
      "MATRIC_TAKEN",
      "GO_LIVE_TEST",
      "PENDING",
    ]

    expect(states.filter(repairPanelShown)).toEqual(["PROGRAMME_NEEDED"])
  })

  it("withholds the panel from the go-live test, which is §0's whole point", () => {
    // THE DEFECT THE SIXTH STATE PREVENTS. Before `GO_LIVE_TEST` existed
    // such a row WAS `PROGRAMME_NEEDED`, so this gate would have opened the
    // panel on it and the server would have refused every press.
    expect(repairPanelShown("GO_LIVE_TEST")).toBe(false)
    expect(goLiveTestLineShown("GO_LIVE_TEST")).toBe(true)
  })

  it("never draws two blocks for one state", () => {
    // The canvas CAN: its `ceOn` (`:667`) has no go-live term, so a go-live
    // row would render the panel and the sentence saying the panel isn't
    // offered. Testing one state at a time would not have caught that.
    const states: SubmissionEnrolmentState[] = [
      "ENROLLED",
      "LINKED",
      "PROGRAMME_NEEDED",
      "MATRIC_TAKEN",
      "GO_LIVE_TEST",
      "PENDING",
    ]

    for (const state of states) {
      const drawn = [
        repairPanelShown(state),
        goLiveTestLineShown(state),
        studentRecordLineShown(state),
      ].filter(Boolean)

      expect(drawn.length).toBeLessThanOrEqual(1)
    }
  })

  it("draws the success line only once a student exists", () => {
    expect(studentRecordLineShown("ENROLLED")).toBe(true)
    expect(studentRecordLineShown("PROGRAMME_NEEDED")).toBe(false)
    // LINKED made no new record, so it is not what `:422` reports — the
    // canvas gives linking its own line (`:420`), which is A3's.
    expect(studentRecordLineShown("LINKED")).toBe(false)
  })
})

describe("the level, which is conditional where the canvas draws it flat", () => {
  it("is needed for a programme with a ladder", () => {
    expect(levelNeeded(picks(), chose({ programmeId: 11 }))).toBe(true)
    expect(levelOptions(picks(), chose({ programmeId: 11 }))).toHaveLength(2)
  })

  it("is not needed for a cohort programme, which offers none", () => {
    // B157 §3 and `complete()`'s own comment: demanding one here "would
    // refuse a repair with a sentence naming a field that has no options".
    expect(levelNeeded(picks(), chose({ programmeId: 12 }))).toBe(false)
    expect(levelOptions(picks(), chose({ programmeId: 12 }))).toEqual([])
  })

  it("is reported as needed before a programme is chosen", () => {
    // UNKNOWN IS NOT "NOT NEEDED". Treating it as satisfied would let the
    // button submit three picks and take the server's refusal instead of the
    // canvas's own sentence.
    expect(levelNeeded(picks(), NO_CHOICES)).toBe(true)
  })

  it("finds no programme for an id the server did not serve", () => {
    expect(chosenProgramme(picks(), chose({ programmeId: 99 }))).toBeNull()
  })
})

describe("changing the programme", () => {
  it("drops a level the new programme's ladder does not offer", () => {
    // `levelFrom()` checks only that the level EXISTS, not that it belongs
    // to the chosen programme — so a stale id would be written verbatim and
    // would claim a level the student is not at.
    const after = afterProgrammeChange(
      picks(),
      chose({ programmeId: 11, levelId: 2 }),
      12
    )

    expect(after.programmeId).toBe(12)
    expect(after.levelId).toBeNull()
  })

  it("keeps a level the new programme still offers", () => {
    const after = afterProgrammeChange(
      picks(),
      chose({ programmeId: 11, levelId: 2 }),
      11
    )

    expect(after.levelId).toBe(2)
  })

  it("clears the level when the programme is unchosen", () => {
    const after = afterProgrammeChange(
      picks(),
      chose({ programmeId: 11, levelId: 1 }),
      null
    )

    expect(after.levelId).toBeNull()
  })

  it("leaves the other two picks alone", () => {
    const after = afterProgrammeChange(
      picks(),
      chose({ programmeId: 11, levelId: 1, entry: "UTME", mode: "Full-time" }),
      12
    )

    expect(after.entry).toBe("UTME")
    expect(after.mode).toBe("Full-time")
  })
})

describe("what is still missing", () => {
  it("names all four in the canvas's order when nothing is chosen", () => {
    expect(missingPicks(picks(), NO_CHOICES)).toEqual([
      "programme",
      "level",
      "entry mode",
      "mode of study",
    ])
  })

  it("does not name the level for a cohort programme", () => {
    expect(missingPicks(picks(), chose({ programmeId: 12 }))).toEqual([
      "entry mode",
      "mode of study",
    ])
  })

  it("names the level for a laddered programme that has none chosen", () => {
    expect(missingPicks(picks(), chose({ programmeId: 11 }))).toEqual([
      "level",
      "entry mode",
      "mode of study",
    ])
  })

  it("names nothing once a cohort repair is satisfied with three picks", () => {
    expect(
      missingPicks(
        picks(),
        chose({ programmeId: 12, entry: "UTME", mode: "Full-time" })
      )
    ).toEqual([])
  })

  it("treats whitespace as unchosen", () => {
    expect(
      missingPicks(
        picks(),
        chose({ programmeId: 12, entry: "   ", mode: "Full-time" })
      )
    ).toEqual(["entry mode"])
  })

  it("does not name gender when the server resolved it", () => {
    // THE QUIET CASE, and the one that must not regress: naming gender here
    // would demand a select the panel does not draw — the dead end §5 closes.
    expect(missingPicks(picks(), NO_CHOICES)).not.toContain("student's gender")
  })

  it("names gender last when the server could not resolve it", () => {
    expect(missingPicks(picks({ genderNeeded: true }), NO_CHOICES)).toEqual([
      "programme",
      "level",
      "entry mode",
      "mode of study",
      "student's gender",
    ])
  })

  it("calls it the student's gender, not gender", () => {
    // B168 §5 and `:673`. The possessive is what stops the sentence reading
    // as a question about the registrar.
    const said = picksMissingSentence(
      missingPicks(
        picks({ genderNeeded: true }),
        chose({ programmeId: 12, entry: "UTME", mode: "Full-time" })
      )
    )

    expect(said).toBe("Choose the student's gender.")
  })

  it("stops naming gender once it is chosen", () => {
    expect(
      missingPicks(
        picks({ genderNeeded: true }),
        chose({
          programmeId: 12,
          entry: "UTME",
          mode: "Full-time",
          gender: "Female",
        })
      )
    ).toEqual([])
  })

  it("composes `:669`'s sentence, joined on a comma and no 'and'", () => {
    expect(picksMissingSentence(["programme", "level"])).toBe(
      "Choose the programme, level."
    )
    expect(picksMissingSentence(["mode of study"])).toBe(
      "Choose the mode of study."
    )
  })

  it("says nothing rather than 'Choose the .' for an empty list", () => {
    expect(picksMissingSentence([])).toBeNull()
  })
})

describe("the refusal sentences", () => {
  it("composes the server's own field list, not a local one", () => {
    // THE SERVER'S NAMES, NOT THE CLIENT'S. The two agree today — both say
    // "student's gender" since B168 §5 — but the 422 is the authority, and
    // composing from `fields` rather than from the local list is what keeps
    // a server-side rename from silently drawing the old word.
    const said = enrolmentRefusalSentence(
      refusal("ENROLMENT_PICKS_MISSING", {
        fields: ["programme", "student's gender"],
      })
    )

    expect(said).toBe("Choose the programme, student's gender.")
  })

  it("speaks B157 §7's three sentences exactly", () => {
    expect(enrolmentRefusalSentence(refusal("ENROLMENT_NOT_COMPLETE"))).toBe(
      "This registration isn't complete yet — its fees aren't settled."
    )
    expect(enrolmentRefusalSentence(refusal("ENROLMENT_NO_ACCOUNT"))).toBe(
      "This registration has no account yet. Try again in a minute."
    )
    expect(
      enrolmentRefusalSentence(
        refusal("ENROLMENT_STUDENT_EXISTS", { name: "Amina Abubakar" })
      )
    ).toBe("Amina Abubakar already has a student record.")
  })

  it("keeps the em dash §7 types, not a hyphen", () => {
    const said = enrolmentRefusalSentence(refusal("ENROLMENT_NOT_COMPLETE"))

    expect(said).toContain("—")
    expect(said).not.toContain(" - ")
  })

  it("sends a taken matric to the admission letter, as the canvas does", () => {
    expect(
      enrolmentRefusalSentence(
        refusal("ENROLMENT_MATRIC_TAKEN", { name: "Chinaza Eze" })
      )
    ).toBe(
      "That matric number belongs to Chinaza Eze. Check the admission " +
        "letter, then correct the matric on this registration."
    )
  })

  it("falls back rather than drawing a sentence with a hole in it", () => {
    // A typed code whose operand is missing. " already has a student
    // record." is worse than the generic line, and a missing operand means
    // the payload is not the one these sentences were written against.
    expect(enrolmentRefusalSentence(refusal("ENROLMENT_STUDENT_EXISTS"))).toBe(
      REFUSAL_FALLBACK
    )
    expect(
      enrolmentRefusalSentence(
        refusal("ENROLMENT_PICKS_MISSING", { fields: [] })
      )
    ).toBe(REFUSAL_FALLBACK)
  })

  it("never reaches for the server's own message", () => {
    // B144 §A5(b): "Server `message` never reaches a registrar, including
    // untyped framework 422s."
    const untyped = {
      status: 422,
      data: { message: "The given data was invalid." },
    }

    expect(enrolmentRefusalSentence(untyped)).toBe(REFUSAL_FALLBACK)
    expect(enrolmentRefusalSentence(untyped)).not.toContain("given data")
  })

  it("draws no sentence for the three undrawn codes", () => {
    // `RegistrationFormRefusal` calls each of these UNDRAWN, and all three
    // are unreachable from this panel because it opens only for
    // PROGRAMME_NEEDED. Inventing sentences would be three editorial
    // decisions covering three presses nobody can make.
    for (const code of [
      "ENROLMENT_GO_LIVE_TEST",
      "ENROLMENT_NO_MATRIC",
      "ENROLMENT_NOTHING_TO_LINK",
    ]) {
      expect(enrolmentRefusalSentence(refusal(code))).toBe(REFUSAL_FALLBACK)
    }
  })

  it("gives the five drawn codes five distinct sentences", () => {
    // THE DEFECT IN ONE ASSERTION: a switch that fell through would collapse
    // two of them and each individual expectation above could still be
    // relaxed without this noticing.
    const said = [
      enrolmentRefusalSentence(
        refusal("ENROLMENT_PICKS_MISSING", { fields: ["level"] })
      ),
      enrolmentRefusalSentence(refusal("ENROLMENT_NOT_COMPLETE")),
      enrolmentRefusalSentence(refusal("ENROLMENT_NO_ACCOUNT")),
      enrolmentRefusalSentence(
        refusal("ENROLMENT_STUDENT_EXISTS", { name: "A" })
      ),
      enrolmentRefusalSentence(
        refusal("ENROLMENT_MATRIC_TAKEN", { name: "B" })
      ),
    ]

    expect(new Set(said).size).toBe(said.length)
    expect(said).not.toContain(REFUSAL_FALLBACK)
  })
})
