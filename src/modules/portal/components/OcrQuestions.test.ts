import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  acceptNotice,
  confidenceBand,
  confidenceLabel,
  confidenceTone,
  foundHeading,
  metaLine,
  ocrRefusal,
  toBuilderQuestions,
  typeLabel,
} from "@/modules/portal/components/OcrQuestions"
import { toNewQuestion } from "@/modules/portal/data/authoring"
import { missingKey } from "@/modules/portal/seed"
import {
  uploadedPercent,
  type WireParsedQuestion,
} from "@/services/assessmentAuthoringApi"

/**
 * The OCR import screen (README Q24, G28, bundle 60).
 *
 * Two things are being pinned here. The bands — the pill reads the stored
 * 0..1 confidence at the lines the ruling states, not the percentage the old
 * seed counted in — and the absence of that seed: the screen that always
 * "found" four questions about binary search trees whatever was uploaded is
 * the bug G28 names, so the guard is that nothing can read those four again.
 *
 * The suite is node-only by design (vitest.config.ts), so what is tested is
 * the pure part: the bands, the lines, the refusals and the accept. The JSX
 * around them reads its copy from these same functions.
 */

const SRC = path.resolve(process.cwd(), "src")

function source(rel: string): string {
  return readFileSync(path.join(SRC, rel), "utf8")
}

const parsed = (
  over: Partial<WireParsedQuestion> = {}
): WireParsedQuestion => ({
  prompt: "State the AVL balance condition and why it bounds height.",
  kind: "SHORT",
  points: 5,
  pointsStated: true,
  options: [],
  confidence: 0.96,
  ...over,
})

const option = (body: string, isCorrect = false) => ({ body, isCorrect })

describe("the confidence bands (README 1057-1059, 1083-1085)", () => {
  it("bands at the ruling's lines: >=0.85 HIGH, 0.60-0.84 MEDIUM, below LOW", () => {
    expect(confidenceBand(1)).toBe("HIGH")
    expect(confidenceBand(0.85)).toBe("HIGH")
    expect(confidenceBand(0.8499)).toBe("MEDIUM")
    expect(confidenceBand(0.6)).toBe("MEDIUM")
    expect(confidenceBand(0.5999)).toBe("LOW")
    expect(confidenceBand(0)).toBe("LOW")
  })

  it("reads the stored 0..1 number, not a percentage", () => {
    // The screen this replaced compared `conf >= 85`. On the scale the parse
    // actually reports, that line puts a perfect read in the lowest band.
    expect(confidenceBand(1)).not.toBe("LOW")
    expect(confidenceBand(61)).toBe("HIGH")
  })

  it('labels the pill "{BAND} CONFIDENCE" (IP:2627)', () => {
    expect(confidenceLabel(0.96)).toBe("HIGH CONFIDENCE")
    expect(confidenceLabel(0.72)).toBe("MEDIUM CONFIDENCE")
    expect(confidenceLabel(0.41)).toBe("LOW CONFIDENCE")
  })

  it("tones it accent / warn / neg on their own backgrounds (IP:2628)", () => {
    expect(confidenceTone(0.96)).toEqual({
      color: "var(--accent)",
      background: "var(--accent-soft)",
    })
    expect(confidenceTone(0.72)).toEqual({
      color: "var(--warn)",
      background: "var(--warn-bg)",
    })
    expect(confidenceTone(0.41)).toEqual({
      color: "var(--neg)",
      background: "var(--neg-bg)",
    })
  })

  it("never renders the bare percentage the old screen showed", () => {
    expect(confidenceLabel(0.61)).not.toContain("%")
    expect(confidenceLabel(0.61)).not.toContain("REVIEW")
  })
})

