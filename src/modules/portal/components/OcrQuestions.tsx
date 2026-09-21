"use client"

import { useRef, useState } from "react"

import { errorCode, errorMessage } from "@/lib/api-error"
import { Modal } from "@/modules/portal/components/Modal"
import { missingKey, type BuilderQuestion } from "@/modules/portal/seed"
import {
  questionImportApi,
  type WireParsedQuestion,
} from "@/services/assessmentAuthoringApi"

/**
 * Reading a typed question paper into the builder, from the bundle 25 canvas.
 *
 * Every question on this screen now came out of the file a lecturer picked.
 * What stood here before did not: the progress bar was a random timer that
 * always finished, and the four questions it "found" were four seeded ones on
 * one week of one course — the same four whatever was uploaded, ready to be
 * added to a real paper for real students (G28).
 *
 * Two honesties make the real thing usable. Each extraction carries the
 * confidence the parse earned, banded HIGH / MEDIUM / LOW at the lines README
 * Q24 rules (≥0.85, 0.60-0.84, below) so the one worth reading is the one that
 * says so. And the answer key is never guessed: a key arrives only where the
 * document itself marked one, and a choice question with nothing marked
 * arrives with nothing marked, which the builder carries as NO ANSWER KEY.
 */

/** The three bands README Q24 rules for a stored confidence. */
export type ConfidenceBand = "HIGH" | "MEDIUM" | "LOW"

/**
 * Which band a confidence falls in (README 1057-1059, 1083-1085).
 *
 * Read off the stored 0..1 number, which is the scale the parse reports and
 * the ruling states. The screen this replaced compared `conf >= 85` against a
 * seed that counted in percent: the same line on a different scale, under
 * which every real parse would be LOW.
 */
export function confidenceBand(confidence: number): ConfidenceBand {
  if (confidence >= 0.85) return "HIGH"
  if (confidence >= 0.6) return "MEDIUM"

  return "LOW"
}

/** The pill's words (IP:2627). */
export function confidenceLabel(confidence: number): string {
  return `${confidenceBand(confidence)} CONFIDENCE`
}

/** The pill's tones (IP:2627-2628), each on its own background. */
export function confidenceTone(confidence: number): {
  color: string
  background: string
} {
  const band = confidenceBand(confidence)

  if (band === "LOW") {
    return { color: "var(--neg)", background: "var(--neg-bg)" }
  }

  if (band === "MEDIUM") {
    return { color: "var(--warn)", background: "var(--warn-bg)" }
  }

  return { color: "var(--accent)", background: "var(--accent-soft)" }
}

/** The server's four kinds in the builder's words, which are the canvas's. */
const TYPE_LABEL: Record<WireParsedQuestion["kind"], string> = {
  MCQ: "Multiple choice",
  MULTI: "Multi-select",
  SHORT: "Short answer",
  ESSAY: "Essay",
}

export function typeLabel(kind: WireParsedQuestion["kind"]): string {
  return TYPE_LABEL[kind]
}

/**
 * The line under a prompt, in the canvas's parts (IP:2621-2624).
 *
 * "Short answer · 5 pts", "Multiple choice · 4 options read · 2 pts", and —
 * where the document never said what a question was worth — "Short answer ·
 * pts unreadable — defaulted to 5". The default is the server's, not this
 * screen's: saying "defaulted" about a number the parse did not default to
 * would be a second invention on top of the first.
 */
export function metaLine(q: WireParsedQuestion): string {
  const parts = [typeLabel(q.kind)]

  if (q.options.length > 0) {
    parts.push(`${q.options.length} options read`)
  }

  parts.push(
    q.pointsStated
      ? `${q.points} pts`
      : `pts unreadable — defaulted to ${q.points}`
  )

  return parts.join(" · ")
}

/**
 * The heading over the rows: the count of what the parse actually returned.
 *
 * The canvas draws "4 questions found" over its four seeded rows. One question
 * found is one question, and the same canvas pluralises every other count it
 * writes out (the builder's key warning, IP:2593), so this does too.
 */
export function foundHeading(found: number): string {
  return `${found} question${found === 1 ? "" : "s"} found`
}

