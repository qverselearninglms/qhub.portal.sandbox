import type { WireStudentGrade } from "@/services/studentGradesApi"

/**
 * One course's own grade, as its Grades tab states it (Q126).
 *
 * The tab used to carry a four-component card — Attendance 10% · Discussions
 * 15% · Quizzes 25% · Exam 50% — and none of those components exists. A
 * grading scheme records a CA cap and an exam cap and nothing else, so the
 * card was asserting a breakdown no institution had configured and no table
 * could produce. Bundle 50 deleted it outright rather than leave it unbuilt.
 *
 * What replaces it is the scheme's real shape: what the lecturer entered,
 * what the exam carried, and the total the registry released.
 */

export type CourseGradeCard = {
  label: string
  value: string
  sub: string
  /** Measured, or waiting — the em dash is never toned as a figure. */
  tone: "measured" | "unmeasured"
}

/** Not yet recorded. Never a zero: nought is a mark somebody gave. */
const EMPTY = "—"

/**
 * The three cards, in the canvas's order.
 *
 * Every value degrades to the em dash on its own. A course with CA entered and
 * no exam sat shows the CA and says the exam is not recorded — which is the
 * true state of most courses for most of a semester, and the card set has to
 * read correctly there rather than only when everything is in.
 *
 * `null` for the whole grade means the registry has published nothing for this
 * course yet, which is not the same as a course with no marks: the cards still
 * draw, and all three say so.
 */
export function courseGradeCards(
  grade: WireStudentGrade | null
): CourseGradeCard[] {
  return [
    {
      label: "CA",
      // Out of the scheme's cap, because a bare 20 says nothing. The cap is a
      // bound rather than a multiplier — 20/30 is the mark, not 20% of 30.
      value: outOf(grade?.caScore ?? null, grade?.scheme?.caWeight ?? null),
      sub: "entered by your lecturer",
      tone: grade?.caScore == null ? "unmeasured" : "measured",
    },
    {
      label: "Exam",
      value: outOf(grade?.examScore ?? null, grade?.scheme?.examWeight ?? null),
      // The canvas writes this sub for a card whose value is an em dash, and
      // it is the only one of the three that asserts a STATE rather than a
      // source: "entered by your lecturer" and "released by the registry" are
      // true whatever the figure is, and "not yet recorded" stops being true
      // the moment a mark lands. It drops rather than sitting under a score
      // it contradicts. No replacement sentence, because none is drawn.
      sub: grade?.examScore == null ? "not yet recorded" : "",
      tone: grade?.examScore == null ? "unmeasured" : "measured",
    },
    {
      label: "Total · grade",
      value: total(grade),
      sub: "released by the registry once per semester",
      tone: total(grade) === EMPTY ? "unmeasured" : "measured",
    },
  ]
}

/**
 * "20/30", or "20" where the programme carries no scheme to bound it by.
 *
 * A course whose scheme is missing still has a mark, and stating it without
 * the cap is truer than withholding it — the cap is what is unknown, not the
 * number the lecturer entered.
 */
function outOf(score: number | null, cap: number | null): string {
  if (score === null) return EMPTY

  return cap === null ? trim(score) : `${trim(score)}/${trim(cap)}`
}

/**
 * "72 · A", the total beside the band it earned.
 *
 * Both halves drop on their own. A total with no band is a course whose scheme
 * has no scale attached; a band with no total cannot happen, but reads
 * correctly if it ever does.
 */
function total(grade: WireStudentGrade | null): string {
  const parts = [
    grade?.totalScore == null ? "" : trim(grade.totalScore),
    grade?.grade ?? "",
  ].filter((part) => part !== "")

  return parts.length === 0 ? EMPTY : parts.join(" · ")
}

/** 20 rather than 20.00, but 12.5 rather than 13. */
function trim(n: number): string {
  return String(Number(n.toFixed(2)))
}
