import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import type { RegistrationField, RegistrationPaletteRow } from "../types"

import {
  ACCEPTED_FILE_TYPES,
  ADD_OPTION_LABEL,
  BOUNDS_UNIT_CHARACTERS,
  BOUNDS_UNIT_VALUE,
  KEEP_ONE_FILE_TYPE,
  MAX_MEGABYTES,
  PINNED_OPTIONS_NOTE,
  acceptChips,
  boundToSend,
  ANOTHER_EXAM_PLACEHOLDER,
  CREDIT_CHOICES,
  KEEP_ONE_EXAM,
  SEEDED_SUB_OPTIONS,
  SITTINGS_CHOICES,
  SUB_QUESTION_TYPES,
  boundToShow,
  subFieldsAfterMovingUp,
  subFieldsAfterTypeChange,
  subQuestionToggleLabel,
  canMoveSubUp,
  canRemoveSub,
  clampCreditsNeeded,
  clampMaxItems,
  clampMinItems,
  creditChipLabel,
  examChips,
  examsAfterToggling,
  groupRuleLine,
  resultsRuleLine,
  megabyteChips,
  newOptionLabel,
  numberBoundToSend,
  optionsMode,
  optionsToSend,
  showsLengthBounds,
  showsNumberBounds,
  toggledAccept,
  NO_PROGRAMME_OPEN,
  PROGRAMME_APPLICANTS_NOTE,
  PROGRAMME_OPTIONS_NOTE,
  programmeList,
  programmeRow,
} from "./field-attributes"

const aField = (over: Partial<RegistrationField> = {}): RegistrationField =>
  ({
    id: 1,
    position: 1,
    type: "select",
    label: "Faculty",
    help: null,
    required: true,
    locked: null,
    lockedBadge: null,
    lockedReason: null,
    optionsPinned: false,
    condition: null,
    ...over,
  }) as RegistrationField

const row = (
  over: Partial<RegistrationPaletteRow> = {}
): RegistrationPaletteRow => ({
  type: "select",
  addable: true,
  takesOptions: true,
  takesPlaceholder: false,
  takesLengthBounds: false,
  takesNumberBounds: false,
  takesFileRules: false,
  takesRequired: true,
  takesCondition: true,
  canBeConditionSource: true,
  repeats: false,
  holdsSubFields: false,
  takesExams: false,
  ...over,
})

describe("how the options list is drawn", () => {
  it("is absent where the type takes no options", () => {
    expect(optionsMode(aField(), row({ takesOptions: false }))).toBe("none")
  })

  it("is editable on an ordinary choice field", () => {
    expect(optionsMode(aField(), row())).toBe("editable")
  })

  /**
   * PINNED IS PER FIELD, from the served `optionsPinned` — and
   * `LockedField::PINNED_OPTION_KEYS` carries FOUR of them: faculty, level,
   * programme type and programme. `state` is a fee key whose options are the
   * fixed list of Nigerian states and are NOT pinned, which is why reading
   * the served flag beats mirroring either list.
   */
  it("is read-only where the server says the options are pinned", () => {
    expect(optionsMode(aField({ optionsPinned: true }), row())).toBe("pinned")
  })

  /*
   * THE PROGRAMME FIELD IS ITS OWN MODE, AND THIS IS THE DEFECT IT CLOSES.
   *
   * A programme field is `optionsPinned`, so it fell into `"pinned"` and drew
   * `PINNED_OPTIONS_NOTE` — "change them in Fees & contract" — which sent a
   * registrar who wanted to change what students can choose to a screen where
   * programmes are not edited. Its options come from Programmes.
   *
   * THE PAIR IS THE ASSERTION. The same `optionsPinned: true` has to answer
   * differently by type, so neither half alone can carry it: drop the new
   * branch and the first fails; return "programme" for everything pinned and
   * the second does.
   */
  it("gives the programme field a mode of its own, not the pinned one", () => {
    expect(
      optionsMode(aField({ type: "programme", optionsPinned: true }), row())
    ).toBe("programme")

    expect(
      optionsMode(aField({ type: "select", optionsPinned: true }), row())
    ).toBe("pinned")
  })

  /*
   * ASKED OF THE TYPE, as the canvas asks it (`f.type === "programme"`), so a
   * programme field that is somehow not flagged pinned still draws its own
   * panel rather than falling through to editable rows — which would offer a
   * registrar the chance to type a programme list by hand.
   */
  it("draws the programme panel on the type even without the pinned flag", () => {
    expect(
      optionsMode(aField({ type: "programme", optionsPinned: false }), row())
    ).toBe("programme")
  })

  it("is absent when the palette has no row for the type", () => {
    expect(optionsMode(aField(), undefined)).toBe("none")
  })

  it("holds the pinned note and the add control's label", () => {
    expect(PINNED_OPTIONS_NOTE).toBe(
      "These match the fee contract's rules so every student can be priced — change them in Fees & contract."
    )
    expect(ADD_OPTION_LABEL).toBe("+ Add option")
  })
})