/**
 * What the import could not do, in the words this screen owns.
 *
 * Mapped by CODE, the way the portal's sign-in card maps its refusals: the
 * endpoint's refusals are typed and carry no sentence at all —
 * `QuestionImportController::refusal()` answers `['error' => ['code' =>
 * $code]]` and nothing else — so the sentence is ours. A code missing from
 * this map is not a smaller refusal, it is the generic fallback.
 *
 * A PDF is the one a lecturer will meet first and the one the parser refuses
 * in the most ways, so each way is named rather than folded together: the fix
 * for each is a different single step. `QuestionDocumentParser` refuses a PDF
 * carrying no text layer as PDF_HAS_NO_TEXT_LAYER — the scan or the photo the
 * pick phase invites — and one whose fonts give their characters back as
 * nothing as PDF_TEXT_NOT_EXTRACTABLE. PDF_PARSER_UNAVAILABLE is the code a
 * build with no PDF reader at all answers with; it is kept so this map is
 * right whether or not that reader is in the API in front of it.
 *
 * Design has no drawing for these yet (README 1235-1238 puts the
 * unreadable-file card in a later bundle). They are refusals, so they cannot
 * be withheld; they follow the pattern the rest of the product uses — the
 * plain reason, then what to do about it.
 */
const REFUSAL: Record<string, string> = {
  PDF_HAS_NO_TEXT_LAYER:
    "There is no typed text in that PDF — it is a picture of a page. Upload the file the paper was typed in (.docx), or a PDF exported from it rather than scanned or photographed.",
  PDF_TEXT_NOT_EXTRACTABLE:
    "That PDF's text could not be recovered from its fonts. Save the paper again as a Word document (.docx) or a plain text file (.txt) and upload that one.",
  PDF_PARSER_UNAVAILABLE:
    "This build cannot read a PDF yet. Save the paper as a Word document (.docx) or a plain text file (.txt) and upload that one.",
  UNSUPPORTED_DOCUMENT_TYPE:
    "That is not a kind of document this reads. It reads a PDF, a Word document (.docx) or a plain text file (.txt).",
  DOCUMENT_UNREADABLE:
    "That file could not be opened — it may be damaged. Save it again and upload the new copy.",
  NO_QUESTIONS_FOUND:
    "Nothing in that file looked like a question. Questions are found by their numbering — 1., 1) or Q1 — so check the paper is numbered, and upload it again.",
}

/** When the failure carried neither a code we know nor words of its own. */
const IMPORT_FAILED = "That file could not be read."

export function ocrRefusal(error: unknown): string {
  const code = errorCode(error)
  const named = code === null ? undefined : REFUSAL[code]

  if (named !== undefined) return named

  // Everything else says it for itself: the permission refusals this endpoint
  // sends ("Only a lecturer can set an assessment."), the validator's line on
  // a paper over the 32 MB ceiling, the network's silence.
  return errorMessage(error, IMPORT_FAILED)
}

/** Which options the DOCUMENT marked, by their position in the list. */
function keyRead(
  options: WireParsedQuestion["options"]
): Record<number, boolean> {
  const correct: Record<number, boolean> = {}

  options.forEach((option, index) => {
    if (option.isCorrect) correct[index] = true
  })

  return correct
}

/**
 * The questions a lecturer kept, in the builder's shape.
 *
 * Options survive the accept (README 1244-1245), and so does a key the
 * document itself stated: the parse reads a marked answer out of the text
 * rather than guessing one, and dropping it would make a lecturer re-tick
 * answers their own paper already carried. A choice question with nothing
 * marked in the file arrives with nothing marked here, which is what the
 * builder's NO ANSWER KEY row says and what the publish gate stops.
 *
 * The confidence travels with each question as the whole percent the server
 * stores it on. Not decoration: `addQuestion` reads its presence as the mark
 * of an import and refuses an unkeyed choice question without it, so a parse
 * that dropped it could not save the very rows this screen exists to bring in.
 */
