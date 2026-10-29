import { describe, expect, it } from "vitest"

import {
  CHOOSE_FILE,
  IMPORT_MODES,
  LIST_FILTERS,
  LIST_LIMIT,
  MAX_UPLOAD_MB,
  NO_UPLOADS_YET,
  UPLOAD_ACCEPT,
  UPLOAD_EXTENSIONS,
  UPLOAD_INTRO,
  checkCounts,
  checkFileLine,
  checkRowLines,
  consoleUploadNote,
  fileRefusalSaid,
  filterChipLabel,
  importButton,
  importedToast,
  listCapNote,
  modeNote,
  overflowCount,
  oversizeUpload,
  programmeTypeLabel,
  readableUpload,
  reasonLine,
  reasonSentence,
  studentLine,
  templateCsv,
  templateFilename,
  type AdmissionCheck,
  type AdmissionStudent,
  type AdmissionUpload,
  uploadLine,
  uploadedAtLine,
} from "@/modules/registration-form/components/admission-list"

const PATTERN = "KASU/YYYY/NNNNN"

/** `meta.fields` as the server serves it — the parser's own eight headings. */
const COLUMNS = {
  matric_number: "Matric number",
  jamb_number: "JAMB number",
  surname: "Surname",
  first_name: "First name",
  faculty: "Faculty",
  level: "Level",
  programme_type: "Programme type",
  department: "Department",
}

const SHORT = "KASU"

const CTX = { matricPattern: PATTERN, columns: COLUMNS, short: SHORT }
const NO_PATTERN = { matricPattern: "", columns: COLUMNS, short: SHORT }
const NO_COLUMNS = { matricPattern: PATTERN, columns: {}, short: SHORT }
const NO_SHORT = { matricPattern: PATTERN, columns: COLUMNS, short: "" }

describe("reasonSentence — the eight that can be composed", () => {
  it("says a row has no matric number", () => {
    expect(reasonSentence({ code: "MATRIC_MISSING" }, CTX)).toBe(
      "no matric number"
    )
  })

  it("names the pattern a matric does not match", () => {
    expect(
      reasonSentence({ code: "MATRIC_FORMAT", pattern: "FUTA/YYYY/NNNN" }, CTX)
    ).toBe("matric isn't in the FUTA/YYYY/NNNN format")
  })

  it("prefers the operand's pattern over the draft's", () => {
    /* The two differ on purpose: the operand is the pattern at CHECK time. */
    const said = reasonSentence(
      { code: "MATRIC_FORMAT", pattern: "FUTA/YYYY/NNNN" },
      CTX
    )

    expect(said).toContain("FUTA/YYYY/NNNN")
    expect(said).not.toContain("KASU")
  })

  it("falls back to the draft's pattern when the operand is absent", () => {
    expect(reasonSentence({ code: "MATRIC_FORMAT" }, CTX)).toBe(
      "matric isn't in the KASU/YYYY/NNNNN format"
    )
  })

  it("says nothing rather than a sentence with no pattern in it", () => {
    expect(reasonSentence({ code: "MATRIC_FORMAT" }, NO_PATTERN)).toBeNull()
  })

  it("names the earlier row a matric duplicates", () => {
    expect(reasonSentence({ code: "MATRIC_DUPLICATED", row: 14 }, CTX)).toBe(
      "appears twice in the file (row 14)"
    )
  })

  it("says nothing for a duplicate with no row to name", () => {
    expect(reasonSentence({ code: "MATRIC_DUPLICATED" }, CTX)).toBeNull()
  })

  it("calls a JAMB number invalid without quoting it", () => {
    /* The wire carries `value`; the drawn sentence does not use it. */
    expect(reasonSentence({ code: "JAMB_INVALID", value: "123ABC" }, CTX)).toBe(
      "JAMB number isn't valid"
    )
  })

  /** B113 §3 brought faculty into §2-4's rule: possessive, " or ", the fold. */
  it("lists the faculties a school actually has", () => {
    expect(
      reasonSentence(
        {
          code: "FACULTY_UNKNOWN",
          value: "Medicine",
          allowed: ["Science", "Arts"],
        },
        CTX
      )
    ).toBe("Faculty “Medicine” isn't one of KASU's faculties: Science or Arts")
  })

  it("folds a long faculty list like the other three", () => {
    expect(
      reasonSentence(
        {
          code: "FACULTY_UNKNOWN",
          value: "Medicine",
          allowed: ["A", "B", "C", "D", "E", "F", "G"],
        },
        CTX
      )
    ).toBe(
      "Faculty “Medicine” isn't one of KASU's faculties: A, B, C, D, E, or one of 2 others"
    )
  })

  it("says nothing about faculties when the school has no short name", () => {
    expect(
      reasonSentence(
        { code: "FACULTY_UNKNOWN", value: "Medicine", allowed: ["Science"] },
        NO_SHORT
      )
    ).toBeNull()
  })

  it("says nothing when the school has no faculties to list", () => {
    /* An empty catalogue would otherwise produce "isn't one of ". */
    expect(
      reasonSentence(
        { code: "FACULTY_UNKNOWN", value: "Medicine", allowed: [] },
        CTX
      )
    ).toBeNull()
  })

  it("explains the two warnings that still import", () => {
    expect(reasonSentence({ code: "NAME_MISSING" }, CTX)).toBe(
      "no name — the student types it"
    )
    expect(reasonSentence({ code: "PROGRAMME_INCOMPLETE" }, CTX)).toBe(
      "programme incomplete — the student picks the missing parts"
    )
  })

  it("names the reference a registered student already has", () => {
    expect(
      reasonSentence(
        { code: "ALREADY_REGISTERED", reference: "KASU-2026-0041" },
        CTX
      )
    ).toBe(
      "already registered (KASU-2026-0041) — record updated, registration kept"
    )
  })
})

