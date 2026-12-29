import { describe, expect, it } from "vitest"

import type { RenderableField } from "@/modules/registration-form/components/field-renderer"
import {
  type AnswerRefusal,
  type CheckContext,
  type RefusalCode,
  answerRefusalSaid,
  checkAnswer,
  checkUpload,
  matchesJamb,
  matchesMatric,
  matricExpression,
} from "@/modules/registration-form/public/answer-check"

/**
 * WHETHER AN ANSWER WILL BE ACCEPTED — S9B.3.
 *
 * EVERY SENTENCE ASSERTED HERE IS DRAWN: the canvas's `check()`
 * (`regform.js:112-132`) and its upload handler (`:239-241`) for fourteen of
 * them, and B94 §4 for the last four. Where this file asserts behaviour the
 * canvas does NOT have, it is because the SERVER has it and the server accepts
 * the submission.
 */

const CTX: CheckContext = {
  matricPattern: "KASU/YYYY/NNNNN",
  matricExample: "KASU/2026/10234",
  short: "KASU",
}

/**
 * B94 §4's catch-all, written out rather than imported.
 *
 * The module keeps it private, and pinning the LITERAL is the stronger
 * assertion anyway: comparing the constant against itself would pass however
 * the sentence changed.
 */
const CATCH_ALL_SAID =
  "This answer didn't go through. Check it and try again — your other answers are saved."

const field = (over: Partial<RenderableField> = {}): RenderableField => ({
  id: 1,
  position: 1,
  type: "text",
  label: "Surname",
  help: null,
  required: true,
  locked: null,
  condition: null,
  ...over,
})

describe("the institution's matric format", () => {
  /**
   * A BLANK PATTERN ACCEPTS ANYTHING, and this is the assertion that keeps
   * this module on the server's side rather than the canvas's. The drawn
   * `patRe("")` builds `/^$/i`, which matches only the empty string — so a
   * school that has not set a format would have EVERY student refused. The
   * server returns true: "refusing every number against a format nobody
   * published would refuse every student."
   */
  it("checks nothing when no format has been published", () => {
    for (const pattern of [null, "", "   "]) {
      expect(matchesMatric(pattern, "anything at all")).toBe(true)
    }
  })

  /** And a published format is still enforced, so the above is not "always true". */
  it("still enforces a format that has been published", () => {
    expect(matchesMatric("KASU/YYYY/NNNNN", "KASU/2026/10234")).toBe(true)
    expect(matchesMatric("KASU/YYYY/NNNNN", "not a matric number")).toBe(false)
  })

  /**
   * A RUN OF Ns IS ONE DIGIT EITHER SIDE of its own width — four to six for
   * five Ns — "because registries number their intakes to their own width".
   */
  it("allows a serial one digit either side of the drawn width", () => {
    const pattern = "KASU/YYYY/NNNNN"

    expect(matchesMatric(pattern, "KASU/2026/1234")).toBe(true)
    expect(matchesMatric(pattern, "KASU/2026/123456")).toBe(true)
    expect(matchesMatric(pattern, "KASU/2026/123")).toBe(false)
    expect(matchesMatric(pattern, "KASU/2026/1234567")).toBe(false)
  })

  it("reads YYYY as the admission year and nothing else", () => {
    expect(matchesMatric("KASU/YYYY/NNNNN", "KASU/20X6/10234")).toBe(false)
    expect(matchesMatric("KASU/YYYY/NNNNN", "KASU/999/10234")).toBe(false)
  })

  /**
   * THE PATTERN'S LITERALS ARE ESCAPED, which this pins with a "." — an
   * unescaped pattern would let any character stand where the registrar wrote
   * a full stop.
   */
  it("treats the pattern's punctuation as itself", () => {
    expect(matchesMatric("A.NNN", "A.123")).toBe(true)
    expect(matchesMatric("A.NNN", "AX123")).toBe(false)
  })

  it("ignores case, as the drawn expression does", () => {
    expect(matchesMatric("KASU/YYYY/NNNNN", "kasu/2026/10234")).toBe(true)
  })

  it("anchors at both ends", () => {
    expect(matchesMatric("KASU/YYYY/NNNNN", "XKASU/2026/10234")).toBe(false)
    expect(matchesMatric("KASU/YYYY/NNNNN", "KASU/2026/10234X")).toBe(false)
  })

  it("builds the expression the server's docblock describes", () => {
    expect(matricExpression("KASU/YYYY/NNNNN").source).toBe(
      "^KASU\\/\\d{4}\\/\\d{4,6}$"
    )
  })
})

