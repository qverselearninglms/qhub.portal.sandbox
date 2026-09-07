import type { WireMarkingRow } from "@/services/markingApi"

/**
 * The marking queue's derivations, lifted from the bundle 28 canvas (Q125).
 *
 * The queue was withdrawn in bundle 34 "until a submission exists". Submissions
 * exist now, so it is back — and its whole job is to make one question
 * answerable at a glance: what is still waiting on me?
 */

/**
 * The card's own heading, which counts rather than labels.
 *
 * "Marking queue" is what it says when there is nothing to do. The moment
 * there is, the heading becomes the count — the number is the thing a lecturer
 * opened this to find, and burying it in a sub-line makes them read to get it.
 *
 * Both the noun and the verb agree with the count: one answer AWAITS, two
 * answers AWAIT. Getting that wrong reads as a machine wrote it.
 */
export function title(unmarked: number): string {
  if (unmarked === 0) return "Marking queue"

  return unmarked === 1
    ? "1 written answer awaits marking"
    : `${unmarked} written answers await marking`
}

/** How many rows still have no mark. */
export function unmarkedCount(rows: WireMarkingRow[]): number {
  return rows.filter((r) => r.score === null).length
}

/**
 * "UNILAG/2023/41207 · CSC 201 · Week 6 exam" — parts drop with their separator.
 *
 * A paper's offering may carry no course, and an empty separator between two
 * things is worse than the missing one.
 */
export function rowMeta(row: WireMarkingRow): string {
  return [row.courseCode ?? "", row.assessmentTitle]
    .filter((part) => part !== "")
    .join(" · ")
}

/**
 * What the student wrote, as the panel shows it.
 *
 * An unanswered question is not an empty one. It still appears in the queue —
 * somebody has to give it a zero — and saying so is what stops a marker
 * staring at a blank box wondering whether it failed to load.
 */
export const UNANSWERED = "No answer was given."

export function answerText(row: WireMarkingRow): string {
  const written = (row.answer ?? "").trim()

  return written === "" ? UNANSWERED : written
}

/**
 * The score field's value, bounded by the question's own points.
 *
 * Design's "bounded score field", and the only bound that means anything: a
 * five-point question cannot be worth seven however hard somebody types.
 *
 * The canvas also caps the raw input at two characters, which silently makes a
 * 100-point question unenterable — 100 becomes 10. The points cap is the ruled
 * one and is the only one applied here; the character cap is reported to Design
 * as a defect in the mock rather than reproduced.
 *
 * Non-digits are dropped rather than rejected, so a stray keystroke does not
 * wipe what was typed. An empty string stays empty: that is "nothing entered",
 * which is not a zero, and clamping it to one would enter a mark nobody gave.
 */
export function clampScore(raw: string, points: number): string {
  const digits = raw.replace(/[^0-9]/g, "")

  if (digits === "") return ""

  return String(Math.min(points, Number(digits)))
}

/**
 * Can this mark be saved?
 *
 * A mark has to have been entered, and it has to be within the question. The
 * button is toned off rather than hidden until both hold — the control's
 * presence is what says a mark is what this row wants.
 */
export function canSave(value: string, points: number): boolean {
  if (value === "") return false

  const score = Number(value)

  return Number.isFinite(score) && score >= 0 && score <= points
}

/** "MARKED · 4/6". Only ever shown where a mark exists. */
export function markedLabel(score: number, points: number): string {
  return `MARKED · ${trim(score)}/${trim(points)}`
}

/**
 * The rows of one attempt, which is the unit that gets returned to a student.
 *
 * A paper with three essays is three rows, and returning it is one act that
 * covers all three — so the control belongs to the attempt, not to a row.
 */
export function attemptIds(rows: WireMarkingRow[]): number[] {
  return [...new Set(rows.map((r) => r.attemptId))]
}

/**
 * Is every written answer on this attempt marked?
 *
 * What gates returning it. The server refuses a premature release anyway —
 * this is so the refusal is not the first the lecturer hears of it.
 */
export function attemptFullyMarked(
  rows: WireMarkingRow[],
  attemptId: number
): boolean {
  const own = rows.filter((r) => r.attemptId === attemptId)

  return own.length > 0 && own.every((r) => r.score !== null)
}

function trim(n: number): string {
  return String(Number(n.toFixed(2)))
}
