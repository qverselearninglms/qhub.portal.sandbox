import type { GradeRow, GradeTone } from "@/modules/learn/components/Grades"
import type { WireStudentGrade } from "@/services/studentGradesApi"

/**
 * A student's released marks, wire shape to the shape their screen draws.
 *
 * The same rules the lecturer's gradebook follows, because they are facts
 * about the mark rather than about the screen: CA and exam are marks out of
 * their scheme's caps rather than percentages, the total is their plain sum
 * and carries no unit, and a band is toned by its position in its own scale.
 */

/** "22/30", or the em dash when nothing is recorded. */
export function component(
  score: number | null,
  cap: number | null | undefined
): string {
  if (score === null) return "—"
  if (cap === undefined || cap === null) return String(score)

  return `${score}/${cap}`
}

/**
 * Tone by position, never by letter.
 *
 * A 9-point scheme's bands are A1…F9 and a pass/fail scheme's are P and F, so
 * matching "A" and "F" tones every row on those schemes neutral — the top band
 * and a failure alike.
 */
export function gradeTone(g: WireStudentGrade): GradeTone {
  if (g.grade === null) return "none"
  if (g.scheme === null) return "plain"
  if (g.scheme.topGrade !== null && g.grade === g.scheme.topGrade) return "top"
  if (
    g.scheme.passMark !== null &&
    g.totalScore !== null &&
    g.totalScore < g.scheme.passMark
  ) {
    return "fail"
  }

  return "plain"
}

export function toGradeRow(g: WireStudentGrade): GradeRow {
  return {
    // A course whose catalogue entry went missing still has a mark behind it;
    // an empty code is truthful where a placeholder would be a label nobody
    // wrote.
    code: g.courseCode ?? "",
    title: g.courseTitle ?? "",
    ca: component(g.caScore, g.scheme?.caWeight),
    exam: component(g.examScore, g.scheme?.examWeight),
    total: g.totalScore === null ? "—" : String(g.totalScore),
    grade: g.grade ?? "—",
    tone: gradeTone(g),
  }
}