describe("a JAMB registration number", () => {
  it("is ten or eleven digits then two letters", () => {
    expect(matchesJamb("20261234567AB")).toBe(true)
    expect(matchesJamb("2026123456AB")).toBe(true)
    expect(matchesJamb("202612345AB")).toBe(false)
    expect(matchesJamb("202612345678AB")).toBe(false)
    expect(matchesJamb("20261234567A")).toBe(false)
  })

  it("accepts the letters in either case", () => {
    expect(matchesJamb("20261234567ab")).toBe(true)
  })
})

describe("an answer that is not there", () => {
  it("is refused only when the field is required", () => {
    expect(checkAnswer(field(), "", CTX)).toEqual({ code: "REQUIRED" })
    expect(checkAnswer(field({ required: false }), "", CTX)).toBeNull()
  })

  it("counts whitespace and an empty list as nothing", () => {
    expect(checkAnswer(field(), "   ", CTX)).toEqual({ code: "REQUIRED" })
    expect(
      checkAnswer(field({ type: "checks", options: ["A"] }), [], CTX)
    ).toEqual({ code: "REQUIRED" })
  })

  /**
   * A CONSENT BOX IS EMPTY UNLESS IT IS EXACTLY `true` (`v !== true`), so a
   * box turned on and off again is the same as one never touched — and a
   * truthy value that is not `true` does not agree to anything.
   */
  it("treats a consent box as unticked unless it is exactly true", () => {
    const box = field({ type: "consent" })

    expect(checkAnswer(box, true, CTX)).toBeNull()

    for (const value of [false, "", "yes", undefined, null] as const) {
      expect(checkAnswer(box, value, CTX)).toEqual({ code: "REQUIRED" })
    }
  })

  /** A text block is never refused, whatever it is given. */
  it("never refuses a text block", () => {
    expect(checkAnswer(field({ type: "note" }), "", CTX)).toBeNull()
  })

  /**
   * AND REQUIRED WINS OVER FORMAT, which is the drawn order: an empty email
   * field is told it is required, not told to enter a full address.
   */
  it("says required before it says the format is wrong", () => {
    expect(checkAnswer(field({ type: "email" }), "", CTX)).toEqual({
      code: "REQUIRED",
    })
  })
})