describe("adding and sending options", () => {
  it("names a new option by its position", () => {
    expect(newOptionLabel([])).toBe("Option 1")
    expect(newOptionLabel(["Option 1", "Option 2"])).toBe("Option 3")
  })

  /**
   * BLANKS ARE DROPPED, because a blank cannot round-trip: TrimStrings and
   * ConvertEmptyStringsToNull are global and recurse into arrays, so an empty
   * box arrives as null, and `options.*` has no `nullable` — the whole write
   * 422s with a framework error bag rather than a typed refusal.
   */
  it("drops a blank option rather than sending one", () => {
    expect(optionsToSend(["Science", "", "Arts"])).toEqual(["Science", "Arts"])
    expect(optionsToSend(["Science", "   "])).toEqual(["Science"])
  })

  it("trims what it sends", () => {
    expect(optionsToSend(["  Science  "])).toEqual(["Science"])
  })

  it("can send an empty list, which the publish gate is what judges", () => {
    expect(optionsToSend(["", "  "])).toEqual([])
  })

  /** Duplicates are NOT dropped: nothing server-side refuses them either. */
  it("keeps duplicates, which nothing refuses", () => {
    expect(optionsToSend(["Science", "Science"])).toEqual([
      "Science",
      "Science",
    ])
  })
})

describe("a length bound", () => {
  /**
   * A CLEARED BOX SENDS NULL, NEVER 0. The canvas writes `+v || 0`; the server
   * stores 0 as 0 and its answer validator guards with `!== null`, so a
   * `maxLength` of 0 refuses every non-empty answer — and one refused answer
   * refuses the whole submission, so a single cleared box would stop every
   * applicant registering. The 0→null rule is already written down in the
   * seeder; this is its client side.
   */
  it("sends null for a cleared box", () => {
    expect(boundToSend("")).toBeNull()
    expect(boundToSend("   ")).toBeNull()
  })

  it("never sends zero for a cleared box", () => {
    expect(boundToSend("")).not.toBe(0)
  })

  /** A typed zero IS a bound, and is sent as one. */
  it("sends a typed zero as zero", () => {
    expect(boundToSend("0")).toBe(0)
  })

  it("sends a figure as a number", () => {
    expect(boundToSend("120")).toBe(120)
  })

  it("sends null rather than a nonsense bound", () => {
    expect(boundToSend("abc")).toBeNull()
    expect(boundToSend("-4")).toBeNull()
    expect(boundToSend("1.5")).toBeNull()
  })

  it("draws an empty box for an absent bound", () => {
    expect(boundToShow(null)).toBe("")
    expect(boundToShow(undefined)).toBe("")
    expect(boundToShow(0)).toBe("0")
    expect(boundToShow(120)).toBe("120")
  })
})

