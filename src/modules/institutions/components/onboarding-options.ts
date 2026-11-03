import type {
  AwardType,
  CalendarUnit,
  InstitutionType,
  ProgramCategory,
  Regulator,
} from "@/modules/institutions/types"

/**
 * The choices an institution makes at onboarding, and what each one means.
 *
 * Descriptions are not decoration: an operator onboarding a client needs to
 * know that picking "Secondary School" is what produces three terms and a
 * Junior/Senior structure rather than two semesters and a faculty tree.
 */

export const PROGRAM_CATEGORY_OPTIONS: Array<{
  value: ProgramCategory
  label: string
  description: string
}> = [
  {
    value: "DEGREE",
    label: "Degree (Undergraduate)",
    description:
      "NUC-regulated. Faculty → Department → Programme → Level. Credit-unit-weighted GPA.",
  },
  {
    value: "POSTGRADUATE",
    label: "Postgraduate",
    description:
      "PGD, Masters, PhD under a School of Postgraduate Studies. Seeds that school.",
  },
  {
    value: "CERTIFICATE",
    label: "Certificate / Short courses",
    description:
      "Weeks rather than years, rolling intake, pass/fail. No levels, no GPA.",
  },
  {
    /*
     * THE LABEL IS DESIGN'S; THE DESCRIPTION IS A READING, flagged rather
     * than invented.
     *
     * This list is the CONSOLE provisioning wizard's register, which is NOT
     * `CATEGORY_PROFILES` — that one belongs to the institution's own setup
     * wizard, and the two legitimately word things differently (compare
     * "Certificate / Short courses" here with "Certificate" there). B160 §6
     * asked for this register's own label and description; B161 answered the
     * profile's and did not come back to this one.
     *
     * So the label is B161's stated category label, and the description
     * REUSES §6's `CategoryProfile.description` verbatim — Design's own
     * sentence for this category, in a register whose existing entries are
     * structural in the same way. It is one string to change if Design wants
     * its own wording, and it is filed as a reading to confirm rather than
     * presented as drawn copy.
     */
    value: "DIPLOMA",
    label: "Diploma (ND / HND)",
    description:
      "Years with year-groups, credit units and a classed CGPA. National and Higher National Diplomas.",
  },
  {
    value: "SECONDARY_SCHOOL",
    label: "Secondary School",
    description:
      "JSS/SSS with streams. Terms rather than semesters, WAEC 9-point scale, class positions.",
  },
]

export const AWARD_TYPE_OPTIONS: Array<{
  value: AwardType
  label: string
  description: string
}> = [
  {
    value: "DEGREE_CERTIFICATE",
    label: "Degree certificate",
    description: "Awarded on graduation from an undergraduate programme.",
  },
  {
    value: "POSTGRADUATE_AWARD",
    label: "Postgraduate award",
    description: "PGD, Masters or doctoral award.",
  },
  { value: "DIPLOMA", label: "Diploma", description: "Sub-degree award." },
  {
    value: "CERTIFICATE_OF_COMPLETION",
    label: "Certificate of completion",
    description: "For short courses. Seeds a printable certificate template.",
  },
  {
    value: "TERM_RESULT_SHEET",
    label: "Term result sheet",
    description:
      "WAEC-style report card with subject scores and class position.",
  },
  {
    value: "TRANSCRIPT",
    label: "Academic transcript",
    description: "Per-session record of courses, grades and CGPA.",
  },
]

export const REGULATOR_OPTIONS: Array<{ value: Regulator; label: string }> = [
  { value: "NUC", label: "NUC" },
  { value: "NBTE", label: "NBTE" },
  { value: "WAEC_NECO", label: "WAEC / NECO" },
  { value: "PROFESSIONAL_BODY", label: "Professional body" },
  { value: "NONE", label: "Institutional only" },
]

export const CALENDAR_UNIT_OPTIONS: Array<{
  value: CalendarUnit
  label: string
  hint: string
}> = [
  {
    value: "SEMESTER",
    label: "Semesters",
    hint: "Universities — usually 2 per session",
  },
  {
    value: "TERM",
    label: "Terms",
    hint: "Secondary schools — usually 3 per session",
  },
  { value: "MODULE", label: "Modules", hint: "Cohort-based programmes" },
]

/**
 * Sensible starting points, so an operator who picks "Secondary School" is not
 * then left to work out that it means three terms regulated by WAEC.
 */
export const CATEGORY_DEFAULTS: Record<
  ProgramCategory,
  {
    calendarUnit: CalendarUnit
    periodsPerSession: number
    regulator: Regulator
    awards: AwardType[]
  }