export function toBuilderQuestions(
  parsed: WireParsedQuestion[]
): BuilderQuestion[] {
  return parsed.map((q) => ({
    type: typeLabel(q.kind),
    prompt: q.prompt,
    pts: q.points,
    opts: q.options.map((option) => option.body),
    correct: keyRead(q.options),
    ocrConfidence: Math.round(q.confidence * 100),
  }))
}

/**
 * The bell line the accept leaves behind.
 *
 * It counts the choice questions still missing a key — not every choice
 * question — because the parse now brings some in already keyed, and telling a
 * lecturer to mark an answer that is already marked would send them looking
 * for work that is not there.
 */
export function acceptNotice(questions: BuilderQuestion[]): string {
  const choices = questions.filter(missingKey).length

  return `${questions.length} OCR questions added${
    choices > 0
      ? ` — ${choices} choice question${choices > 1 ? "s" : ""} need${choices > 1 ? "" : "s"} the correct answer marked; OCR never guesses the key`
      : ""
  }`
}

/** Every row ticked, which is how a fresh parse arrives. */
function allKept(count: number): Record<number, boolean> {
  const keep: Record<number, boolean> = {}

  for (let i = 0; i < count; i += 1) keep[i] = true

  return keep
}

export function OcrQuestions({
  onClose,
  onAccept,
}: {
  onClose: () => void
  onAccept: (questions: BuilderQuestion[], notice: string) => void
}) {
  const [phase, setPhase] = useState<"pick" | "busy" | "done">("pick")
  const [pct, setPct] = useState(0)
  const [filename, setFilename] = useState("")
  const [parsed, setParsed] = useState<WireParsedQuestion[]>([])
  const [keep, setKeep] = useState<Record<number, boolean>>({})
  const [refusal, setRefusal] = useState<string | null>(null)

  // The real picker. The canvas draws the dashed box as the control, so the
  // input itself stays out of sight and the box opens it.
  const picker = useRef<HTMLInputElement | null>(null)

  const read = (file: File) => {
    setFilename(file.name)
    setRefusal(null)
    setPct(0)
    setPhase("busy")

    questionImportApi
      .parse(file, setPct)
      .then((questions) => {
        setParsed(questions)
        setKeep(allKept(questions.length))
        setPhase("done")
      })
      .catch((error: unknown) => {
        // Back to the picker with the reason on it: the next thing to do is
        // choose a different file, and that control is there.
        setRefusal(ocrRefusal(error))
        setPhase("pick")
      })
  }

  const kept = parsed.filter((_, i) => keep[i] === true)

  return (
    <Modal onClose={onClose} width={600} label="Upload typed questions">
      {phase === "pick" && (
        <>
          <div style={{ fontSize: 17, fontWeight: 600 }}>
            Upload typed questions
          </div>
          <div
            style={{
              fontSize: 12.5,
              color: "var(--txt3)",
              margin: "4px 0 18px",
            }}
          >
            A scanned sheet, a photo, or a PDF of typed questions — OCR extracts
            them into the builder where every one stays editable.
          </div>

          {refusal !== null && (
            <div
              role="alert"
              style={{
                marginBottom: 12,
                padding: "12px 16px",
                borderRadius: 11,
                background: "var(--neg-bg)",
                color: "var(--neg)",
                fontSize: 12.5,
                lineHeight: 1.55,
              }}
            >
              {refusal}
            </div>
          )}

          <input
            ref={picker}
            type="file"
            aria-hidden="true"
            tabIndex={-1}
            onChange={(e) => {
              const file = e.target.files?.[0]

              // Cleared so that picking the SAME file again still fires a
              // change — after a refusal, re-uploading the one file that was
              // just fixed is the likeliest next act.
              e.target.value = ""

              if (file !== undefined) read(file)
            }}
            style={{ display: "none" }}
          />
          <button
            type="button"
            onClick={() => picker.current?.click()}
            style={{
              width: "100%",
              border: "1.5px dashed var(--line-strong)",
              borderRadius: 13,
              padding: 26,
              textAlign: "center",
              cursor: "pointer",
              background: "transparent",
              fontFamily: "inherit",
            }}
          >
            <div
              style={{ fontSize: 13, color: "var(--txt2)", fontWeight: 500 }}
            >
              Choose a file to scan
            </div>
            <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 4 }}>
              PDF, JPG or PNG · typed text reads best; handwriting is flagged
              for review
            </div>
          </button>
        </>
      )}

      {phase === "busy" && (
        <>
          <div style={{ fontSize: 17, fontWeight: 600 }}>
            Recognising questions…
          </div>
          <div
            style={{
              fontSize: 12.5,
              color: "var(--txt3)",
              margin: "4px 0 18px",
            }}
          >
            {filename} · finding question boundaries, options and point values
          </div>
          <div
            style={{
              height: 8,
              borderRadius: 999,
              background: "var(--panel)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                height: "100%",
                width: `${pct}%`,
                background:
                  "linear-gradient(90deg, var(--accent), var(--series2))",
                transition: "width .16s linear",
              }}
            />
          </div>
          <div style={{ fontSize: 12, color: "var(--txt4)", marginTop: 10 }}>
            {pct}%
          </div>
        </>
      )}

      {phase === "done" && (
        <>
          <div style={{ fontSize: 17, fontWeight: 600 }}>
            {foundHeading(parsed.length)}
          </div>
          <div
            style={{
              fontSize: 12.5,
              color: "var(--txt3)",
              margin: "4px 0 14px",
            }}
          >
            Untick anything misread · low-confidence extractions are flagged and
            worth a look before publishing.
          </div>

          {parsed.map((q, i) => {
            const on = keep[i] === true
            const tone = confidenceTone(q.confidence)

            return (
              <div
                key={i}
                style={{
                  display: "flex",
                  gap: 11,
                  alignItems: "flex-start",
                  padding: "10px 0",
                  borderBottom: "1px solid var(--line)",
                }}
              >
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  aria-label={`Keep question ${i + 1}`}
                  onClick={() =>
                    setKeep((all) => ({ ...all, [i]: all[i] !== true }))
                  }
                  style={{
                    width: 22,
                    height: 22,
                    flex: "0 0 22px",
                    borderRadius: 7,
                    border: `1.5px solid ${
                      on ? "var(--accent)" : "var(--txt4)"
                    }`,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    marginTop: 1,
                    background: "transparent",
                    padding: 0,
                  }}
                >
                  {on && (
                    <svg
                      width="11"
                      height="11"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="var(--accent)"
                      strokeWidth={2.6}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M4 12.5l5 5L20 7" />
                    </svg>
                  )}
                </button>

                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 12.5, lineHeight: 1.5 }}>
                    {q.prompt}
                  </div>
                  <div
                    style={{
                      fontSize: 11,
                      color: "var(--txt4)",
                      marginTop: 3,
                    }}
                  >
                    {metaLine(q)}
                  </div>
                </div>

                <span
                  className="portal-mono"
                  style={{
                    fontSize: 9.5,
                    letterSpacing: ".06em",
                    padding: "3px 8px",
                    borderRadius: 999,
                    color: tone.color,
                    background: tone.background,
                    whiteSpace: "nowrap",
                  }}
                >
                  {confidenceLabel(q.confidence)}
                </span>
              </div>
            )
          })}

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              marginTop: 16,
            }}
          >
            <button
              type="button"
              onClick={onClose}
              style={{
                fontSize: 13,
                color: "var(--txt2)",
                padding: "10px 6px",
                cursor: "pointer",
                border: "none",
                background: "transparent",
                fontFamily: "inherit",
              }}
            >
              Discard
            </button>
            <button
              type="button"
              onClick={() => {
                const questions = toBuilderQuestions(kept)

                onAccept(questions, acceptNotice(questions))
              }}
              style={{
                marginLeft: "auto",
                background: "var(--accent)",
                color: "#fff",
                fontSize: 13,
                fontWeight: 500,
                padding: "11px 20px",
                borderRadius: 11,
                cursor: "pointer",
                border: "none",
                fontFamily: "inherit",
              }}
            >
              Add {kept.length} questions to the draft
            </button>
          </div>
        </>
      )}
    </Modal>
  )
}