describe("a number bound", () => {
  /**
   * SENT AS THE STRING TYPED, not parsed. The columns are varchar(40) and the
   * snapshot calls them "the strings the registrar typed, not floats" —
   * parsing would turn "1e3" into 1000 and lose what was typed.
   */
  it("sends what was typed, trimmed", () => {
    expect(numberBoundToSend("  1e3 ")).toBe("1e3")
    expect(numberBoundToSend("18")).toBe("18")
  })

  it("sends null for a cleared box", () => {
    expect(numberBoundToSend("")).toBeNull()
    expect(numberBoundToSend("  ")).toBeNull()
  })

  /** And never a number, which would be a different type on the wire. */
  it("never sends a number", () => {
    expect(typeof numberBoundToSend("18")).toBe("string")
  })
})

describe("the file rules", () => {
  it("offers the server's four types and four caps", () => {
    expect(ACCEPTED_FILE_TYPES).toEqual(["PDF", "JPG", "PNG", "DOCX"])
    expect(MAX_MEGABYTES).toEqual([1, 2, 5, 10])
  })

  it("lights the chips the field accepts", () => {
    expect(acceptChips(["PDF", "PNG"])).toEqual([
      { label: "PDF", on: true },
      { label: "JPG", on: false },
      { label: "PNG", on: true },
      { label: "DOCX", on: false },
    ])
  })

  /**
   * COMPARED UPPERCASE, because the server uppercases and trims on write — a
   * list stored before that would otherwise light no chip at all.
   */
  it("lights a chip for a lower-case stored value", () => {
    expect(acceptChips([" pdf "]).find((c) => c.label === "PDF")?.on).toBe(true)
  })

  it("lights nothing for a field with no accept list", () => {
    expect(acceptChips(undefined).every((c) => !c.on)).toBe(true)
    expect(acceptChips([]).every((c) => !c.on)).toBe(true)
  })

  it("adds a type a press turns on", () => {
    expect(toggledAccept(["PDF"], "PNG")).toEqual(["PDF", "PNG"])
  })

  it("removes a type a press turns off", () => {
    expect(toggledAccept(["PDF", "PNG"], "PDF")).toEqual(["PNG"])
  })

  /** Order follows the canonical set, not the click order. */
  it("keeps the canonical order whatever the press order", () => {
    expect(toggledAccept(["DOCX"], "PDF")).toEqual(["PDF", "DOCX"])
  })

  /**
   * THE LAST TYPE CANNOT BE REMOVED: `accept` is `array|min:1` server-side,
   * and the canvas's own refusal is one of only three toasts the whole builder
   * draws. Answering null lets the caller say it instead of sending a 422.
   */
  it("refuses to empty the list, rather than sending a write that 422s", () => {
    expect(toggledAccept(["PDF"], "PDF")).toBeNull()
    expect(KEEP_ONE_FILE_TYPE).toBe("Keep at least one file type")
  })

  it("labels the size chips with their unit", () => {
    expect(megabyteChips(2)).toEqual([
      { label: "1 MB", on: false },
      { label: "2 MB", on: true },
      { label: "5 MB", on: false },
      { label: "10 MB", on: false },
    ])
  })

  it("lights no size chip when the field has no cap", () => {
    expect(megabyteChips(null).every((c) => !c.on)).toBe(true)
  })
})