describe("reasonSentence — the two B112 §2-4 re-cut", () => {
  /**
   * RULINGS §9 LEFT BOTH SILENT because the drawn sentences hardcoded lists
   * production does not hold. B112 §2-4 re-cut them to read the school's own
   * catalogue off the reason, which is the list the server checked against.
   */
  it("names the school's own levels", () => {
    expect(
      reasonSentence(
        {
          code: "LEVEL_UNKNOWN",
          value: "300L",
          allowed: ["Year 1", "Year 2", "Year 3", "Year 4"],
        },
        CTX
      )
    ).toBe(
      "Level “300L” isn't one of KASU's levels: Year 1, Year 2, Year 3 or Year 4"
    )
  })

  /** The withdrawn sentence's hardcoded range must not come back. */
  it("names no range the school did not configure", () => {
    const said = reasonSentence(
      {
        code: "LEVEL_UNKNOWN",
        value: "300L",
        allowed: ["Year 1", "Year 2", "Year 3", "Year 4"],
      },
      CTX
    )

    expect(said).not.toContain("100 Level")
    expect(said).not.toContain("500")
  })

  /**
   * THE KEYS ARE TRANSLATED (§10). `allowed` carries `program_category`
   * values, so the raw operand would print database identifiers in a sentence
   * contradicting the words the clerk typed.
   */
  it("names the programme types the school offers, in display words", () => {
    expect(
      reasonSentence(
        {
          code: "PROGRAMME_TYPE_UNKNOWN",
          value: "Diploma",
          allowed: [
            "CERTIFICATE",
            "DEGREE",
            "POSTGRADUATE",
            "SECONDARY_SCHOOL",
          ],
        },
        CTX
      )
    ).toBe(
      "Programme type “Diploma” isn't one KASU offers: Certificate, Degree, Postgraduate or Secondary school"
    )
  })

  it("prints no database identifier", () => {
    const said = reasonSentence(
      {
        code: "PROGRAMME_TYPE_UNKNOWN",
        value: "Diploma",
        allowed: ["DEGREE", "SECONDARY_SCHOOL"],
      },
      CTX
    )

    expect(said).not.toContain("SECONDARY_SCHOOL")
    expect(said).not.toContain("_")
    expect(said).toContain("Secondary school")
  })

  /**
   * THE WIRE'S ORDER IS THE CATALOGUE'S ORDER, so it is not re-sorted. The
   * fixture is deliberately NOT alphabetical in display words — "Secondary
   * school" sorts after "Postgraduate" but the catalogue hands them over in
   * key order, and a sort would move it.
   */
  it("keeps the order the wire sent", () => {
    expect(
      reasonSentence(
        {
          code: "PROGRAMME_TYPE_UNKNOWN",
          value: "Diploma",
          allowed: ["SECONDARY_SCHOOL", "DEGREE"],
        },
        CTX
      )
    ).toContain("Secondary school or Degree")
  })

  /**
   * THE SCHOOL'S NAME IS WITHHELD RATHER THAN FILLED IN. The canvas draws
   * `form.short || "the school"`; the user took this module's own convention
   * instead — `refusal-copy.ts`: "a missing operand means the payload is not
   * the one these sentences were written against". Reachable: the server
   * casts `short_name` to a string, so "" is a real value.
   */
  it("says nothing when the school has no short name", () => {
    expect(
      reasonSentence(
        { code: "LEVEL_UNKNOWN", value: "300L", allowed: ["Year 1"] },
        NO_SHORT
      )
    ).toBeNull()
    expect(
      reasonSentence(
        {
          code: "PROGRAMME_TYPE_UNKNOWN",
          value: "Diploma",
          allowed: ["DEGREE"],
        },
        NO_SHORT
      )
    ).toBeNull()
  })

  it("says nothing when the catalogue arrives empty", () => {
    /* Not reachable on this code — the server emits no skip for a dimension
       it cannot check — so this is the defensive arm, kept and named. */
    expect(
      reasonSentence({ code: "LEVEL_UNKNOWN", value: "300L", allowed: [] }, CTX)
    ).toBeNull()
  })

  it("says nothing for a code added before its sentence", () => {
    expect(reasonSentence({ code: "SOMETHING_NEW" }, CTX)).toBeNull()
  })
})

describe("reasonLine", () => {
  it("joins a row's reasons as the canvas joins them", () => {
    expect(
      reasonLine([{ code: "MATRIC_MISSING" }, { code: "JAMB_INVALID" }], CTX)
    ).toBe("no matric number; JAMB number isn't valid")
  })

  /**
   * THE STAND-IN FOR "NO DRAWN SENTENCE" IS NO LONGER VALUE_TOO_LONG, which
   * B112 §4 words. A fixture that kept it would have stopped testing what it
   * claims the moment the sentence shipped — and would have passed either way.
   */
  it("drops the unworded ones and keeps the rest", () => {
    expect(
      reasonLine([{ code: "SOMETHING_NEW" }, { code: "MATRIC_MISSING" }], CTX)
    ).toBe("no matric number")
  })

  it("answers an empty line when no reason can be worded", () => {
    /* The row is still listed by the caller — its number and matric are facts
     * worth showing even when the reason cannot be. */
    expect(reasonLine([{ code: "SOMETHING_NEW" }], CTX)).toBe("")
  })
})

const row = (over: Partial<AdmissionCheck["rows"][number]> = {}) => ({
  row: 2,
  matric: "KASU/2026/10301",
  values: {},
  action: "ADD" as const,
  skipped: [],
  warnings: [],
  ...over,
})

const check = (over: Partial<AdmissionCheck> = {}): AdmissionCheck => ({
  file: { name: "roll.csv", rowsInSheet: 3, columns: [], columnsUnmatched: [] },
  counts: { newStudents: 2, updates: 1, skipped: 0 },
  rows: [],
  ...over,
})