describe("the format arms", () => {
  it("checks a matric field against the institution's format", () => {
    const matric = field({ locked: "matric" })

    expect(checkAnswer(matric, "KASU/2026/10234", CTX)).toBeNull()
    expect(checkAnswer(matric, "12345", CTX)).toEqual({
      code: "MATRIC_FORMAT",
    })
  })

  it("checks an email address and a Nigerian mobile number", () => {
    expect(checkAnswer(field({ type: "email" }), "a@b", CTX)).toEqual({
      code: "EMAIL_FORMAT",
    })
    expect(checkAnswer(field({ type: "email" }), "a@b.ng", CTX)).toBeNull()

    expect(checkAnswer(field({ type: "phone" }), "12345", CTX)).toEqual({
      code: "PHONE_FORMAT",
    })
    expect(
      checkAnswer(field({ type: "phone" }), "0803 123 4567", CTX)
    ).toBeNull()
  })

  it("reads number bounds that arrive as strings", () => {
    const bounded = field({ type: "number", min: "18", max: "60" })

    expect(checkAnswer(bounded, "30", CTX)).toBeNull()
    expect(checkAnswer(bounded, "17", CTX)).toEqual({
      code: "NUMBER_BELOW_MINIMUM",
    })
    expect(checkAnswer(bounded, "61", CTX)).toEqual({
      code: "NUMBER_ABOVE_MAXIMUM",
    })
    expect(checkAnswer(bounded, "thirty", CTX)).toEqual({
      code: "NUMBER_EXPECTED",
    })
  })

  /** A bound nobody set is not a bound of zero. */
  it("ignores an unset bound", () => {
    expect(
      checkAnswer(field({ type: "number", min: "", max: null }), "-5", CTX)
    ).toBeNull()
  })

  it("checks length bounds on the two text types only", () => {
    const bounds = { minLength: 3, maxLength: 5 }

    expect(checkAnswer(field(bounds), "ab", CTX)).toEqual({
      code: "LENGTH_BELOW_MINIMUM",
    })
    expect(checkAnswer(field(bounds), "abcdef", CTX)).toEqual({
      code: "LENGTH_ABOVE_MAXIMUM",
    })
    expect(
      checkAnswer(field({ ...bounds, type: "textarea" }), "ab", CTX)
    ).toEqual({ code: "LENGTH_BELOW_MINIMUM" })

    /* A select carries no length bound, so the same answer passes. */
    expect(
      checkAnswer(
        field({ ...bounds, type: "select", options: ["ab"] }),
        "ab",
        CTX
      )
    ).toBeNull()
  })

  /**
   * A DAY THAT EXISTED, and not merely a parseable string. `new
   * Date("2026-02-31")` is a valid instant in MARCH, so checking parseability
   * would accept a date no month had — and the student would be told nothing
   * until the server refused it.
   */
  it("refuses a date no month had", () => {
    const day = field({ type: "date" })

    expect(checkAnswer(day, "2006-03-14", CTX)).toBeNull()
    expect(checkAnswer(day, "2026-02-31", CTX)).toEqual({
      code: "DATE_EXPECTED",
    })
    expect(checkAnswer(day, "14/03/2006", CTX)).toEqual({
      code: "DATE_EXPECTED",
    })
  })
})

describe("an option that is no longer offered", () => {
  /**
   * REACHABLE WITHOUT ANYBODY MISBEHAVING: the answers live on the device, so
   * a registrar publishing a new version between a student starting and
   * finishing can remove the option they already picked.
   */
  it("refuses a single choice the form has dropped", () => {
    const picker = field({ type: "select", options: ["Science", "Arts"] })

    expect(checkAnswer(picker, "Arts", CTX)).toBeNull()
    expect(checkAnswer(picker, "Law", CTX)).toEqual({
      code: "OPTION_NOT_OFFERED",
    })
  })

  it("refuses when any one of several choices has been dropped", () => {
    const boxes = field({ type: "checks", options: ["A", "B"] })

    expect(checkAnswer(boxes, ["A", "B"], CTX)).toBeNull()
    expect(checkAnswer(boxes, ["A", "C"], CTX)).toEqual({
      code: "OPTION_NOT_OFFERED",
    })
  })

  it("has nothing to check on a field that offers no options", () => {
    expect(checkAnswer(field(), "whatever", CTX)).toBeNull()
  })
})