describe("the bounds rows' gates", () => {
  /**
   * THE LOCK IS THE HALF THE LIFT DROPPED. The canvas's single bounds row is
   * `["text","textarea","number"].indexOf(f.type) >= 0 && !f.locked`, and only
   * the type half was lifted — so the control appeared on four of the eleven
   * locked fields (matric, jamb, surname, first, all short answers) and the
   * write SAVED, because `applyAttributes()` has no locked guard on
   * minLength/maxLength.
   *
   * THE FIXTURE PAIR IS THE SAME FIELD LOCKED AND UNLOCKED, with the served
   * flag identical in both — so only the lock can decide the answer.
   */
  const bounded = (locked: string | null) =>
    ({
      id: 11,
      position: 1,
      type: "text",
      label: "Matric number",
      help: null,
      required: true,
      locked,
      lockedBadge: locked === null ? null : "LOCKED",
      lockedReason: null,
      optionsPinned: false,
      condition: null,
    }) as RegistrationField

  const lengthRow = {
    type: "text",
    addable: true,
    takesOptions: false,
    takesPlaceholder: true,
    takesLengthBounds: true,
    takesNumberBounds: false,
    takesFileRules: false,
    takesRequired: true,
    takesCondition: true,
    canBeConditionSource: true,
    repeats: false,
    holdsSubFields: false,
    takesExams: false,
  } as RegistrationPaletteRow

  const numberRow = {
    ...lengthRow,
    type: "number",
    takesLengthBounds: false,
    takesNumberBounds: true,
  } as RegistrationPaletteRow

  it("draws the length pair on a field the registrar added", () => {
    expect(showsLengthBounds(bounded(null), lengthRow)).toBe(true)
  })

  it("hides the length pair on a locked field", () => {
    expect(showsLengthBounds(bounded("matric"), lengthRow)).toBe(false)
  })

  it("hides it on every locked key, not just the fee ones", () => {
    for (const key of ["matric", "jamb", "surname", "first"]) {
      expect(showsLengthBounds(bounded(key), lengthRow)).toBe(false)
    }
  })

  it("reads the locked key and not the badge", () => {
    /*
     * THE TWO CAN DISAGREE and only `locked` is the wire's truth: `lockedBadge`
     * is derived from it server-side, so a row carrying one without the other
     * is malformed — and a gate reading the badge would then draw a control the
     * write accepts on a locked field. The fixture above keeps them consistent,
     * which is why this needs its own.
     */
    const badgeOnly = { ...bounded(null), lockedBadge: "LOCKED" }
    const keyOnly = { ...bounded("matric"), lockedBadge: null }

    expect(showsLengthBounds(badgeOnly, lengthRow)).toBe(true)
    expect(showsLengthBounds(keyOnly, lengthRow)).toBe(false)
  })

  it("hides the length pair where the served flag says no", () => {
    expect(
      showsLengthBounds(bounded(null), {
        ...lengthRow,
        takesLengthBounds: false,
      })
    ).toBe(false)
  })

  it("hides it for a type the palette does not describe", () => {
    expect(showsLengthBounds(bounded(null), undefined)).toBe(false)
  })

  it("draws the number pair on an unlocked number field", () => {
    expect(showsNumberBounds(bounded(null), numberRow)).toBe(true)
  })

  it("hides the number pair on a locked one", () => {
    /* No locked field is a number today, so this case is unreachable from the
     * screen — it is the canvas's condition on the one row it draws, and a
     * function can be handed what a screen cannot reach. */
    expect(showsNumberBounds(bounded("matric"), numberRow)).toBe(false)
  })

  it("keeps the two pairs apart, so a number field draws one row", () => {
    /* `takesLengthBounds` is short and long answer only and
     * `takesNumberBounds` is number alone, so the two are disjoint — a field
     * never draws both. */
    expect(showsLengthBounds(bounded(null), numberRow)).toBe(false)
    expect(showsNumberBounds(bounded(null), lengthRow)).toBe(false)
  })

  it("names the unit the canvas names, for each pair", () => {
    /* The canvas's `lenUnit` is "value" for a number and "characters"
     * otherwise; the number pair drew no unit at all before. */
    expect(BOUNDS_UNIT_CHARACTERS).toBe("characters")
    expect(BOUNDS_UNIT_VALUE).toBe("value")
    expect(BOUNDS_UNIT_VALUE).not.toBe("")
  })
})

/* ──────────── the programme field's own panel — :145-149, B167 §4 ───────── */

