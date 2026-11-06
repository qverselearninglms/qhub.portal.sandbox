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
  boundToShow,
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
