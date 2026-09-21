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

  // The strip bolds `v`, and the cap is the figure worth the emphasis: with
  // the split at "CA" / "entered out of 30" the bold ran across the phrase
  // and the number it was drawn to carry read no louder than the words.
  return [
    { k: "CA entered out of", v: String(all[0].caWeight) },
    { k: "Exam out of", v: String(all[0].examWeight) },
  ]
}

/** "CA / 30" in the column head, or plain "CA" when the caps differ. */
export function columnHead(label: string, cap: number | undefined): string {
  return cap === undefined ? label : `${label} / ${cap}`
}

/**
 * The cap a single column head may state: the one every row on the page shares.
 *
 * The head used to take row 0's cap, which printed one programme's bound over
 * another programme's rows the moment the table mixed schemes — a head that
 * disagrees with the cells under it. A cap the whole page agrees on is the
 * only one a single head can state; otherwise the head stays bare (D19) and
 * the caps are stated per course group instead.
 */
export function headCap(
  rows: GradebookRow[],
  field: "ca" | "exam"
): number | undefined {
  const caps = rows.map((r) => (field === "ca" ? r.caCap : r.examCap))
  const [first] = caps

  if (first === undefined || first === null) return undefined

  return caps.every((c) => c === first) ? first : undefined
}

/**
 * The absence, stated in words (Q48).
 *
 * A programme with no grading scheme has no cap to bound a mark by, so its
 * rows take none. Above the table while it applies to every row shown, and on
 * the course's own separator once the table is grouped (Q53) — never per row.
 */
export const NO_SCHEME_SENTENCE =
  "No grading scheme is attached to these students' programmes · marks cannot be entered until the registry sets one"

/**
 * What a mixed course's separator says instead of caps (D19).
 *
 * It follows the course code, so the line reads "{CODE} — mixed grading
 * schemes · caps shown per row": the caps belong to the programmes rather
 * than to the course, and the course cannot state one pair for all of them.
 */
export const MIXED_SCHEMES_LINE = "— mixed grading schemes · caps shown per row"

/** A separator opening a course group, and the rows under it. */
export type RosterItem =
  | { kind: "separator"; key: string; course: string; line: string }
  | { kind: "row"; key: string; row: GradebookRow }

/**
 * The line a course group's separator carries after its code.
 *
 * Caps are named only where the course resolves to ONE scheme: naming them on
 * a mixed course would state one programme's bounds over another's rows, which
 * is the fault the column head had.
 */
export function separatorLine(
  rows: GradebookRow[],
  aggregate: WireCourseAggregate | undefined
): string {
  const ca = headCap(rows, "ca")
  const exam = headCap(rows, "exam")

  // `mixedSchemes` is the server's reading of the WHOLE course, so it answers
  // for the rows on the other pages too: a page that happens to hold one
  // programme's students is still a page of a mixed course. Without an
  // aggregate the page's own caps are all there is to read.
  const mixed =
    aggregate === undefined
      ? ca === undefined && rows.some((r) => r.caCap !== null)
      : aggregate.mixedSchemes

  if (mixed) return MIXED_SCHEMES_LINE

  // A course with no scheme has no cap to name, and says so in words rather
  // than leaving the separator blank.
  if (ca === undefined || exam === undefined || aggregate?.schemeId === null) {
    return NO_SCHEME_SENTENCE
  }

  return `CA entered out of ${ca} · exam out of ${exam} — this course resolves to one scheme`
}

/**
 * The flat roster, with a separator opening every course group (D19/Q52).
 *
 * Paging, search and the row count treat the table as one flat list, so a
 * group MAY straddle a page boundary — which is why a separator is emitted
 * whenever the course changes and at the top of every page: the first row of a
 * page either opens a group or continues one, and a continued group with no
 * separator above it would sit under the previous page's caps.
 *
 * The rows arrive ordered by course then surname — the server's own
 * `orderBy('c.code')->orderBy('u.last_name')` — so a group is contiguous and
 * this is a walk rather than a sort. Sorting here could only order the page in
 * hand, which is not the same list the paging cuts.
 */
export function roster(
  rows: GradebookRow[],
  courses: WireCourseAggregate[]
): RosterItem[] {
  const out: RosterItem[] = []
  let open: string | null = null

  for (const row of rows) {
    if (row.course !== open) {
      open = row.course

      out.push({
        kind: "separator",
        key: `separator:${row.course}`,
        course: row.course,
        line: separatorLine(
          rows.filter((r) => r.course === row.course),
          courses.find((c) => c.courseCode === row.course)
        ),
      })
    }

    // Keyed on the enrolment, as the ungrouped table is: a key that changed
    // under the grouping would lose an edit in flight.
    out.push({ kind: "row", key: String(row.enrollmentId), row })
  }

  return out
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