describe("where a programme's options come from", () => {
  const facets = {
    "B.Sc. Microbiology": { faculty: "Science", type: "Degree" },
    "Certificate in Education": { faculty: "Education", type: "Certificate" },
  }

  /*
   * NOT THE FEE-CONTRACT SENTENCE, which is the whole point of the constant.
   * Asserted against it by name, because the failure this closes was drawing
   * that one here.
   */
  it("says the options come from Programmes, and not from the fee contract", () => {
    expect(PROGRAMME_OPTIONS_NOTE).toBe(
      "Options come from Programmes · only Open programmes are listed · " +
        "change them in Programmes."
    )
    expect(PROGRAMME_OPTIONS_NOTE).not.toBe(PINNED_OPTIONS_NOTE)
    expect(PROGRAMME_OPTIONS_NOTE).not.toContain("Fees & contract")
  })

  /*
   * B167 §4's WORDING, NOT THE CANVAS'S EARLIER ONE. The old footnote
   * promised "a searchable list, grouped by faculty" and the student form
   * draws a plain filtered select — so the ruling re-worded the footnote
   * rather than building the control, and the withdrawn promise is asserted
   * absent.
   */
  it("describes the select students actually get", () => {
    expect(PROGRAMME_APPLICANTS_NOTE).toBe(
      "Students pick from a list filtered to the faculty and programme type " +
        "they chose."
    )
    expect(PROGRAMME_APPLICANTS_NOTE).not.toContain("searchable")
    expect(PROGRAMME_APPLICANTS_NOTE).not.toContain("grouped")
  })

  it("composes a row as the name and its type", () => {
    expect(programmeRow("B.Sc. Microbiology", facets)).toBe(
      "B.Sc. Microbiology · Degree"
    )
  })

  /*
   * AND DROPS THE TYPE SEGMENT WHEN THERE IS NO FACET, as the canvas drops it
   * (`p.type ? " · " + p.type : ""`). An old published form carries no facets
   * at all, and a row reading "B.Sc. Microbiology · " is worse than the name
   * alone.
   */
  it("drops the segment rather than trailing a separator", () => {
    expect(programmeRow("B.Sc. Microbiology", {})).toBe("B.Sc. Microbiology")
    expect(programmeRow("X", { X: { faculty: null, type: null } })).toBe("X")
    expect(programmeRow("X", { X: { faculty: null, type: "" } })).toBe("X")
  })

  /*
   * THE DURATION SEGMENT IS HELD. The canvas composes `name · type · {years}
   * years` and nothing serves a duration to this surface —
   * `AdmissionListDimensions::facets()` selects the name, the faculty and the
   * category, and states the omission as deliberate. So the row carries what
   * the facets carry, and this asserts the guess was not made.
   */
  it("does not invent a duration", () => {
    expect(programmeRow("B.Sc. Microbiology", facets)).not.toContain("years")
  })

  it("lists the open programmes, six at most", () => {
    const many = Array.from({ length: 9 }, (_, at) => `P${at}`)

    expect(programmeList(many, {})).toHaveLength(6)
    expect(programmeList(many, {})[0]).toBe("P0")
    expect(programmeList(many, {})).not.toContain("P6")
  })

  /*
   * AND SAYS SO WHEN THERE ARE NONE — the registrar's sentence, which is NOT
   * the student's. A student is told to check back later; a registrar can go
   * and open one.
   */
  it("tells the registrar when nothing is open", () => {
    expect(programmeList([], {})).toEqual([
      "No programme is open for enrolment yet.",
    ])
    expect(NO_PROGRAMME_OPEN).not.toContain("Check back later")
  })
})

/* ──────────────── and the inspector is actually wired to it ─────────────── */

