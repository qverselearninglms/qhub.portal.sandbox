export type CourseImportRow = {
  row: number
  code: string
  title: string
  creditUnits: number
  courseType: string
  level: string | null
  department: string | null
  description: string | null
  valid: boolean
  errors: string[]
  /** create | update before committing; created | updated | failed after. */
  outcome: string
}

export type CourseImportPreview = {
  rows: CourseImportRow[]
  valid: number
  invalid: number
}

export type CourseImportResult = {
  created: number
  updated: number
  skipped: number
  rows: CourseImportRow[]
}

export type DirectoryPerson = {
  id: number
  identifier: string | null
  name: string
  email: string | null
  affiliation: string | null
  status: string | null

  /** Students only. Null on lecturers. */
  level: string | null
  cgpa: number | null

  /**
   * When they last signed in. Deliberately the only staff fact the console
   * shows beyond identity — employment status is the institution's business,
   * not the platform's.
   */
  lastActive: string | null

  /**
   * Lecturers only. Null on students, who have none of these — a student row
   * showing "0 courses" would be a claim about them rather than an absent
   * column.
   */
  faculty: string | null
  teachingCount: number | null
  teachingCodes: string[] | null

  /**
   * The sum of credit units across the DISTINCT courses they teach — S8.12,
   * served since then and typed here at S8.15 when a surface finally read it.
   *
   * Not `teachingCount`, which counts ASSIGNMENTS: a lecturer on two offerings
   * of the same course teaches its units once, not twice. This is the figure
   * the drawn load row turns amber above 18.
   */
  teachingUnits: number | null

  /**
   * The programmes they coordinate, by name — also served since S8.12 and
   * typed here now.
   *
   * SPLIT ON A UNIT SEPARATOR SERVER-SIDE, not on a comma, because a
   * programme name can contain one: "Civil Engineering, Structural" is an
   * ordinary thing for a school to call one, and splitting on commas would
   * name programmes that do not exist.
   */
  coordinating: string[] | null

  /** The lecturer's rank — S8.15. Null on students, who have none. */
  designation: string | null

  studentLoad: number | null
  /** Library items crediting this instructor. */
  mediaCount: number | null
  /**
   * Days with any sign-in this calendar month.
   *
   * A count, never a percentage, and never coloured. "Engagement %" was cut
   * because nothing defines what "active" means — and a tinted percentage
   * against a named member of staff is a judgement rather than a fact.
   */
  daysSeenThisMonth: number | null
}

/**
 * Where a directory page sits in the whole directory.
 *
 * `total` is the institution's real count. `lastPage` is not derived from it
 * alone: it stops at the last page the endpoint can still answer, so a pager
 * that greys Next out at `lastPage` never offers a step that would be
 * refused. The two can therefore disagree, and `windowLimited` says when they
 * do — "Page n of m" is a floor rather than a fact while it is true.
 */
export type DirectoryPage = {
  total: number
  perPage: number
  currentPage: number
  lastPage: number
  windowLimited: boolean
}

export type DirectoryResult = {
  data: DirectoryPerson[]
  total: number
  /** Set when the institution's database could not be read. */
  error?: string
  /**
   * Absent only from an API older than server paging — a caller that reads it
   * has to cope with not being told where it is.
   */
  meta?: DirectoryPage
}