describe("an upload", () => {
  const upload = field({ type: "file", accept: ["PDF", "JPG"], maxMB: 10 })

  it("accepts a listed type within the limit", () => {
    expect(checkUpload(upload, { name: "letter.pdf", size: 1024 })).toBeNull()
  })

  /** JPEG and JPG are the same thing, as the drawn handler says. */
  it("reads a .jpeg as a JPG", () => {
    expect(checkUpload(upload, { name: "photo.jpeg", size: 1024 })).toBeNull()
  })

  it("refuses a type the field does not accept", () => {
    expect(checkUpload(upload, { name: "sheet.xlsx", size: 1024 })).toEqual({
      code: "FILE_TYPE_NOT_ACCEPTED",
    })
  })

  it("refuses a file over the limit, and reports its size", () => {
    expect(
      checkUpload(upload, { name: "scan.pdf", size: 12 * 1048576 })
    ).toEqual({ code: "FILE_TOO_LARGE", sizeBytes: 12 * 1048576 })
  })

  /**
   * TYPE BEFORE SIZE, which is the drawn order and the server's. A 12 MB
   * spreadsheet on a PDF field is told the type is wrong — the thing that
   * would still be wrong after shrinking it.
   */
  it("names the type first when both are wrong", () => {
    expect(
      checkUpload(upload, { name: "sheet.xlsx", size: 12 * 1048576 })
    ).toEqual({ code: "FILE_TYPE_NOT_ACCEPTED" })
  })
})