describe("the inspector draws the branch these rules describe", () => {
  /*
   * A SOURCE ASSERTION, AND IT IS THE ONLY KIND AVAILABLE HERE. Nothing in
   * this estate mounts the inspector's options region — `grep -rln
   * "optionsMode"` over `src/` finds this file and `FieldInspector.tsx` and
   * nothing else — so every case above proves a RULE and none of them proves
   * the component obeys it. A `"programme"` mode that no branch renders is a
   * function returning a string into a void, and all forty-odd cases above
   * would still pass.
   */
  const CODE = readFileSync(
    path.resolve(
      process.cwd(),
      "src/modules/registration-form/components/FieldInspector.tsx"
    ),
    "utf8"
  )

  it("renders the programme branch, with all three of its parts", () => {
    expect(CODE).toContain('mode === "programme"')
    expect(CODE).toContain("PROGRAMME_OPTIONS_NOTE")
    expect(CODE).toContain("PROGRAMME_APPLICANTS_NOTE")
    expect(CODE).toContain("programmeList(")
  })

  /*
   * AND IT IS TESTED BEFORE THE PINNED ONE, which is the whole defect in one
   * assertion.
   *
   * A programme field is `optionsPinned`, so a `mode === "pinned"` test
   * reached first would swallow it and draw the fee-contract note again — the
   * exact behaviour this work corrects. Ordering is not something the pure
   * function can express, and it is not something a reader would think to
   * check, so it is asserted here as a position comparison rather than as a
   * shape.
   */
  it("tests for the programme mode before the pinned one", () => {
    const programme = CODE.indexOf('mode === "programme"')
    const pinned = CODE.indexOf('mode === "pinned"')

    expect(programme, "the programme branch").toBeGreaterThan(-1)
    expect(pinned, "the pinned branch").toBeGreaterThan(-1)
    expect(programme).toBeLessThan(pinned)
  })

  /*
   * AND THE FEE-CONTRACT NOTE IS STILL DRAWN, for the three fields it is
   * about. Removing it would be the opposite overcorrection, and faculty,
   * level and programme type each genuinely take their options from the
   * contract's rule dimensions.
   */
  it("keeps the fee-contract note for the fields it is about", () => {
    expect(CODE).toContain("PINNED_OPTIONS_NOTE")
  })

  /*
   * THE READER IS PROVED TO WORK, so the three assertions above can fail.
   * Without this, a path that silently read nothing would satisfy every
   * `toContain` by comparing against the empty string... and in fact would
   * not — but it WOULD fail in a way that reads as a missing branch rather
   * than as a broken test, which is the confusion worth spending four lines
   * to avoid.
   */
  it("read the component it is asserting about", () => {
    expect(CODE.length).toBeGreaterThan(1000)
    expect(CODE).toContain("export function FieldInspector")
  })
})

/**
 * B209'S TWO INSPECTOR PANELS — the clamps and the read-back sentences.
 *
 * The clamps matter twice over: they are what the registrar's keyboard is held
 * to, AND they are the argument for the server's bounds on these columns. A
 * value outside them can only arrive from a hand-made write, which is why
 * `RegistrationFormRules` can refuse it outright rather than coercing it.
 */
describe("B209 · the clamps the builder holds a registrar to", () => {
  it("holds the credits needed between nought and nine", () => {
    expect(clampCreditsNeeded("5")).toBe(5)
    expect(clampCreditsNeeded("0")).toBe(0)
    expect(clampCreditsNeeded("12")).toBe(9)
    expect(clampCreditsNeeded("-3")).toBe(3)
  })

  /** Non-digits are stripped before the clamp, not rejected. */
  it("keeps only the digits of what was typed", () => {
    expect(clampCreditsNeeded("5 subjects")).toBe(5)
    expect(clampCreditsNeeded("abc")).toBe(0)
    expect(clampCreditsNeeded("")).toBe(0)
  })

  it("holds a group's minimum between nought and ten", () => {
    expect(clampMinItems("0")).toBe(0)
    expect(clampMinItems("10")).toBe(10)
    expect(clampMinItems("99")).toBe(10)
  })

  /**
   * ⚠ THE MAXIMUM'S FLOOR IS ONE, NOT NOUGHT — the only asymmetry between the
   * two boxes. A group allowing no entries cannot be answered at all.
   */
  it("holds a group's maximum between one and ten", () => {
    expect(clampMaxItems("0")).toBe(1)
    expect(clampMaxItems("")).toBe(1)
    expect(clampMaxItems("4")).toBe(4)
    expect(clampMaxItems("99")).toBe(10)
  })
})

