import type { Assessment } from "@/modules/learn/components/Assessments"
import type { WireAssessment } from "@/services/studentScheduleApi"

/**
 * What is due, as the student's Assessments screen draws it.
 *
 * Three of this row's fields had no source until now, which is why the list
 * was hardcoded empty: a kind, a mark and an attempt count. Q104 settles all
 * three, and each is settled by removal rather than by invention.
 *
 * - **Kind.** Moodle has an assignment module and a quiz module. It has no
 *   exam module, so the EXAM pill described rows that could not arrive. It is
 *   gone until a source exists.
 * - **Mark.** The endpoint carries the assessment, not the student's result:
 *   `maxGrade` is what it is out of, never what they got. An em dash, and
 *   `marked: false` so it renders in the unmeasured tone. Zero would be a
 *   claim about a script nobody has seen.
 * - **Attempts.** Nothing counts them. The line is absent, not zeroed.
 *
 * Assignments sync and are deliberately not rows here — see `isShown`.
 */

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
]

/** Not yet measured. Never a number, and never a zero. */
export const UNMEASURED = "—"

/**
 * Moodle's module names, in the pill each one wears.
 *
 * `assessmentType` is free text rather than an enum, so anything unmapped is
 * not shown at all — a kind nobody has drawn a pill for would otherwise wear
 * somebody else's, and the pill is how a student knows what they are opening.
 */
const KINDS: Record<string, "QUIZ" | "ASSIGNMENT" | undefined> = {
  quiz: "QUIZ",
  assignment: "ASSIGNMENT",
}

/**
 * What the screen asks the server for — the same list, so the two agree.
 *
 * Exported because the SERVER is asked for it: narrowing the answer instead
 * of the question would narrow a list the database had already truncated to
 * ten across every kind, and ten assignments falling before the first quiz
 * would hide every quiz the student has.
 */
export const SHOWN_KINDS = Object.keys(KINDS)

/**
 * Does this row belong on this screen?
 *
 * Q109 put assignments back. They were filtered out while there was no pill
 * drawn for them and putting one in a QUIZ pill would have misnamed what the
 * student was opening — so the screen showed quizzes and said nothing about
 * work that was also due.
 *
 * `isVisible` still applies: an admin who hid a row hid it.
 */
export function isShown(row: WireAssessment): boolean {
  return KINDS[row.assessmentType.toLowerCase()] !== undefined && row.isVisible
}

/**
 * "CSC 201 · due Fri 12 Sep, 23:59 · out of 20"
 *
 * Every part drops with its separator. A null due date means no deadline was
 * recorded, which is not "due now" and is not a blank where a date should be
 * — the clause simply is not there.
 */
export function meta(row: WireAssessment): string {
  return [
    row.course?.code ?? "",
    row.dueDate === null ? "" : `due ${due(row.dueDate)}`,
    row.maxGrade === null ? "" : `out of ${trimZeros(row.maxGrade)}`,
  ]
    .filter((part) => part !== "")
    .join(" · ")
}

/**
 * A row this screen can draw, as it draws it.
 *
 * Only ever called on rows `isShown` kept, which is what makes the kind
 * knowable. There is deliberately no fallback pill: defaulting an unmapped
 * kind to QUIZ is the exact misnaming `isShown` exists to prevent, and it
 * would be silent. `unknown` here would be a bug in the caller, and it should
 * surface as one rather than as a student opening the wrong thing.
 */
export function toAssessment(row: WireAssessment): Assessment {
  const kind = KINDS[row.assessmentType.toLowerCase()]

  if (kind === undefined) {
    throw new Error(`No pill is drawn for "${row.assessmentType}".`)
  }

  return {
    kind,
    title: row.name,
    meta: meta(row),
    // No attempts key at all: the column disappears with it.
    mark: UNMEASURED,
    // Nothing on this side reads a Moodle mark, so the row states none. Q128
    // put an attempt's result on the paper's own row, but only for papers
    // authored HERE — a Moodle quiz is sat in Moodle and marked there.
    markTone: "none",
    // No cta. Nothing on this side can open a Moodle quiz, and a button that
    // does nothing is worse than no button.
  }
}

/** "Fri 12 Sep, 23:59" */
function due(iso: string): string {
  const at = new Date(iso)
  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][at.getDay()]
  const clock = `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`

  return `${day} ${at.getDate()} ${MONTHS[at.getMonth()]}, ${clock}`
}

/** 20 rather than 20.00, but 12.5 rather than 13. */
function trimZeros(n: number): string {
  return String(Number(n.toFixed(2)))
}