describe("checkRowLines", () => {
  it("lists skipped rows before warned ones", () => {
    const got = checkRowLines(
      check({
        rows: [
          row({ row: 2, warnings: [{ code: "NAME_MISSING" }] }),
          row({ row: 3, matric: "", skipped: [{ code: "MATRIC_MISSING" }] }),
        ],
      }),
      CTX
    )

    /* The warned row comes FIRST in the payload, so only the ordering can put
     * the skip ahead of it. */
    expect(got.map((line) => line.row)).toEqual([3, 2])
    expect(got.map((line) => line.refusing)).toEqual([true, false])
  })

  it("shows an em dash for a row with no matric", () => {
    expect(
      checkRowLines(
        check({
          rows: [row({ matric: "", skipped: [{ code: "MATRIC_MISSING" }] })],
        }),
        CTX
      )[0]?.matric
    ).toBe("—")
  })

  it("leaves out rows that import cleanly", () => {
    expect(checkRowLines(check({ rows: [row()] }), CTX)).toEqual([])
  })

  it("never lists a warning on a row that is already skipped", () => {
    /* A skipped row's warnings are not its reason for being skipped. */
    const got = checkRowLines(
      check({
        rows: [
          row({
            skipped: [{ code: "MATRIC_MISSING" }],
            warnings: [{ code: "NAME_MISSING" }],
          }),
        ],
      }),
      CTX
    )

    expect(got).toHaveLength(1)
    expect(got[0]?.message).toBe("no matric number")
  })

  it("caps the list at eight", () => {
    const many = Array.from({ length: 12 }, (_, at) =>
      row({ row: at + 2, skipped: [{ code: "MATRIC_MISSING" }] })
    )

    expect(checkRowLines(check({ rows: many }), CTX)).toHaveLength(8)
  })

  it("still lists a row whose only reason cannot be worded", () => {
    const got = checkRowLines(
      check({
        rows: [
          row({
            skipped: [{ code: "SOMETHING_NEW" }],
          }),
        ],
      }),
      CTX
    )

    expect(got).toHaveLength(1)
    expect(got[0]?.message).toBe("")
    expect(got[0]?.matric).toBe("KASU/2026/10301")
  })

  it("lists nothing before a file is checked", () => {
    expect(checkRowLines(undefined, CTX)).toEqual([])
  })
})

describe("overflowCount", () => {
  it("counts the rows the cap left out", () => {
    const many = Array.from({ length: 12 }, (_, at) =>
      row({ row: at + 2, skipped: [{ code: "MATRIC_MISSING" }] })
    )

    expect(overflowCount(check({ rows: many }))).toBe(4)
  })

  it("counts only rows that would have been listed", () => {
    /* Twelve rows, eight of them clean — nothing overflows. */
    const rows = [
      ...Array.from({ length: 8 }, (_, at) => row({ row: at + 2 })),
      ...Array.from({ length: 4 }, (_, at) =>
        row({ row: at + 10, skipped: [{ code: "MATRIC_MISSING" }] })
      ),
    ]

    expect(overflowCount(check({ rows }))).toBe(0)
  })

  it("is zero before a file is checked", () => {
    expect(overflowCount(undefined)).toBe(0)
  })
})

describe("checkCounts", () => {
  it("reads the server's three numbers and never recounts them", () => {
    expect(
      checkCounts(
        check({ counts: { newStudents: 5, updates: 2, skipped: 3 } })
      ).map((c) => [c.value, c.label])
    ).toEqual([
      [5, "new students"],
      [2, "updates"],
      [3, "rows skipped"],
    ])
  })

  it("marks the skipped count only when there is one", () => {
    expect(
      checkCounts(
        check({ counts: { newStudents: 1, updates: 0, skipped: 0 } })
      )[2]?.tone
    ).toBe("var(--txt3)")
    expect(
      checkCounts(
        check({ counts: { newStudents: 1, updates: 0, skipped: 1 } })
      )[2]?.tone
    ).toBe("var(--neg)")
  })

  /**
   * THE COUNTS COME FROM THE API, which is what keeps the import honestly
   * refused while a reason has no sentence: a row skipped only for
   * An unworded skip is still counted, so the registrar sees a skip they cannot
   * yet read the reason for — rather than a file that looks clean.
   */
  it("counts a row whose reason this surface cannot word", () => {
    const only = check({
      counts: { newStudents: 0, updates: 0, skipped: 1 },
      rows: [
        row({
          action: "SKIP",
          skipped: [{ code: "SOMETHING_NEW" }],
        }),
      ],
    })

    expect(checkCounts(only)[2]?.value).toBe(1)
    expect(checkRowLines(only, CTX)[0]?.message).toBe("")
    expect(importButton(only).enabled).toBe(false)
  })

  it("is all zeroes before a file is checked", () => {
    expect(checkCounts(undefined).map((c) => c.value)).toEqual([0, 0, 0])
  })
})

describe("checkFileLine", () => {
  it("names the file and its row count", () => {
    expect(checkFileLine(check())).toBe("roll.csv · 3 rows")
  })

  /**
   * " rows" EVEN FOR ONE, which is what the canvas draws (`:566`). This test
   * asserted an invented singular — better English than the drawn line, and
   * not this repo's call to make. The grammar is raised with Design; until
   * they re-cut it, the drawn words are the words.
   */
  it("says rows even for a single row, as drawn", () => {
    expect(
      checkFileLine(
        check({
          file: {
            name: "one.csv",
            rowsInSheet: 1,
            columns: [],
            columnsUnmatched: [],
          },
        })
      )
    ).toBe("one.csv · 1 rows")
  })

  it("says nothing before a file is checked", () => {
    expect(checkFileLine(undefined)).toBe("")
  })
})