describe("what the student is told", () => {
  it("says nothing when there is nothing to say", () => {
    expect(answerRefusalSaid(null, field(), CTX)).toBe("")
  })

  /** Three sentences for one code, chosen on the control. */
  it("asks for the thing the control actually needs", () => {
    const said = (type: string) =>
      answerRefusalSaid({ code: "REQUIRED" }, field({ type }), CTX)

    expect(said("text")).toBe("This is required")
    expect(said("consent")).toBe("Tick the box to continue")
    expect(said("file")).toBe("Upload this file")
  })

  /**
   * THE REGISTRAR'S OWN EXAMPLE FIRST. The server serves `matricExample`
   * beside the pattern for this sentence, so the drawn string surgery on the
   * pattern is the fallback for a form that has no example set.
   */
  it("shows the registrar's example, and derives one only if there is none", () => {
    expect(answerRefusalSaid({ code: "MATRIC_FORMAT" }, field(), CTX)).toBe(
      "Use the format on your admission letter — KASU/2026/10234"
    )

    expect(
      answerRefusalSaid({ code: "MATRIC_FORMAT" }, field(), {
        ...CTX,
        matricExample: null,
      })
    ).toBe("Use the format on your admission letter — KASU/2026/10234")

    expect(
      answerRefusalSaid({ code: "MATRIC_FORMAT" }, field(), {
        matricPattern: "ABU/YYYY/NNNN",
        matricExample: null,
        short: "ABU",
      })
    ).toBe("Use the format on your admission letter — ABU/2026/10234")
  })

  it("composes the bounds from the field's own spec", () => {
    expect(
      answerRefusalSaid(
        { code: "NUMBER_BELOW_MINIMUM" },
        field({ type: "number", min: "18" }),
        CTX
      )
    ).toBe("At least 18")

    expect(
      answerRefusalSaid(
        { code: "LENGTH_ABOVE_MAXIMUM" },
        field({ maxLength: 5 }),
        CTX
      )
    ).toBe("At most 5 characters")
  })

  it("names the accepted types and the size that was too big", () => {
    const upload = field({ type: "file", accept: ["PDF", "JPG"], maxMB: 10 })

    expect(
      answerRefusalSaid({ code: "FILE_TYPE_NOT_ACCEPTED" }, upload, CTX)
    ).toBe("That file type isn't accepted — use PDF, JPG")

    expect(
      answerRefusalSaid(
        { code: "FILE_TOO_LARGE", sizeBytes: 12.34 * 1048576 },
        upload,
        CTX
      )
    ).toBe("That file is 12.3 MB — the limit is 10 MB")
  })

  /**
   * THE THREE ADMISSION-LIST REFUSALS ARE RENDERED THOUGH NEVER PRODUCED
   * HERE. B94 §17 closed the prefill and there is no public read of the list,
   * so these only ever arrive from the submit — and a student whose details
   * disagree with their admission letter meets them there.
   */
  it("renders the refusals only the submit can produce", () => {
    expect(
      answerRefusalSaid({ code: "MATRIC_NOT_ON_ADMISSION_LIST" }, field(), CTX)
    ).toBe(
      "We couldn't match those details to KASU's admission list. Check them against your admission letter."
    )

    expect(
      answerRefusalSaid(
        { code: "ADMISSION_RECORD_DISAGREES", recordValue: "Science" },
        field(),
        CTX
      )
    ).toBe(
      "Your admission is for Science. Contact the registry if that's wrong."
    )
  })

  it("draws B94 §4's four sentences", () => {
    const said = (code: string) => answerRefusalSaid({ code }, field(), CTX)

    expect(said("OPTION_NOT_OFFERED")).toBe(
      "That choice isn't available any more. Pick one from the list."
    )
    expect(said("DATE_EXPECTED")).toBe("Enter a date, like 14/03/2006.")
    expect(said("ANSWER_SHAPE_UNEXPECTED")).toBe(
      "We couldn't read this answer. Clear it and enter it again."
    )
    expect(said("SOMETHING_A_LATER_SERVER_ADDED")).toBe(
      "This answer didn't go through. Check it and try again — your other answers are saved."
    )
  })

  /**
   * A SENTENCE WITH NO OPERAND IS THE CATCH-ALL, NOT HALF A SENTENCE.
   *
   * REACHABLE WITHOUT A BUG: the answers live on the device across a
   * republish, so a version that has gained a maximum length can refuse an
   * answer the browser is still describing with the old field spec. The
   * operand is read off the FIELD, so it is simply not there.
   *
   * EACH ASSERTION IS TWO-SIDED — the catch-all is drawn AND the half
   * sentence is not — because a test that only checked "says something" would
   * pass on "At most  characters".
   */
  it("falls back rather than printing a sentence with a hole in it", () => {
    const holes: Array<[AnswerRefusal, RenderableField, string]> = [
      [{ code: "NUMBER_BELOW_MINIMUM" }, field({ type: "number" }), "At least"],
      [{ code: "NUMBER_ABOVE_MAXIMUM" }, field({ type: "number" }), "At most"],
      [{ code: "LENGTH_BELOW_MINIMUM" }, field(), "At least"],
      [{ code: "LENGTH_ABOVE_MAXIMUM" }, field(), "At most"],
      [
        { code: "FILE_TYPE_NOT_ACCEPTED" },
        field({ type: "file", accept: [] }),
        "isn't accepted",
      ],
      [
        { code: "FILE_TOO_LARGE", sizeBytes: 999 },
        field({ type: "file" }),
        "the limit is",
      ],
      [
        { code: "ADMISSION_RECORD_DISAGREES" },
        field(),
        "Your admission is for",
      ],
    ]

    for (const [refusal, on, fragment] of holes) {
      const sentence = answerRefusalSaid(refusal, on, CTX)

      expect(sentence).toBe(
        "This answer didn't go through. Check it and try again — your other answers are saved."
      )
      expect(sentence).not.toContain(fragment)
    }
  })

  /** And the same codes DO draw their own sentence once the operand is there. */
  it("draws the real sentence whenever the operand exists", () => {
    expect(
      answerRefusalSaid(
        { code: "LENGTH_ABOVE_MAXIMUM" },
        field({ maxLength: 5 }),
        CTX
      )
    ).toBe("At most 5 characters")

    expect(
      answerRefusalSaid({ code: "MATRIC_NOT_ON_ADMISSION_LIST" }, field(), {
        ...CTX,
        short: null,
      })
    ).toBe(
      "This answer didn't go through. Check it and try again — your other answers are saved."
    )
  })

  /**
   * AND `JAMB_DOES_NOT_MATCH_RECORD` REACHES THE CATCH-ALL ON PURPOSE. The
   * canvas draws it as the empty string, because it reports that mismatch on
   * the MATRIC field instead — so there is no drawn sentence for it on the
   * JAMB field, and B94 §4's catch-all is what a code with no sentence is
   * for. An empty string here would leave a refused field looking accepted.
   */
  it("never leaves a refused answer with nothing said about it", () => {
    const codes: RefusalCode[] = [
      "REQUIRED",
      "MATRIC_FORMAT",
      "MATRIC_NOT_ON_ADMISSION_LIST",
      "JAMB_DOES_NOT_MATCH_RECORD",
      "ADMISSION_RECORD_DISAGREES",
      "JAMB_FORMAT",
      "EMAIL_FORMAT",
      "PHONE_FORMAT",
      "NUMBER_EXPECTED",
      "NUMBER_BELOW_MINIMUM",
      "NUMBER_ABOVE_MAXIMUM",
      "LENGTH_BELOW_MINIMUM",
      "LENGTH_ABOVE_MAXIMUM",
      "FILE_TYPE_NOT_ACCEPTED",
      "FILE_TOO_LARGE",
      "OPTION_NOT_OFFERED",
      "DATE_EXPECTED",
      "ANSWER_SHAPE_UNEXPECTED",
    ]

    for (const code of codes) {
      const refusal: AnswerRefusal = { code }

      expect(answerRefusalSaid(refusal, field(), CTX).length).toBeGreaterThan(
        10
      )
    }
  })
})

