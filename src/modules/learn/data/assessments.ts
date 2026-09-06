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
 * The Moodle module this screen shows.
 *
 * Exported because the SERVER is asked for it — narrowing the answer instead
 * of the question would narrow a list the database had already truncated to
 * ten across every kind, and ten assignments falling before the first quiz
 * would hide every quiz the student has.
 */
export const QUIZ = "quiz"

/**
 * Does this row belong on this screen?
 *
 * The screen's own empty state says "quizzes and exams appear here", so its
 * scope is Design's, not this mapper's. Assignments do sync — they carry the
 * calendar and the staff-side assessments module — but they have no pill
 * drawn for them, and putting one in a QUIZ pill would be a lie about what
 * the student is opening. Reported to Design rather than guessed at here.
 *
 * The comparison is case-insensitive because `assessmentType` is free text
 * that happens to be lowercase, not an enum with a guarantee. It stays here
 * as well as on the request: the server narrows so the LIMIT is applied to
 * the right rows, and this narrows so an older server that ignores the
 * parameter cannot put an assignment in a QUIZ pill.
 */
export function isShown(row: WireAssessment): boolean {
  return row.assessmentType.toLowerCase() === QUIZ && row.isVisible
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

export function toAssessment(row: WireAssessment): Assessment {
  return {
    kind: "QUIZ",
    title: row.name,
    meta: meta(row),
    // No attempts key at all: the column disappears with it.
    mark: UNMEASURED,
    marked: false,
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