describe("importButton", () => {
  it("counts the rows that would land", () => {
    expect(
      importButton(
        check({ counts: { newStudents: 5, updates: 2, skipped: 3 } })
      )
    ).toEqual({ label: "Import 7 students", enabled: true })
  })

  it("says student in the singular", () => {
    expect(
      importButton(
        check({ counts: { newStudents: 1, updates: 0, skipped: 0 } })
      ).label
    ).toBe("Import 1 student")
  })

  it("counts updates as landing, not only new students", () => {
    expect(
      importButton(
        check({ counts: { newStudents: 0, updates: 3, skipped: 0 } })
      ).label
    ).toBe("Import 3 students")
  })

  it("refuses a file where nothing would land", () => {
    expect(
      importButton(
        check({ counts: { newStudents: 0, updates: 0, skipped: 4 } })
      )
    ).toEqual({ label: "Nothing to import", enabled: false })
  })

  it("refuses before a file is checked", () => {
    expect(importButton(undefined).enabled).toBe(false)
  })
})

describe("importedToast", () => {
  it("names added and updated always", () => {
    expect(
      importedToast({
        rowsInSheet: 3,
        added: 2,
        updated: 1,
        removed: 0,
        skipped: 0,
      })
    ).toBe("2 added · 1 updated")
  })

  it("names removed and skipped only when there are some", () => {
    expect(
      importedToast({
        rowsInSheet: 9,
        added: 2,
        updated: 1,
        removed: 3,
        skipped: 3,
      })
    ).toBe("2 added · 1 updated · 3 removed · 3 skipped")
  })

  it("leaves a zero removed out", () => {
    expect(
      importedToast({
        rowsInSheet: 5,
        added: 2,
        updated: 1,
        removed: 0,
        skipped: 2,
      })
    ).toBe("2 added · 1 updated · 2 skipped")
  })
})

describe("the import modes", () => {
  /**
   * THE WIRE VALUES ARE UPPERCASE and the canvas's are not.
   * `AdmissionListUpload::MODES` is `['MERGE','REPLACE']` behind a
   * `Rule::in`, so the canvas's "merge" would 422 on every import.
   */
  it("uses the values the API validates", () => {
    expect(IMPORT_MODES.map((mode) => mode.value)).toEqual(["MERGE", "REPLACE"])
  })

  it("labels them as the canvas does", () => {
    expect(IMPORT_MODES.map((mode) => mode.label)).toEqual([
      "Add & update",
      "Replace the list",
    ])
  })

  it("explains that merge removes nobody", () => {
    expect(modeNote("MERGE")).toBe(
      "Adds new matric numbers and updates existing ones. Nobody is removed."
    )
  })

  it("explains that replace keeps anyone registered", () => {
    expect(modeNote("REPLACE")).toContain(
      "except anyone who has already registered, who is always kept"
    )
  })

  it("says different things for the two modes", () => {
    expect(modeNote("MERGE")).not.toBe(modeNote("REPLACE"))
  })
})

describe("the upload control", () => {
  /** RULINGS §12: the API's four formats, not the canvas's one. */
  it("accepts every format the server reads", () => {
    expect(UPLOAD_ACCEPT).toBe(".csv,.txt,.xlsx,.xls")
    expect(UPLOAD_ACCEPT).toContain(".xls")
  })

  /**
   * THE LABEL AND THE PICKER AGREE AGAIN (B112 §5). The label named one of the
   * four formats the picker offered; §5 widened the label rather than
   * narrowing the picker. The helper above it still says CSV on purpose —
   * "A CSV remains the template you download."
   */
  it("names no single format in the label, and still offers CSV as the template", () => {
    expect(CHOOSE_FILE).toBe("Choose file")
    expect(CHOOSE_FILE).not.toContain("CSV")
    expect(UPLOAD_INTRO).toContain("A CSV with one row per admitted student.")
  })
})