describe("the rows the parse fills", () => {
  it("counts what came back, and says it in the singular for one", () => {
    expect(foundHeading(4)).toBe("4 questions found")
    expect(foundHeading(1)).toBe("1 question found")
    expect(foundHeading(0)).toBe("0 questions found")
  })

  it("names the server's kinds in the builder's words", () => {
    expect(typeLabel("MCQ")).toBe("Multiple choice")
    expect(typeLabel("MULTI")).toBe("Multi-select")
    expect(typeLabel("SHORT")).toBe("Short answer")
    expect(typeLabel("ESSAY")).toBe("Essay")
  })

  it("draws the meta line in the canvas's parts (IP:2621-2624)", () => {
    expect(metaLine(parsed())).toBe("Short answer · 5 pts")

    expect(
      metaLine(
        parsed({
          kind: "MCQ",
          points: 2,
          options: [
            option("pre"),
            option("in", true),
            option("post"),
            option("level"),
          ],
        })
      )
    ).toBe("Multiple choice · 4 options read · 2 pts")

    expect(metaLine(parsed({ kind: "ESSAY", points: 10 }))).toBe(
      "Essay · 10 pts"
    )
  })

  it("says the points were defaulted when the document never stated them", () => {
    expect(metaLine(parsed({ pointsStated: false }))).toBe(
      "Short answer · pts unreadable — defaulted to 5"
    )
  })
})

describe("accepting what was kept", () => {
  const mcq = parsed({
    kind: "MCQ",
    points: 2,
    confidence: 0.94,
    options: [
      option("Pre-order"),
      option("In-order", true),
      option("Post-order"),
      option("Level-order"),
    ],
  })

  it("keeps the options (README 1244-1245)", () => {
    expect(toBuilderQuestions([mcq])[0]?.opts).toEqual([
      "Pre-order",
      "In-order",
      "Post-order",
      "Level-order",
    ])
  })

  it("keeps a key the DOCUMENT marked, against the option's own position", () => {
    const q = toBuilderQuestions([mcq])[0]

    expect(q?.correct).toEqual({ 1: true })
    expect(q === undefined ? true : missingKey(q)).toBe(false)
  })

  it("marks nothing where the document marked nothing", () => {
    const unkeyed = toBuilderQuestions([
      parsed({ kind: "MCQ", options: [option("a"), option("b")] }),
    ])[0]

    expect(unkeyed?.correct).toEqual({})
    expect(unkeyed === undefined ? false : missingKey(unkeyed)).toBe(true)
  })

  it("carries the confidence as the whole percent the server stores", () => {
    expect(toBuilderQuestions([mcq])[0]?.ocrConfidence).toBe(94)
    expect(
      toBuilderQuestions([parsed({ confidence: 0.615 })])[0]?.ocrConfidence
    ).toBe(62)
    expect(
      toBuilderQuestions([parsed({ confidence: 0 })])[0]?.ocrConfidence
    ).toBe(0)
  })

  it("sends that confidence on to the server, which refuses the row without it", () => {
    // addQuestion's OCR exception is keyed off `ocrConfidence` being present:
    // an unkeyed choice question is a 422 without one, so dropping it here
    // would make the import's own rows unsavable.
    const unkeyed = toBuilderQuestions([
      parsed({ kind: "MCQ", confidence: 0.41, options: [option("a")] }),
    ])[0]

    expect(unkeyed).toBeDefined()
    expect(unkeyed && toNewQuestion(unkeyed).ocrConfidence).toBe(41)
  })

  it("leaves a typed question's payload alone", () => {
    expect(
      toNewQuestion({
        type: "Short answer",
        prompt: "Define a binary search tree.",
        pts: 5,
        opts: [],
        correct: {},
      })
    ).toEqual({
      kind: "SHORT",
      prompt: "Define a binary search tree.",
      points: 5,
    })
  })

  it("counts only the choice questions still missing a key in the notice", () => {
    const questions = toBuilderQuestions([
      mcq,
      parsed({ kind: "MCQ", options: [option("a"), option("b")] }),
      parsed(),
    ])

    expect(acceptNotice(questions)).toBe(
      "3 OCR questions added — 1 choice question needs the correct answer marked; OCR never guesses the key"
    )
  })

  it("says nothing about keys when every choice question carries one", () => {
    expect(acceptNotice(toBuilderQuestions([mcq, parsed()]))).toBe(
      "2 OCR questions added"
    )
  })
})

