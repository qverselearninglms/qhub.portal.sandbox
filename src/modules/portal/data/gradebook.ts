import type {
  GradebookRow,
  GradeStatus,
  GradeTone,
} from "@/modules/portal/seed"
import type {
  WireGradebookRow,
  WireGradingScheme,
} from "@/services/gradebookApi"

/**
 * The gradebook, wire shape to the shape bundle 35 draws.
 *
 * Seven columns, not nine. Attendance, discussions and quizzes came out when
 * Design ruled on them: the schema keeps one combined CA figure, so the
 * three-way split was a division nobody recorded.
 *
 * CA and exam carry their denominators because they are marks out of the
 * scheme's caps, not percentages — "the weights BOUND the components, they do
 * not multiply them", so 48 is 48 out of 70 and printing "48%" was wrong. The
 * caps come from the row's own scheme, since the scheme is the programme's and
 * one table can hold several.
 */

/** "22/30", or the canvas's em dash when nothing is recorded. */
export function component(
  score: number | null,
  cap: number | undefined
): string {
  if (score === null) return "—"
  // Without a scheme the denominator is unknown, and inventing one would state
  // a cap the institution never set.
  if (cap === undefined) return String(score)

  return `${score}/${cap}`
}

/**
 * The grade pill's tone, by the band's POSITION in its own scale.
 *
 * Design's rule, and it has to be position rather than the literals "A" and
 * "F": a 9-point scheme's bands are A1…F9 and a pass/fail scheme's are P and
 * F, so matching letters tones every WAEC row neutral — excellent and failing
 * alike.
 */
export function gradeTone(
  grade: string | null,
  total: number | null,
  scheme: WireGradingScheme | undefined
): GradeTone {
  if (grade === null) return "none"
  if (scheme === undefined) return "plain"
  if (scheme.topGrade !== null && grade === scheme.topGrade) return "top"
  if (scheme.passMark !== null && total !== null && total < scheme.passMark) {
    return "fail"
  }

  return "plain"
}

export function toGradebookRow(
  r: WireGradebookRow,
  schemes: Record<string, WireGradingScheme>
): GradebookRow {
  const scheme = r.schemeId === null ? undefined : schemes[String(r.schemeId)]

  return {
    // A row whose student record is missing still has a grade id behind it;
    // an empty name is truthful where "Unknown" would be a label the canvas
    // never uses.
    name: r.studentName ?? "",
    matric: r.matricNumber ?? "",
    course: r.courseCode ?? "",
    ca: component(r.caScore, scheme?.caWeight),
    exam: component(r.examScore, scheme?.examWeight),
    // A bare number: the total is a plain sum of two capped components, so it
    // is out of 100 and carries no denominator and no percent sign.
    total: r.totalScore === null ? "—" : String(r.totalScore),
    // "—" is the canvas's own sentinel: the grade pill styles it explicitly,
    // so an ungraded row takes the muted tone by design.
    grade: r.grade ?? "—",
    tone: gradeTone(r.grade, r.totalScore, scheme),
    status: r.status,
    // Only an approver writes remarks, so on a RETURNED row this is the reason
    // it came back.
    remarks: r.remarks,
  }
}

/**
 * The course chips, from the rows present rather than a fixed pair.
 *
 * The canvas hardcodes "CSC 201" and "CSC 305" because its fixture does; a
 * real gradebook carries whatever this institution teaches, and a chip that
 * matches no row empties the table when you press it.
 */
export function coursesPresent(rows: GradebookRow[]): string[] {
  return [...new Set(rows.map((r) => r.course))].filter((c) => c !== "").sort()
}

/**
 * The header's weights strip, from the schemes actually on the page.
 *
 * Design's ruling is "scheme caps, not multipliers", so these are this
 * institution's own numbers rather than the canvas's 30 and 70. Where the page
 * mixes schemes the caps genuinely differ row to row and one strip cannot
 * describe them — that case is left empty and raised with Design rather than
 * stating one programme's caps over another's rows.
 */
export function schemeCaps(
  schemes: Record<string, WireGradingScheme>
): { k: string; v: string }[] {
  const all = Object.values(schemes)

  if (all.length !== 1) return []

  return [
    { k: "CA", v: `entered out of ${all[0].caWeight}` },
    { k: "Exam", v: `out of ${all[0].examWeight}` },
  ]
}

/**
 * The Overview tile, from the same rows the Grading screen draws.
 *
 * The tile used to be hardcoded and said three where the screen said two —
 * "a badge that disagrees with the page it opens is worse than no badge".
 * Deriving it from the gradebook is what the canvas itself does.
 */
export function marksByStatus(
  rows: GradebookRow[]
): { k: string; v: string; pct: number }[] {
  const count = (of: GradeStatus[]) =>
    rows.filter((r) => of.includes(r.status)).length

  const groups: [string, GradeStatus[]][] = [
    ["Published", ["PUBLISHED"]],
    ["Awaiting approval", ["SUBMITTED", "APPROVED"]],
    ["Draft · returned", ["DRAFT", "RETURNED"]],
  ]

  return groups.map(([k, of]) => {
    const n = count(of)

    return {
      k,
      v: String(n),
      // A share of the term's rows, so the bars read against each other. No
      // rows means no share rather than a full bar.
      pct: rows.length === 0 ? 0 : Math.round((n / rows.length) * 100),
    }
  })
}