describe("fileRefusalSaid", () => {
  const refusal = (code: string) => ({
    status: 422,
    data: { error: { code } },
  })

  /**
   * THE WIRE STRINGS, PINNED — and the plausible ones refused.
   *
   * `AdmissionListParser` declares only `ADMISSION_LIST_NO_MATRIC_COLUMN`; it
   * inherits the other two from `AliasMappedSheetParser`, which it shares with
   * the roll importer, so they carry a `ROLL_` prefix. Assuming the prefix
   * shipped a dead branch: "The file is empty." was unreachable from the day
   * it was written, and its test passed because the fixture carried the same
   * invented code the switch did.
   *
   * THE SECOND HALF OF EACH PAIR IS THE DISCRIMINATING ONE. Pinning only the
   * real string would have passed just as well with the wrong branch present
   * beside it; refusing the invented one is what fails.
   */
  it("reads the codes the server actually sends, not the ones that look right", () => {
    expect(fileRefusalSaid(refusal("ROLL_SHEET_EMPTY"))).toBe(
      "The file is empty."
    )
    expect(fileRefusalSaid(refusal("ADMISSION_LIST_EMPTY"))).toBeNull()

    expect(fileRefusalSaid(refusal("ROLL_FILE_UNREADABLE"))).not.toBeNull()
    expect(fileRefusalSaid(refusal("ADMISSION_LIST_UNREADABLE"))).toBeNull()

    /* The one that IS the admission list's own. */
    expect(
      fileRefusalSaid(refusal("ADMISSION_LIST_NO_MATRIC_COLUMN"))
    ).not.toBeNull()
    expect(fileRefusalSaid(refusal("ROLL_NO_MATRIC_COLUMN"))).toBeNull()
  })

  it("words the two whole-file refusals the canvas draws", () => {
    expect(fileRefusalSaid(refusal("ROLL_SHEET_EMPTY"))).toBe(
      "The file is empty."
    )
    expect(fileRefusalSaid(refusal("ADMISSION_LIST_NO_MATRIC_COLUMN"))).toBe(
      "No matric number column found. The first row must be headings — download the template to see them."
    )
  })

  /**
   * THE THIRD SENTENCE, RE-CUT (B112 §7). The old one told the registrar to
   * convert to CSV, which ruling §12 had made false, so it was left unworded
   * and escalated. This is the sentence that answers it, and it names the four
   * formats rather than only saying the read failed — §7 covers an unaccepted
   * extension as well as bytes the reader cannot parse.
   *
   * THE WITHDRAWN SENTENCE MUST NOT COME BACK, which the second assertion
   * pins: it survives in the canvas only behind a dead `if (false)`.
   */
  it("words a file it could not read, without naming CSV alone", () => {
    expect(fileRefusalSaid(refusal("ROLL_FILE_UNREADABLE"))).toBe(
      "That file couldn't be read. Upload a CSV or an Excel workbook (.csv, .txt, .xlsx or .xls)."
    )
    expect(fileRefusalSaid(refusal("ROLL_FILE_UNREADABLE"))).not.toContain(
      "Save As"
    )
    expect(UPLOAD_ACCEPT).toContain(".xlsx")
  })

  /**
   * AN UNTYPED 422 EARNS NOTHING, which is what Laravel's own `mimes:` failure
   * is — `{ message, errors: { file: [...] } }`, no envelope and no code. §7
   * words that case too, so it is caught before the upload rather than here;
   * see `readableUpload`.
   */
  /**
   * THE CAP COMES FROM THE SERVER ON THE SERVER'S PATH (B113 §9). The typed
   * refusal carries `maxMb`, so the sentence is composed from the cap that
   * actually refused the file rather than from this client's copy of it.
   */
  it("words an oversize file with the cap the server sent", () => {
    expect(
      fileRefusalSaid({
        status: 422,
        data: { error: { code: "ROLL_FILE_TOO_LARGE", maxMb: 25 } },
      })
    ).toBe(
      "That file is over 25 MB. Split the list or remove empty columns, then upload it again."
    )
  })

  /**
   * AND FALLS BACK TO ITS OWN when the operand is missing or not a number —
   * a sentence with a hole where the number goes is worse than one naming a
   * cap that is almost certainly still right.
   */
  it("falls back to its own cap when the operand is unusable", () => {
    for (const operands of [{}, { maxMb: "25" }, { maxMb: null }]) {
      expect(
        fileRefusalSaid({
          status: 422,
          data: { error: { code: "ROLL_FILE_TOO_LARGE", ...operands } },
        })
      ).toBe(
        "That file is over 10 MB. Split the list or remove empty columns, then upload it again."
      )
    }
  })

  /**
   * THE ONE SENTENCE THAT IS NOT ABOUT THE FILE. B113 §9 narrowed the
   * server's catch-all so this stopped arriving as "that file couldn't be
   * read" — which sent a registrar to re-save a file that was never the
   * problem. The second assertion is the one that would catch a regression
   * of that narrowing on the client side.
   */
  it("says a failure on our side is ours, and not the file's", () => {
    const said = fileRefusalSaid({
      status: 422,
      data: { error: { code: "ADMISSION_LIST_IMPORT_FAILED" } },
    })

    expect(said).toBe(
      "The list couldn't be imported because of a problem on our side. Nothing was changed — try again in a few minutes."
    )
    expect(said).not.toContain("Upload a CSV")
    expect(said).toContain("Nothing was changed")
  })

  it("has no sentence for a refusal that carries no code", () => {
    expect(
      fileRefusalSaid({
        status: 422,
        data: {
          message: "The given data was invalid.",
          errors: { file: ["x"] },
        },
      })
    ).toBeNull()
  })

  it("has no sentence for a refusal of another kind", () => {
    expect(fileRefusalSaid(refusal("MISSING_PERMISSION"))).toBeNull()
    expect(fileRefusalSaid(new Error("socket hang up"))).toBeNull()
    expect(fileRefusalSaid(undefined)).toBeNull()
  })
})

describe("the or-list B112 §2-4 rules", () => {
  const levels = (allowed: string[]) =>
    reasonSentence({ code: "LEVEL_UNKNOWN", value: "x", allowed }, CTX)

  it("joins two with ' or '", () => {
    expect(levels(["Year 1", "Year 2"])).toContain("Year 1 or Year 2")
  })

  it("joins one with nothing", () => {
    expect(levels(["Year 1"])).toContain("levels: Year 1")
  })

  it("lists all six at six, with no comma before 'or'", () => {
    const said = levels(["A", "B", "C", "D", "E", "F"]) ?? ""

    expect(said).toContain("A, B, C, D, E or F")
    /* "or one of N others", not the "isn't one of" in the sentence itself. */
    expect(said).not.toContain("or one of")
  })

  /** Seven is the first that folds: five listed, then the remainder. */
  it("folds past six, with a comma before 'or'", () => {
    expect(levels(["A", "B", "C", "D", "E", "F", "G"])).toContain(
      "A, B, C, D, E, or one of 2 others"
    )
  })

  it("counts the remainder from five, not from six", () => {
    const said = levels(["A", "B", "C", "D", "E", "F", "G", "H"]) ?? ""

    expect(said).toContain("or one of 3 others")
    expect(said).not.toContain("or one of 2 others")
  })

  /**
   * ALL FOUR REASONS OF THIS SHAPE NOW SHARE THE RULE. Faculty was the one
   * left outside it — B112 §2-4 did not rule it and the canvas left its line
   * untouched, so it was escalated rather than changed; B113 §3 brought it
   * in. This asserts the four read alike, which is the thing the escalation
   * was about.
   */
  it("reads the same way for all four dimensions", () => {
    const three = ["A", "B", "C"]
    const sentences = [
      reasonSentence(
        { code: "FACULTY_UNKNOWN", value: "x", allowed: three },
        CTX
      ),
      reasonSentence(
        { code: "LEVEL_UNKNOWN", value: "x", allowed: three },
        CTX
      ),
      reasonSentence(
        { code: "PROGRAMME_TYPE_UNKNOWN", value: "x", allowed: three },
        CTX
      ),
    ]

    for (const said of sentences) {
      expect(said).toContain("A, B or C")
      expect(said).toContain("KASU")
      expect(said?.endsWith(".")).toBe(false)
    }
  })
})