describe("the refusals", () => {
  const refused = (code: string) => ({
    status: 422,
    message: "Unprocessable Content",
    data: { error: { code } },
  })

  // The two the shipped parser actually dispatches (QuestionDocumentParser
  // REFUSAL_PDF_NO_TEXT / REFUSAL_PDF_UNMAPPABLE), plus the one a build with
  // no PDF reader answers with. Each is asserted to be a sentence of its own
  // and NOT the generic fallback, which is what a missing key would produce.
  it.each([
    ["PDF_HAS_NO_TEXT_LAYER", "picture of a page"],
    ["PDF_TEXT_NOT_EXTRACTABLE", "fonts"],
    ["PDF_PARSER_UNAVAILABLE", "cannot read a PDF yet"],
  ])(
    "names the PDF failure %s rather than failing generically",
    (code, said) => {
      const refusal = ocrRefusal(refused(code))

      expect(refusal).toContain(said)
      expect(refusal).not.toBe("That file could not be read.")
    }
  )

  it("tells the three PDF refusals apart from each other", () => {
    const said = [
      "PDF_HAS_NO_TEXT_LAYER",
      "PDF_TEXT_NOT_EXTRACTABLE",
      "PDF_PARSER_UNAVAILABLE",
    ].map((code) => ocrRefusal(refused(code)))

    expect(new Set(said).size).toBe(3)
  })

  it("says what it does read when the file is not a document it reads", () => {
    const refusal = ocrRefusal(refused("UNSUPPORTED_DOCUMENT_TYPE"))

    // The parser branches on pdf / docx / txt before it refuses, and the pick
    // phase invites a PDF by name, so the sentence that explains the modal's
    // own formats has to list the same three.
    expect(refusal).toContain("PDF")
    expect(refusal).toContain(".docx")
    expect(refusal).toContain(".txt")
  })

  it("separates a damaged file from one that simply held no questions", () => {
    expect(ocrRefusal(refused("DOCUMENT_UNREADABLE"))).not.toBe(
      ocrRefusal(refused("NO_QUESTIONS_FOUND"))
    )
    expect(ocrRefusal(refused("NO_QUESTIONS_FOUND"))).toContain("numbering")
  })

  it("lets a refusal that carried its own words speak", () => {
    expect(
      ocrRefusal({
        status: 403,
        message: "Only a lecturer can set an assessment.",
        data: { message: "Only a lecturer can set an assessment." },
      })
    ).toBe("Only a lecturer can set an assessment.")
  })

  it("falls back for a code it does not know and a failure with no words", () => {
    expect(ocrRefusal(refused("SOMETHING_NEW"))).toBe(
      "That file could not be read."
    )
    expect(ocrRefusal({ status: 500, message: "Server error (500)" })).toBe(
      "That file could not be read."
    )
  })
})

describe("the progress bar reports the request, not a timer", () => {
  it("is the fraction of the file that has actually been sent", () => {
    expect(uploadedPercent(0, 400)).toBe(0)
    expect(uploadedPercent(100, 400)).toBe(25)
    expect(uploadedPercent(399, 400)).toBe(99)
  })

  it("cannot reach 100 — the questions arriving is what ends it", () => {
    expect(uploadedPercent(400, 400)).toBe(99)
    expect(uploadedPercent(4000, 400)).toBe(99)
  })

  it("reads 0 when the browser cannot measure the body", () => {
    expect(uploadedPercent(1024)).toBe(0)
    expect(uploadedPercent(1024, 0)).toBe(0)
  })
})

describe("nothing can read the seeded questions again (G28)", () => {
  it("has deleted OCR_FOUND from the seed", () => {
    expect(source("modules/portal/seed.ts")).not.toContain("OCR_FOUND")
  })

  it("imports no seeded questions into the screen", () => {
    const screen = source("modules/portal/components/OcrQuestions.tsx")

    expect(screen).not.toContain("OCR_FOUND")
    // The four canned prompts, by the one word they all turned on.
    expect(screen).not.toContain("AVL")
    expect(screen).not.toContain("binary search tree")
  })

  it("draws its rows from the parse endpoint's answer", () => {
    const screen = source("modules/portal/components/OcrQuestions.tsx")

    expect(screen).toContain("questionImportApi")
    expect(screen).toMatch(/\bparsed\.map\(/)
    expect(screen).toMatch(/\bfoundHeading\(parsed\.length\)/)
  })

  it("runs no timer to fake the progress", () => {
    const screen = source("modules/portal/components/OcrQuestions.tsx")

    expect(screen).not.toContain("setInterval")
    expect(screen).not.toContain("Math.random")
  })
})