/**
 * B209'S TWO NEW FIELD TYPES — THE SENTENCES, AGAINST THE CANVAS.
 *
 * ===================================================================
 * THE SERVER SENDS NINE CODES; THESE ARE THE WORDS
 * ===================================================================
 * `RegistrationFormSubmissionRefusal` carries a code and its operands and
 * never a sentence, so until these cases pass, a submission refused for a
 * results grid shows B94 §4's one generic catch-all. Every string asserted
 * below is `checkResults` or `checkGroup` in `regform.js:231-255`, character
 * for character.
 */
describe("B209 · what a results grid says when it refuses", () => {
  const grid = (over: Partial<RenderableField> = {}): RenderableField =>
    field({
      id: 7,
      type: "results",
      label: "O-level results",
      exams: ["WAEC (WASSCE)", "NECO (SSCE)"],
      sittings: 2,
      credit: "C6",
      ...over,
    })

  const said = (
    refusal: AnswerRefusal,
    over: Partial<RenderableField> = {}
  ): string => answerRefusalSaid(refusal, grid(over), CTX)

  /**
   * ⚠ ONE SITTING DRAWS NO PREFIX, AND THE SENTENCE KEEPS ITS SMALL FIRST
   * LETTER. The canvas builds `n + "choose the exam…"` where `n` is `""`
   * unless there is more than one sitting, and paints the result raw
   * (`Registration Form.dc.html:137`). It reads like an oversight; it is also
   * what is drawn, and this file does not quietly correct drawn copy.
   */
  it("names the sitting only when there is more than one", () => {
    expect(
      said({ code: "RESULTS_SITTING_INCOMPLETE", sitting: 1, sittingCount: 1 })
    ).toBe("choose the exam and year, and enter your exam number.")

    expect(
      said({ code: "RESULTS_SITTING_INCOMPLETE", sitting: 2, sittingCount: 2 })
    ).toBe("Sitting 2: choose the exam and year, and enter your exam number.")
  })

  it("draws each per-sitting refusal as the canvas writes it", () => {
    expect(
      said({ code: "RESULTS_YEAR_IN_FUTURE", sitting: 1, sittingCount: 2 })
    ).toBe("Sitting 1: the exam year can't be in the future.")

    expect(
      said({
        code: "RESULTS_SITTING_HAS_NO_SUBJECTS",
        sitting: 1,
        sittingCount: 2,
      })
    ).toBe("Sitting 1: add at least one subject and grade.")

    expect(
      said({ code: "RESULTS_ROW_INCOMPLETE", sitting: 2, sittingCount: 2 })
    ).toBe("Sitting 2: every subject needs a grade, and every grade a subject.")
  })

  it("names the subject that is listed twice", () => {
    expect(
      said({
        code: "RESULTS_SUBJECT_LISTED_TWICE",
        sitting: 1,
        sittingCount: 1,
        subject: "Mathematics",
      })
    ).toBe("Mathematics is listed twice.")
  })

  /**
   * THE RAW LIMIT IS PRINTED AND THE COERCED ONE PLURALISES. The canvas
   * compares against `(+f.sittings || 1)` but prints `f.sittings`, so a field
   * set to 0 enforces a limit of one and still reads "0 sittings". Both
   * numbers travel for exactly this reason.
   */
  it("prints the raw sittings limit and pluralises on the coerced one", () => {
    expect(
      said({ code: "RESULTS_TOO_MANY_SITTINGS", sittings: 1, allowed: 1 })
    ).toBe("Use at most 1 sitting.")

    expect(
      said({ code: "RESULTS_TOO_MANY_SITTINGS", sittings: 2, allowed: 2 })
    ).toBe("Use at most 2 sittings.")

    expect(
      said({ code: "RESULTS_TOO_MANY_SITTINGS", sittings: 0, allowed: 1 })
    ).toBe("Use at most 0 sitting.")
  })

  /** "X, Y and Z" — no Oxford comma, which is the canvas's `andList`. */
  it("lists the missing credits the way the canvas joins them", () => {
    expect(
      said({
        code: "RESULTS_CREDIT_MISSING",
        credit: "C6",
        subjects: ["Mathematics"],
      })
    ).toBe("You need at least a C6 in Mathematics.")

    expect(
      said({
        code: "RESULTS_CREDIT_MISSING",
        credit: "C6",
        subjects: ["English Language", "Mathematics"],
      })
    ).toBe("You need at least a C6 in English Language and Mathematics.")

    expect(
      said({
        code: "RESULTS_CREDIT_MISSING",
        credit: "C4",
        subjects: ["English Language", "Mathematics", "Biology"],
      })
    ).toBe(
      "You need at least a C4 in English Language, Mathematics and Biology."
    )
  })

  it("prints both numbers when there are too few credits", () => {
    expect(
      said({ code: "RESULTS_TOO_FEW_CREDITS", credit: "C6", need: 5, have: 2 })
    ).toBe(
      "You need credits (C6 or better) in at least 5 subjects — you have 2."
    )
  })

  /** No credit set means C6, as `f.credit || "C6"` does. */
  it("falls back to C6 when the field names no credit", () => {
    expect(
      said(
        { code: "RESULTS_CREDIT_MISSING", subjects: ["Mathematics"] },
        { credit: null }
      )
    ).toBe("You need at least a C6 in Mathematics.")
  })

  /** An operand that never arrived must not compose a sentence with a hole. */
  it("falls back to the catch-all when an operand is missing", () => {
    expect(
      said({
        code: "RESULTS_SUBJECT_LISTED_TWICE",
        sitting: 1,
        sittingCount: 1,
      })
    ).toBe(CATCH_ALL_SAID)

    expect(
      said({ code: "RESULTS_CREDIT_MISSING", credit: "C6", subjects: [] })
    ).toBe(CATCH_ALL_SAID)
  })
})