describe("reasonSentence — VALUE_TOO_LONG (B112 §4)", () => {
  /**
   * THE LIMIT IS THE SERVER'S, NOT THE CANVAS'S. The canvas carries its own
   * MAXLEN table whose surname and first-name caps are 60 where the columns
   * are 100, whose faculty and department are 100 and 150 where the columns
   * are 200, and which omits level and programme_type (both 40) entirely.
   * `limit` is the width the check actually ran against.
   */
  it("names the column and the server's own limit", () => {
    expect(
      reasonSentence(
        {
          code: "VALUE_TOO_LONG",
          field: "first_name",
          limit: 100,
          length: 140,
        },
        CTX
      )
    ).toBe("First name is too long — keep it to 100 characters")
  })

  it("prints the limit it was sent, not one of the canvas's", () => {
    /* 60 is the canvas's number for this column; 100 is the column's. */
    expect(
      reasonSentence(
        { code: "VALUE_TOO_LONG", field: "surname", limit: 100, length: 120 },
        CTX
      )
    ).toContain("100 characters")
    expect(
      reasonSentence(
        { code: "VALUE_TOO_LONG", field: "surname", limit: 100, length: 120 },
        CTX
      )
    ).not.toContain("60")
  })

  /** The two columns the canvas's table has no entry for at all. */
  it("words the two columns the canvas never checks", () => {
    expect(
      reasonSentence(
        { code: "VALUE_TOO_LONG", field: "level", limit: 40, length: 55 },
        CTX
      )
    ).toBe("Level is too long — keep it to 40 characters")
    expect(
      reasonSentence(
        {
          code: "VALUE_TOO_LONG",
          field: "programme_type",
          limit: 40,
          length: 63,
        },
        CTX
      )
    ).toBe("Programme type is too long — keep it to 40 characters")
  })

  /**
   * NEVER THE RAW KEY. The heading rides the list query and the reason rides
   * the check mutation, so an empty map is reachable — and the server is
   * explicit about why the key must not be shown: "Showing a registrar
   * `programme_type` is showing them a column name."
   */
  it("says nothing rather than showing the column's key", () => {
    expect(
      reasonSentence(
        {
          code: "VALUE_TOO_LONG",
          field: "programme_type",
          limit: 40,
          length: 63,
        },
        NO_COLUMNS
      )
    ).toBeNull()
  })

  it("says nothing for a field the served map does not hold", () => {
    expect(
      reasonSentence(
        { code: "VALUE_TOO_LONG", field: "guardian", limit: 40, length: 55 },
        CTX
      )
    ).toBeNull()
  })

  it("says nothing when the limit is not a number", () => {
    expect(
      reasonSentence(
        { code: "VALUE_TOO_LONG", field: "surname", length: 120 },
        CTX
      )
    ).toBeNull()
  })

  /**
   * CAPITALISED AND WITHOUT A FULL STOP, which is what the canvas pushes and
   * what the "; " join needs. The ruling's table writes all three new
   * sentences with a trailing period; the canvas writes none, and these are
   * fragments joined into one line beside eight lower-case ones. Raised with
   * Design; the canvas is the drawn artefact and is followed here.
   */
  it("reads as a fragment beside the eight already drawn", () => {
    const line = reasonLine(
      [
        { code: "MATRIC_MISSING" },
        { code: "VALUE_TOO_LONG", field: "surname", limit: 100, length: 120 },
      ],
      CTX
    )

    expect(line).toBe(
      "no matric number; Surname is too long — keep it to 100 characters"
    )
    expect(line.endsWith(".")).toBe(false)
  })
})

describe("readableUpload", () => {
  it("accepts each of the four the server reads, in any case", () => {
    expect(readableUpload("roll.csv")).toBe(true)
    expect(readableUpload("roll.txt")).toBe(true)
    expect(readableUpload("roll.xlsx")).toBe(true)
    expect(readableUpload("roll.XLS")).toBe(true)
    expect(readableUpload("2026 intake.final.csv")).toBe(true)
  })

  it("refuses what the picker's accept attribute cannot", () => {
    expect(readableUpload("roll.pdf")).toBe(false)
    expect(readableUpload("roll.numbers")).toBe(false)
    expect(readableUpload("roll")).toBe(false)
    expect(readableUpload(".csv")).toBe(false)
    /* Not a suffix match on the name's middle. */
    expect(readableUpload("roll.csv.pdf")).toBe(false)
  })

  /** The cap this client gates on, and the sentence both paths draw. */
  it("gates on the server's own cap", () => {
    expect(MAX_UPLOAD_MB).toBe(10)
    expect(oversizeUpload(MAX_UPLOAD_MB)).toBe(
      "That file is over 10 MB. Split the list or remove empty columns, then upload it again."
    )
  })

  it("offers exactly the extensions the picker filters on", () => {
    expect(UPLOAD_EXTENSIONS.map((each) => `.${each}`).join(",")).toBe(
      UPLOAD_ACCEPT
    )
  })
})