> = {
  DEGREE: {
    calendarUnit: "SEMESTER",
    periodsPerSession: 2,
    regulator: "NUC",
    awards: ["DEGREE_CERTIFICATE", "TRANSCRIPT"],
  },
  POSTGRADUATE: {
    calendarUnit: "SEMESTER",
    periodsPerSession: 2,
    regulator: "NUC",
    awards: ["POSTGRADUATE_AWARD", "TRANSCRIPT"],
  },
  CERTIFICATE: {
    calendarUnit: "MODULE",
    periodsPerSession: 1,
    regulator: "NONE",
    awards: ["CERTIFICATE_OF_COMPLETION"],
  },
  /**
   * B160 §6's four values, with two corrections B161 made to them.
   *
   * `calendarUnit` IS SHOUTED. §6 wrote "semester"; the stored vocabulary is
   * `z.enum(["SEMESTER","TERM","MODULE"])` and every entry above uses the
   * shouted form. B161's reading (i) confirms the casing was prose.
   *
   * `awards` IS `["DIPLOMA"]` AND NOT `["ND","HND"]`. §6 gave the latter and
   * it CANNOT BE STORED: this field is `AwardType[]`, a closed six-member
   * vocabulary mirroring `Tenant::AWARD_TYPES`, and the server validates it
   * with `Rule::in` — so "ND" would have been a type error here and a 422 on
   * every attempt to onboard a school that runs diplomas. B161 §1 settles it
   * as reading (a): "ND" and "HND" belong only to `DIPLOMA_AWARDS`, the
   * programme create form's Award select, which writes
   * `programs.degree_type`. Two fields, conflated by §6.
   */
  DIPLOMA: {
    calendarUnit: "SEMESTER",
    periodsPerSession: 2,
    regulator: "NBTE",
    awards: ["DIPLOMA"],
  },
  SECONDARY_SCHOOL: {
    calendarUnit: "TERM",
    periodsPerSession: 3,
    regulator: "WAEC_NECO",
    awards: ["TERM_RESULT_SHEET"],
  },
}

/**
 * THE FIVE INSTITUTION TYPES — B160 §6 and B161 §3, in the order the canvas
 * draws them (`wizTypes`, Marketing Intelligence).
 *
 * The labels are the canvas's: sentence case after the first word, so
 * "College of Education" and "Secondary school".
 */
export const INSTITUTION_TYPE_OPTIONS: Array<{
  value: InstitutionType
  label: string
}> = [
  { value: "UNIVERSITY", label: "University" },
  { value: "POLYTECHNIC", label: "Polytechnic" },
  { value: "MONOTECHNIC", label: "Monotechnic" },
  { value: "COLLEGE_OF_EDUCATION", label: "College of Education" },
  { value: "SECONDARY_SCHOOL", label: "Secondary school" },
]

/**
 * WHICH PROGRAMME CATEGORIES EACH TYPE OFFERS — B161 §3's final matrix,
 * verbatim and in its order, because the order is what the Review row renders
 * ("Diploma (ND / HND) · Certificate · Degree" for a polytechnic).
 *
 * MIRRORS `Tenant::CATEGORIES_BY_TYPE`, and a test holds the two equal in
 * shape. The server is the one that will refuse; this copy is what lets the
 * wizard stop offering a combination the server would reject, which has to
 * ship FIRST — a client that offers what the wire refuses is the failure this
 * estate has already had once.
 *
 * DEGREE sits under POLYTECHNIC on purpose: Nigerian polytechnics run
 * affiliated degree programmes, which §6 says in as many words.
 */
export const CATEGORIES_BY_TYPE: Record<InstitutionType, ProgramCategory[]> = {
  UNIVERSITY: ["DEGREE", "POSTGRADUATE", "CERTIFICATE"],
  POLYTECHNIC: ["DIPLOMA", "CERTIFICATE", "DEGREE"],
  MONOTECHNIC: ["CERTIFICATE", "DIPLOMA"],
  COLLEGE_OF_EDUCATION: ["DEGREE", "CERTIFICATE"],
  SECONDARY_SCHOOL: ["SECONDARY_SCHOOL"],
}

/**
 * The categories a type offers, or EVERY category when no type is chosen.
 *
 * FAILS OPEN, matching `Tenant::offersCategory()` on the server: a type
 * nobody has answered means the question is open, not that the answer is no.
 * Narrowing to nothing would leave an operator who has not yet picked a type
 * staring at an empty category list and no way to tell why.
 */
export function categoriesForType(
  type: InstitutionType | null | undefined
): ProgramCategory[] {
  if (!type) return PROGRAM_CATEGORY_OPTIONS.map((option) => option.value)

  return (
    CATEGORIES_BY_TYPE[type] ?? PROGRAM_CATEGORY_OPTIONS.map((o) => o.value)
  )
}

/** Starting palette — the portal's own default brand. */
export const DEFAULT_BRAND_COLORS = {
  primary: "#E2571E",
  accent: "#F5F3F0",
  sidebar: "#FAFAF9",
}