describe("B209 · what a repeating group says when it refuses", () => {
  const group = (over: Partial<RenderableField> = {}): RenderableField =>
    field({
      id: 9,
      type: "group",
      label: "Next of kin",
      itemLabel: "Next of kin",
      minItems: 1,
      maxItems: 2,
      subFields: [
        field({ id: 101, type: "text", label: "Full name" }),
        field({ id: 102, type: "phone", label: "Phone number" }),
      ],
      ...over,
    })

  const said = (
    refusal: AnswerRefusal,
    over: Partial<RenderableField> = {}
  ): string => answerRefusalSaid(refusal, group(over), CTX)

  /** The noun is lowercased MID-SENTENCE here, and the number appears twice. */
  it("asks for the minimum in the canvas's words", () => {
    expect(
      said({ code: "GROUP_TOO_FEW_ENTRIES", min: 2, item: "Next of kin" })
    ).toBe("Add at least 2 — next of kin details are needed for 2 people.")
  })

  /** `f.item || "entry"` — the default noun when the group names none. */
  it("falls back to 'entry' when the group has no item noun", () => {
    expect(said({ code: "GROUP_TOO_FEW_ENTRIES", min: 3 })).toBe(
      "Add at least 3 — entry details are needed for 3 people."
    )
  })

  /**
   * ===================================================================
   * A SUB-QUESTION'S REFUSAL ARRIVES UNDER ITS OWN CODE
   * ===================================================================
   * The server returns PHONE_FORMAT — the code a top-level phone field would
   * answer with — wrapped in the group's operands. So this file must recurse
   * on the inner code rather than carry nine more sentences, and it must read
   * the inner sentence against the SUB-QUESTION: read against the group,
   * REQUIRED would answer "Add at least one next of kin" inside one entry.
   */
  it("wraps the sub-question's own sentence, lowercasing its first letter", () => {
    expect(
      said({
        code: "PHONE_FORMAT",
        entry: 2,
        entryCount: 2,
        item: "Next of kin",
        subFieldId: 102,
        subFieldLabel: "Phone number",
      })
    ).toBe(
      "Next of kin 2 · Phone number: enter a Nigerian mobile number, e.g. 0803 123 4567"
    )
  })

  /** One entry draws no entry prefix, but still names the question. */
  it("drops the entry prefix when there is only one entry", () => {
    expect(
      said({
        code: "PHONE_FORMAT",
        entry: 1,
        entryCount: 1,
        item: "Next of kin",
        subFieldId: 102,
        subFieldLabel: "Phone number",
      })
    ).toBe("Phone number: enter a Nigerian mobile number, e.g. 0803 123 4567")
  })

  /**
   * REQUIRED INSIDE A GROUP READS AGAINST THE SUB-QUESTION. This is the case
   * that proves the recursion looks the sub-question up rather than reusing
   * the group: "this is required", not "Add at least one next of kin".
   */
  it("reads a blank required sub-question against that question", () => {
    expect(
      said({
        code: "REQUIRED",
        entry: 1,
        entryCount: 1,
        item: "Next of kin",
        subFieldId: 101,
        subFieldLabel: "Full name",
      })
    ).toBe("Full name: this is required")
  })

  /* ───────── B224's three, each ruled verbatim ───────── */

  /**
   * ⚠ ASSERTED AGAINST THE CATCH-ALL, NOT ONLY AGAINST THE STRING. A code with
   * no `case` falls through to "This answer didn't go through", which is a
   * passing-looking sentence for a refusal the applicant can see nothing wrong
   * with — so each of these also asserts it is NOT that.
   */
  it("says B224's three sentences, and none of them falls to the catch-all", () => {
    for (const [code, sentence] of [
      [
        "SECOND_CHOICE_SAME_AS_FIRST",
        "Choose a different programme from your first choice.",
      ],
      [
        "MODE_OF_STUDY_NOT_OFFERED",
        "That mode of study isn't one this school offers.",
      ],
      [
        "START_TERM_NOT_IN_SESSION",
        "That start term isn't one of this session's semesters.",
      ],
    ] as const) {
      expect(said({ code })).toBe(sentence)
      expect(said({ code })).not.toBe(CATCH_ALL_SAID)
    }
  })

  /** An unknown code with no sub-question wrapping still reaches the catch-all. */
  it("falls back to the catch-all for a code it does not know", () => {
    expect(said({ code: "SOMETHING_NEW" })).toBe(CATCH_ALL_SAID)
  })
})