describe("the history card's empty state", () => {
  /** B112 §6, canvas `:336`. The card drew a heading over nothing before it. */
  it("says what the card will hold once something is imported", () => {
    expect(NO_UPLOADS_YET).toBe(
      "No lists uploaded yet. Each import is listed here with who uploaded it and what changed."
    )
  })
})

describe("uploadLine", () => {
  const upload = (over: Partial<AdmissionUpload> = {}): AdmissionUpload => ({
    file: { name: "roll.csv" },
    mode: "MERGE",
    uploadedBy: "Amina Rivera",
    uploadedAt: "2026-10-21T13:32:00Z",
    counts: { rowsInSheet: 3, added: 2, updated: 1, removed: 0, skipped: 0 },
    ...over,
  })

  it("names the file and what the mode did", () => {
    expect(uploadLine(upload()).line).toBe("roll.csv · added & updated")
    expect(uploadLine(upload({ mode: "REPLACE" })).line).toBe(
      "roll.csv · replaced the list"
    )
  })

  /**
   * "Uploaded by {name} · {d Mon yyyy} · {HH:MM}" — B144 §C2(c), which
   * changes TWO things: the name is prefixed, and it comes BEFORE the date.
   *
   * The shipped line was "21 Oct 2026 · 14:32 · Amina Rivera · …" — the date
   * first and a bare name after it, which reads as two timestamps to anyone
   * who does not already know the third part is a person.
   */
  it("names the uploader first, and says that is what it is", () => {
    expect(uploadLine(upload()).sub).toBe(
      "Uploaded by Amina Rivera · 21 Oct 2026 · 14:32 · 2 added, 1 updated"
    )
  })

  /**
   * §C2(c) WORDS ONLY THE POPULATED CASE, and the part is still dropped
   * rather than left as a gap: "Uploaded by  · 21 Oct 2026" is worse than the
   * date alone, and an import by a job rather than a person is the real
   * source of the null (`uploadedBy: string | null`).
   */
  it("leaves out a part it does not have rather than an empty gap", () => {
    expect(uploadLine(upload({ uploadedBy: null })).sub).toBe(
      "21 Oct 2026 · 14:32 · 2 added, 1 updated"
    )
    expect(uploadLine(upload({ uploadedBy: null })).sub).not.toContain(
      "Uploaded by"
    )
    expect(uploadLine(upload({ uploadedAt: null })).sub).toBe(
      "Uploaded by Amina Rivera · 2 added, 1 updated"
    )
  })

  it("names removed and skipped only when there are some", () => {
    expect(
      uploadLine(
        upload({
          counts: {
            rowsInSheet: 9,
            added: 2,
            updated: 1,
            removed: 3,
            skipped: 1,
          },
        })
      ).sub
    ).toContain("2 added, 1 updated, 3 removed, 1 skipped")
  })
})

describe("uploadedAtLine", () => {
  /**
   * IN LAGOS, AND THE INSTANT IS EXPLICIT. This asserted the test runner's
   * own clock back — see `publishedAtLine`'s block in publish-tab.test.ts for
   * the full reason the pair agreed about the wrong hour.
   */
  it("stamps the canvas's format, in Lagos", () => {
    expect(uploadedAtLine("2026-01-05T08:07:00Z")).toBe("5 Jan 2026 · 09:07")
  })

  /** The upload that lands after midnight WAT is stamped the next day. */
  it("rolls to the school's own day", () => {
    expect(uploadedAtLine("2026-01-05T23:30:00Z")).toBe("6 Jan 2026 · 00:30")
  })

  it("says nothing for a missing or unreadable stamp", () => {
    expect(uploadedAtLine(null)).toBe("")
    expect(uploadedAtLine("not a date")).toBe("")
  })
})

describe("studentLine", () => {
  /**
   * `programmeType` IS THE STORED KEY, not the display word the canvas draws.
   * The column holds `program_category` — DEGREE, SECONDARY_SCHOOL — and the
   * fixture said "Degree" until this was corrected: `programmeTypeLabel`
   * passes an unrecognised value through, so a display-word fixture made the
   * translation untestable and the test passed either way.
   */
  const student = (over: Partial<AdmissionStudent> = {}): AdmissionStudent => ({
    matricNumber: "KASU/2026/10301",
    jambNumber: null,
    surname: "Okeke",
    firstName: "Ada",
    faculty: "Science",
    level: "100 Level",
    programmeType: "DEGREE",
    department: null,
    registeredSubmissionRef: null,
    registered: false,
    ...over,
  })

  it("puts the first name before the surname", () => {
    expect(studentLine(student()).name).toBe("Ada Okeke")
  })

  it("joins the programme's three parts", () => {
    expect(studentLine(student()).programme).toBe(
      "Science · 100 Level · Degree"
    )
  })

  /**
   * THE KEY IS TRANSLATED AND THE OTHER TWO ARE NOT — faculty and level store
   * the catalogue's own human names. SECONDARY_SCHOOL is the discriminating
   * one: it is the only key whose label is not simply itself re-cased, so a
   * row carrying it is where an untranslated column shows.
   */
  it("shows the programme type as a word, never as its key", () => {
    const line = studentLine(student({ programmeType: "SECONDARY_SCHOOL" }))

    expect(line.programme).toBe("Science · 100 Level · Secondary school")
    expect(line.programme).not.toContain("SECONDARY_SCHOOL")
    expect(line.programme).not.toContain("_")
  })

  it("passes a type the map does not hold through unchanged", () => {
    /* A fifth category added to the enum still prints something true. */
    expect(studentLine(student({ programmeType: "SANDWICH" })).programme).toBe(
      "Science · 100 Level · SANDWICH"
    )
  })

  it("leaves faculty and level exactly as the catalogue spells them", () => {
    expect(
      studentLine(student({ faculty: "Social Sciences", level: "Year 1" }))
        .programme
    ).toBe("Social Sciences · Year 1 · Degree")
  })

  it("shows an em dash where there is no name or programme", () => {
    expect(studentLine(student({ firstName: null, surname: null })).name).toBe(
      "—"
    )
    expect(
      studentLine(student({ faculty: null, level: null, programmeType: null }))
        .programme
    ).toBe("—")
  })

  it("skips a blank part rather than leaving a stray separator", () => {
    expect(studentLine(student({ level: "  " })).programme).toBe(
      "Science · Degree"
    )
    /* A whitespace-only type is dropped, not translated into something. */
    expect(studentLine(student({ programmeType: "  " })).programme).toBe(
      "Science · 100 Level"
    )
  })

  it("marks a registered student", () => {
    expect(studentLine(student({ registered: true }))).toMatchObject({
      status: "REGISTERED",
      tone: "var(--accent)",
    })
    expect(studentLine(student()).status).toBe("NOT YET")
  })
})

