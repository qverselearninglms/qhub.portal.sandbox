import type {
  EnrollmentStatus,
  GradebookRow,
  GradeStatus,
  GradeTone,
} from "@/modules/portal/seed"
import type {
  WireCourseAggregate,
  WireGradebookRow,
  WireGradingScheme,
} from "@/services/gradebookApi"

/**
 * The roster, wire shape to the shape bundle 37 draws.
 *
 * One row per enrolment, with a grade attached where one exists. CA and exam
 * carry their scheme's denominators because they are marks out of a cap, not
 * percentages — "the weights BOUND the components, they do not multiply them".
 * The caps come from the row's own scheme, since the scheme is the programme's
 * and one table can hold several.
 */

/** "22/30", or the canvas's em dash when nothing is recorded. */
export function component(
  score: number | null,
  cap: number | null | undefined
): string {
  if (score === null) return "—"
  // Without a scheme the denominator is unknown, and inventing one would state
  // a cap the institution never set.
  if (cap === undefined || cap === null) return String(score)

  return `${score}/${cap}`
}

/**
 * The grade pill's tone, by the band's POSITION in its own scale.
 *
 * Design's ratified rule, and it has to be position rather than the literals
 * "A" and "F": a 9-point scheme's bands are A1…F9 and a pass/fail scheme's are
 * P and F, so matching letters tones every WAEC row neutral — excellent and
 * failing alike.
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

/** "NOT ENTERED" on screen, NOT_ENTERED on the wire. */
export function statusLabel(status: GradeStatus): string {
  return status === "NOT_ENTERED" ? "NOT ENTERED" : status
}

export function toGradebookRow(
  r: WireGradebookRow,
  schemes: Record<string, WireGradingScheme>
): GradebookRow {
  const scheme = r.schemeId === null ? undefined : schemes[String(r.schemeId)]

  return {
    enrollmentId: r.enrollmentId,
    gradeId: r.gradeId,
    studentId: r.studentId,
    courseId: r.courseId,
    semesterId: r.semesterId,
    // A row whose student record is missing still has an enrolment behind it;
    // an empty name is truthful where "Unknown" would be a label the canvas
    // never uses.
    name: r.studentName ?? "",
    matric: r.matricNumber ?? "",
    course: r.courseCode ?? "",
    caScore: r.caScore,
    examScore: r.examScore,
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
    remarks: r.remarks,
    enrollmentStatus: r.enrollmentStatus,
    caCap: scheme?.caWeight ?? null,
    examCap: scheme?.examWeight ?? null,
    editable: r.editable,
  }
}

/**
 * The course chips, from the whole readable set rather than the page.
 *
 * Deriving them from the rows would lose a chip the moment paging or a search
 * pushed that course off the page — and pressing a chip would then remove
 * every other chip, since the course filter is one of the query's own.
 */
export function courseChips(courses: WireCourseAggregate[]): string[] {
  return courses.map((c) => c.courseCode ?? "").filter((c) => c !== "")
}

/**
 * The header's caps, from the schemes actually on the page.
 *
 * Design's ruling is "scheme caps, not multipliers", so these are this
 * institution's own numbers rather than the canvas's 30 and 70. Where the page
 * mixes schemes one strip cannot describe them; that case is left to the
 * per-course note rather than stating one programme's caps over another's rows.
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

/** "CA / 30" in the column head, or plain "CA" when the caps differ. */
export function columnHead(label: string, cap: number | undefined): string {
  return cap === undefined ? label : `${label} / ${cap}`
}

export function caps(schemes: Record<string, WireGradingScheme>): {
  ca?: number
  exam?: number
} {
  const all = Object.values(schemes)

  return all.length === 1
    ? { ca: all[0].caWeight, exam: all[0].examWeight }
    : {}
}

/**
 * The Overview tile, from the whole-set tallies rather than the page.
 *
 * The tile used to be hardcoded and said three where the screen said two —
 * "a badge that disagrees with the page it opens is worse than no badge". It
 * cannot be counted from `rows` either, now that rows are one page of a roster.
 */
export function marksByStatus(
  counts: Record<string, number>
): { k: string; v: string; pct: number }[] {
  const of = (...keys: GradeStatus[]) =>
    keys.reduce((n, k) => n + (counts[k] ?? 0), 0)

  const groups: [string, GradeStatus[]][] = [
    ["Published", ["PUBLISHED"]],
    ["Awaiting approval", ["SUBMITTED", "APPROVED"]],
    ["Draft · returned", ["DRAFT", "RETURNED"]],
  ]

  const total = Object.values(counts).reduce((n, v) => n + v, 0)

  return groups.map(([k, keys]) => {
    const n = of(...keys)

    return {
      k,
      v: String(n),
      // A share of the term's rows, so the bars read against each other. No
      // rows means no share rather than a full bar.
      pct: total === 0 ? 0 : Math.round((n / total) * 100),
    }
  })
}

/** A departed student stays on the roster, muted and labelled. */
export function departedLabel(status: EnrollmentStatus): string | null {
  return status === "ENROLLED" ? null : status
}

/**
 * "CSC101, CSC102 and GST101" — the canvas's own two-item form, generalised.
 *
 * The copy was written against a fixture where a lecturer taught exactly two
 * courses, so "X and Y" was the whole shape. A real teaching load of four
 * reads as "A and B and C and D" if that form is simply repeated.
 */
export function courseList(codes: string[]): string {
  if (codes.length === 0) return ""
  if (codes.length === 1) return codes[0]

  return `${codes.slice(0, -1).join(", ")} and ${codes[codes.length - 1]}`
}