describe("B209 · the exam chips", () => {
  const CATALOGUE = ["WAEC (WASSCE)", "NECO (SSCE)", "NABTEB", "GCE"]

  it("ticks the exams the field holds", () => {
    const chips = examChips(CATALOGUE, ["NECO (SSCE)"])

    expect(chips.map((chip) => chip.label)).toEqual(CATALOGUE)
    expect(chips.filter((chip) => chip.on).map((chip) => chip.label)).toEqual([
      "NECO (SSCE)",
    ])
  })

  /**
   * ⚠ AN EXAM THE REGISTRAR TYPED KEEPS ITS CHIP, beside the known four. The
   * free box is how a school adds "A Level (JUPEB)", and a chip that vanished
   * on save could never be unticked again.
   */
  it("keeps a chip for an exam the catalogue does not hold", () => {
    const chips = examChips(CATALOGUE, ["WAEC (WASSCE)", "A Level (JUPEB)"])

    expect(chips).toHaveLength(5)
    expect(chips[4]).toEqual({ label: "A Level (JUPEB)", on: true })
  })

  it("adds and removes an exam", () => {
    expect(examsAfterToggling(["WAEC (WASSCE)"], "NABTEB")).toEqual([
      "WAEC (WASSCE)",
      "NABTEB",
    ])

    expect(examsAfterToggling(["WAEC (WASSCE)", "NABTEB"], "NABTEB")).toEqual([
      "WAEC (WASSCE)",
    ])
  })

  /** The last one cannot go — the caller says KEEP_ONE_EXAM instead. */
  it("refuses to empty the list", () => {
    expect(examsAfterToggling(["WAEC (WASSCE)"], "WAEC (WASSCE)")).toBeNull()
    expect(KEEP_ONE_EXAM).toBe("Keep at least one exam")
  })

  it("reads a credit chip as 'or better'", () => {
    expect(creditChipLabel("C6")).toBe("C6 or better")
    expect(CREDIT_CHOICES).toEqual(["C6", "C4", "B3"])
    expect(SITTINGS_CHOICES.map((choice) => choice.label)).toEqual([
      "One sitting",
      "Up to two",
    ])
  })
})

describe("B209 · the sentence each panel reads back", () => {
  it("says the grid's rule in words", () => {
    expect(
      resultsRuleLine({
        minCredits: 5,
        credit: "C6",
        mustSubjects: ["English Language", "Mathematics"],
        sittings: 2,
      })
    ).toBe(
      "Applicants need C6 or better in at least 5 subjects, including English Language and Mathematics. Their best grade in each subject counts, across both sittings."
    )
  })

  it("says so when the grid asks for no minimum", () => {
    expect(
      resultsRuleLine({
        minCredits: 0,
        credit: "C6",
        mustSubjects: [],
        sittings: 1,
      })
    ).toBe(
      "No minimum number of credits. Their best grade in each subject counts, across the one sitting."
    )
  })

  it("names a single required subject without a conjunction", () => {
    expect(
      resultsRuleLine({
        minCredits: 1,
        credit: "C4",
        mustSubjects: ["Mathematics"],
        sittings: 1,
      })
    ).toBe(
      "Applicants need C4 or better in at least 1 subjects, including Mathematics. Their best grade in each subject counts, across the one sitting."
    )
  })

  /**
   * ⚠ "entries" PLURALISES ON THE MAXIMUM WHILE THE NOUN DOES NOT, which reads
   * oddly and is what the canvas writes. The noun is the registrar's own word,
   * so the canvas adds a countable one after it rather than guessing a plural.
   */
  it("says the group's rule, with the canvas's own awkward plural", () => {
    expect(
      groupRuleLine({ minItems: 1, maxItems: 2, itemLabel: "Next of kin" })
    ).toBe(
      "Applicants add at least 1 and up to 2 next of kin entries. Each one asks the questions below."
    )
  })

  it("drops the floor when the group asks for no minimum", () => {
    expect(
      groupRuleLine({ minItems: 0, maxItems: 1, itemLabel: "Next of kin" })
    ).toBe(
      "Applicants add up to 1 next of kin. Each one asks the questions below."
    )
  })

  it("falls back to 'entry' when the group names no noun", () => {
    expect(groupRuleLine({ minItems: 0, maxItems: 1, itemLabel: null })).toBe(
      "Applicants add up to 1 entry. Each one asks the questions below."
    )
  })
})