describe("listCapNote", () => {
  /** RULINGS §11: `matching`, not `total`. */
  it("says how many the filter matched", () => {
    expect(listCapNote(70, 60)).toBe(
      "Showing 60 of 70 — search to find a student."
    )
  })

  it("says nothing when every match is on the page", () => {
    expect(listCapNote(60, 60)).toBeNull()
    expect(listCapNote(3, 60)).toBeNull()
  })

  it("names the server's page size", () => {
    expect(LIST_LIMIT).toBe(60)
  })
})

describe("the filter chips", () => {
  it("uses the values the API validates", () => {
    expect(LIST_FILTERS.map((f) => f.value)).toEqual([
      "all",
      "registered",
      "not-registered",
    ])
  })

  it("carries each chip's own count", () => {
    expect(filterChipLabel("Registered", 41)).toBe("Registered · 41")
  })
})

describe("programmeTypeLabel", () => {
  /**
   * RULINGS §10. No live consumer until §9's sentence lands — the only place
   * programme-type's `allowed` is printed is that sentence.
   */
  it("translates a key a registrar would not recognise", () => {
    expect(programmeTypeLabel("SECONDARY_SCHOOL")).not.toBe("SECONDARY_SCHOOL")
    expect(programmeTypeLabel("DEGREE")).toBe("Degree")
  })

  it("falls back to the raw value for a category the map has not caught up with", () => {
    expect(programmeTypeLabel("APPRENTICESHIP")).toBe("APPRENTICESHIP")
  })
})

describe("templateCsv", () => {
  const HEADINGS = [
    "Matric number",
    "JAMB number",
    "Surname",
    "First name",
    "Faculty",
    "Level",
    "Programme type",
    "Department",
  ]

  it("heads the file with the server's own column names", () => {
    expect(templateCsv(HEADINGS).split("\n")[0]).toBe(
      "Matric number,JAMB number,Surname,First name,Faculty,Level,Programme type,Department"
    )
  })

  /**
   * NO SAMPLE ROW — B144 §C2(a): "It would be imported as a student. The
   * template is the header row only."
   *
   * FOUR TESTS WERE DELETED TO GET HERE, and what they asserted is worth
   * recording, because it was all true and it was the problem. The template
   * appended a row built from the school's own `matricExample` and its pinned
   * faculty, level and programme type — a better example than the canvas's
   * demo values, which is exactly what made it dangerous. A registrar
   * downloads the template, types their intake under the example and uploads
   * it; the example goes up with the rest, and a student with the matric
   * number the form shows every applicant as a specimen is admitted.
   *
   * The reasoning those tests carried — "a template teaching values a school
   * does not have teaches a skipped row" — was answering the wrong question.
   * A skipped row is a line in a report. An imported one is a person on the
   * admission list who can register.
   */
  it("carries one line and no data row", () => {
    const csv = templateCsv(HEADINGS)

    expect(csv.trim().split("\n")).toHaveLength(1)
    expect(csv).toBe(
      "Matric number,JAMB number,Surname,First name,Faculty,Level,Programme type,Department\n"
    )
  })

  /**
   * AND IT TAKES NOTHING BUT THE HEADINGS, which is the half a wording test
   * cannot hold: an optional sample parameter is one call site away from
   * coming back, and a template with a row in it looks correct.
   */
  it("takes the headings and nothing else", () => {
    expect(templateCsv).toHaveLength(1)
  })

  it("names no student the school has, example or otherwise", () => {
    const csv = templateCsv(HEADINGS)

    for (const value of ["KASU/2026/10234", "Science", "100 Level", "Degree"]) {
      expect(csv).not.toContain(value)
    }
  })

  it("ends with a newline so the header is terminated", () => {
    expect(templateCsv(HEADINGS).endsWith("\n")).toBe(true)
  })

  it("names the file after the institution", () => {
    expect(templateFilename("kasu")).toBe("kasu-admission-list-template.csv")
  })
})

describe("consoleUploadNote — B144 §E6", () => {
  it("is §E6's sentence, with the school named", () => {
    expect(consoleUploadNote("KASU")).toBe(
      "Uploading from the console comes in a later update. KASU's registry can upload the list in its own portal now."
    )
  })

  /**
   * NULL WITHOUT A NAME. The second sentence names the school, and "'s
   * registry can upload the list in its own portal now" is not a sentence —
   * so the whole note is withheld rather than half of it shipped, which is
   * the same rule `goLiveManaged` and the portal's 403 composer apply to
   * their own `{short}`.
   */
  it("says nothing rather than half of it", () => {
    expect(consoleUploadNote("")).toBeNull()
    expect(consoleUploadNote("   ")).toBeNull()
  })

  it("trims, so a padded short name does not double the space", () => {
    expect(consoleUploadNote(" KASU ")).toContain("KASU's registry")
  })
})