describe("B209 · editing a group's sub-questions", () => {
  /** A group with no questions is a publish block, so the last one stays. */
  it("refuses to remove the last question", () => {
    expect(canRemoveSub(1)).toBe(false)
    expect(canRemoveSub(2)).toBe(true)
  })

  it("moves every question up but the first", () => {
    expect(canMoveSubUp(0)).toBe(false)
    expect(canMoveSubUp(1)).toBe(true)
  })

  /**
   * A DROPDOWN IS SEEDED WITH TWO OPTIONS when a question becomes one — an
   * empty dropdown is a publish block the registrar did not ask for by
   * changing a type.
   */
  it("seeds two options for a new dropdown", () => {
    expect(SEEDED_SUB_OPTIONS).toEqual(["Option 1", "Option 2"])
  })
})

describe("B209 · the six types a sub-question may take", () => {
  /**
   * NESTING HAS EXACTLY ONE LEVEL. A question inside a group cannot itself be
   * a group, a grid, a file upload or a locked type — which is why this list
   * is six where the palette is seventeen, and why the server's
   * SUB_FIELD_TYPES holds the same six.
   */
  it("offers six types, not the palette's seventeen", () => {
    expect(SUB_QUESTION_TYPES.map((choice) => choice.value)).toEqual([
      "text",
      "phone",
      "email",
      "select",
      "date",
      "number",
    ])
  })

  it("names each one as the builder draws it", () => {
    expect(SUB_QUESTION_TYPES[0].label).toBe("Short answer")
    expect(SUB_QUESTION_TYPES[3].label).toBe("Dropdown")
  })

  it("reads a sub-question's toggle as Required or Optional", () => {
    expect(subQuestionToggleLabel(true)).toBe("Required")
    expect(subQuestionToggleLabel(false)).toBe("Optional")
  })
})

describe("B209 · changing a sub-question's type", () => {
  const rows = () => [
    { type: "text", options: null },
    { type: "text", options: null },
  ]

  it("seeds two options when a question becomes a dropdown", () => {
    const next = subFieldsAfterTypeChange(rows(), 1, "select")

    expect(next[1]).toEqual({
      type: "select",
      options: ["Option 1", "Option 2"],
    })
  })

  /** Options the registrar already wrote are not overwritten by the seed. */
  it("keeps options a dropdown already has", () => {
    const next = subFieldsAfterTypeChange(
      [{ type: "select", options: ["Yes", "No"] }],
      0,
      "select"
    )

    expect(next[0].options).toEqual(["Yes", "No"])
  })

  /** Only a dropdown has options, so every other type clears them. */
  it("clears the options when a dropdown becomes something else", () => {
    const next = subFieldsAfterTypeChange(
      [{ type: "select", options: ["Yes", "No"] }],
      0,
      "date"
    )

    expect(next[0]).toEqual({ type: "date", options: null })
  })

  it("leaves the other questions alone", () => {
    const before = rows()
    const next = subFieldsAfterTypeChange(before, 1, "phone")

    expect(next[0]).toEqual({ type: "text", options: null })
    expect(before[1].type).toBe("text")
  })
})

describe("B209 · reordering a group's questions", () => {
  it("swaps a question with the one above it", () => {
    expect(subFieldsAfterMovingUp(["a", "b", "c"], 1)).toEqual(["b", "a", "c"])
  })

  /** The first cannot move, and asking is not an error. */
  it("leaves the first question where it is", () => {
    expect(subFieldsAfterMovingUp(["a", "b"], 0)).toEqual(["a", "b"])
  })

  it("does not write through the array it was given", () => {
    const before = ["a", "b"]
    subFieldsAfterMovingUp(before, 1)

    expect(before).toEqual(["a", "b"])
  })
})
