import { errorCode } from "@/lib/api-error"
import { PROGRAMME_CATEGORY_LABELS } from "@/modules/platform-programmes/components/programme-list"

/**
 * THE ADMISSION LIST TAB — S9A.8, canvas `:309-330`, view model `out.ad`.
 *
 * ===================================================================
 * THE API EMITS CODES AND OPERANDS; THE PROSE IS COMPOSED HERE
 * ===================================================================
 * That is the slice's own description, and `AdmissionListParser` is built for
 * it: a row carries two parallel flat lists, `skipped` and `warnings`, each
 * entry an object whose `code` names the reason and whose REMAINING KEYS are
 * its operands. There is no `context` wrapper, unlike the publish checklist —
 * a shape difference worth knowing before reading either.
 *
 * ===================================================================
 * EIGHT OF ELEVEN REASONS CAN BE COMPOSED
 * ===================================================================
 * Three cannot, and RULINGS_S9A_READINESS §9 took the decision to leave them
 * silent rather than improvise:
 *
 *   `LEVEL_UNKNOWN` is drawn as a hardcoded range ("isn't 100 Level–500
 *   Level") where the wire carries the school's own list — a school whose
 *   levels are "Year 1"–"Year 4" would be told otherwise, next to a list
 *   saying so;
 *   `PROGRAMME_TYPE_UNKNOWN` names four display words for the same reason;
 *   `VALUE_TOO_LONG` — S0.12's own skip — is drawn nowhere at all.
 *
 * A ROW SKIPPED ONLY FOR THOSE REASONS STILL COUNTS AS SKIPPED, because the
 * counts come from the API rather than from the sentences drawn here. So the
 * import is still correctly refused for it; the row simply cannot yet say
 * why. That asymmetry is tested, as the publish card's equivalent is.
 */

/** One reason, as the wire carries it: a code plus its own operand keys. */
export type AdmissionReason = {
  code: string
} & Record<string, unknown>

/** One judged row of an uploaded file. */
export type AdmissionCheckRow = {
  row: number
  matric: string
  values: Record<string, string | null>
  action: "ADD" | "UPDATE" | "SKIP"
  skipped: AdmissionReason[]
  warnings: AdmissionReason[]
}

/** What a check answers. */
export type AdmissionCheck = {
  file: {
    name: string
    rowsInSheet: number
    columns: string[]
    columnsUnmatched: string[]
  }
  counts: { newStudents: number; updates: number; skipped: number }
  rows: AdmissionCheckRow[]
}

/** One row of the live list. */
export type AdmissionStudent = {
  matricNumber: string
  jambNumber: string | null
  surname: string | null
  firstName: string | null
  faculty: string | null
  level: string | null
  programmeType: string | null
  department: string | null
  registeredSubmissionRef: string | null
  registered: boolean
}

/** One past upload. */
export type AdmissionUpload = {
  file: { name: string }
  mode: "MERGE" | "REPLACE"
  uploadedBy: string | null
  uploadedAt: string | null
  counts: {
    rowsInSheet: number
    added: number
    updated: number
    removed: number
    skipped: number
  }
}

/**
 * THE MODE VALUES ARE UPPERCASE, which the canvas's are not.
 * `AdmissionListUpload::MODES` is `['MERGE', 'REPLACE']` and the upload rule
 * is `Rule::in(MODES)`; the canvas's state holds `"merge"` / `"replace"`. The
 * lowercase pair would be a 422 on every import.
 */
export const IMPORT_MODES: { value: "MERGE" | "REPLACE"; label: string }[] = [
  { value: "MERGE", label: "Add & update" },
  { value: "REPLACE", label: "Replace the list" },
]

/** What each mode does, in the canvas's own words. */
export function modeNote(mode: "MERGE" | "REPLACE"): string {
  return mode === "MERGE"
    ? "Adds new matric numbers and updates existing ones. Nobody is removed."
    : "Students not in this file are removed — except anyone who has already registered, who is always kept."
}

/**
 * What the picker accepts — the API's four formats, not the canvas's one.
 *
 * RULINGS §12: the server reads csv, txt, xlsx and xls, and a registry's
 * older exports are `.xls`. Gating to CSV, as the canvas does, would hide
 * three working formats.
 */
export const UPLOAD_ACCEPT = ".csv,.txt,.xlsx,.xls"

/** The upload card's heading and its explanation (canvas `:313-314`). */
export const UPLOAD_HEADING = "Upload the registry's admission list"
export const UPLOAD_INTRO =
  "A CSV with one row per admitted student. Only these matric numbers can register; their names and programme are filled in for them and checked on submit."

/**
 * The picker's label, VERBATIM (canvas `:316`).
 *
 * It says CSV while ruling §12 widened the picker to the four formats the
 * server reads, so the label names one of four. THE WORDS ARE NOT MINE TO
 * EDIT: dropping "CSV" was the wrong fix and was reverted. Either the label
 * widens or the picker narrows, and that is Design's call — escalated, not
 * patched.
 */
export const CHOOSE_FILE = "Choose CSV"

export const DOWNLOAD_TEMPLATE = "Download template"
export const HOW_TO_IMPORT = "How to import"
export const CHECK_HEADING = "Check before importing"
export const CANCEL_LABEL = "Cancel"
export const UPLOAD_HISTORY_HEADING = "Upload history"
export const SEARCH_PLACEHOLDER = "Search matric or name"
export const NO_STUDENTS_MATCH = "No students match."

/** The list's column headings (canvas `:345`). */
export const LIST_COLUMNS = ["MATRIC", "NAME", "PROGRAMME", "STATUS"]

/**
 * What the tab says when the admission check is switched off.
 *
 * DRAWN FROM THE DRAFT, and a ruling is owed on that. The first clause — the
 * check is off in Settings — is unambiguously true of the draft the registrar
 * is editing. The second claims what students CAN DO, which is a fact about
 * the LIVE published snapshot, and this controller resolved the same
 * draft-vs-live question live-first for `matricPattern`. Drawn from the draft
 * because a registrar who sees it will go and look, and hiding it would hide
 * a real risk; recorded so the reading is not mistaken for settled.
 */
export const CHECK_OFF_WARNING =
  "The admission check is off in Settings — anyone with a valid-format matric number can register."

/**
 * The columns sentence (canvas `:319`), composed from the served headings.
 *
 * THE CANVAS HARDCODES THE EIGHT NAMES. They are composed here from
 * `meta.fields` so the sentence cannot name a column the importer does not
 * match — the same reason that list is served. The first column is the one a
 * row cannot be judged without, which is why it alone is marked required.
 */
export function columnsNote(headings: string[]): string | null {
  if (headings.length === 0) {
    return null
  }

  const [first, ...rest] = headings

  return (
    `Columns: ${first} (required)` +
    (rest.length > 0 ? `, ${rest.join(", ")}` : "") +
    ". Headings can be in any order."
  )
}

/**
 * THE SENTENCE A WHOLE-FILE REFUSAL EARNS, or null where none is drawn.
 *
 * Both sentences are VERBATIM (`regform.js:149`, `:152`) and both map
 * one-to-one onto a parser refusal. The third refusal does not:
 * `ADMISSION_LIST_UNREADABLE` is bytes the reader cannot open, decode or find
 * a worksheet in, and the canvas's nearest sentence — "Upload a .csv file —
 * in Excel, use Save As → CSV." — belongs to a CLIENT-SIDE CSV GATE that
 * ruling §12 removed. Drawing it would tell a registrar to convert a workbook
 * the server reads perfectly well, so it is left to the module's generic
 * line and escalated to Design as the seventh copy gap.
 *
 * SHOWN ON THE CARD, NOT AS A TOAST, because that is where the canvas draws
 * it (`:320`) — an inline chip under the picker row.
 */
export function fileRefusalSaid(error: unknown): string | null {
  switch (errorCode(error)) {
    case "ADMISSION_LIST_EMPTY":
      return "The file is empty."

    case "ADMISSION_LIST_NO_MATRIC_COLUMN":
      return "No matric number column found. The first row must be headings — download the template to see them."

    default:
      return null
  }
}

/** The filter chips, keyed as the API validates them. */
export const LIST_FILTERS: { value: string; label: string }[] = [
  { value: "all", label: "All" },
  { value: "registered", label: "Registered" },
  { value: "not-registered", label: "Not yet registered" },
]

/** The list's server-chosen page size, which the cap note names. */
export const LIST_LIMIT = 60

/**
 * A programme-type value as a registrar reads it.
 *
 * RULINGS §10: the `allowed` operand carries enum keys, so printing it
 * verbatim shows `DEGREE, SECONDARY_SCHOOL` — database identifiers, in a
 * sentence contradicting the spelling the clerk typed. Translated through the
 * map the repo already has, falling back to the raw value so a newly added
 * category still prints something true.
 *
 * NO LIVE CONSUMER YET, and that is named rather than left to look like dead
 * code: the only place programme-type's `allowed` is printed is
 * `PROGRAMME_TYPE_UNKNOWN`'s sentence, which §9 sent to Design. This is ready
 * for it.
 */
export function programmeTypeLabel(value: string): string {
  return PROGRAMME_CATEGORY_LABELS[value] ?? value
}

/** An operand that should be a string, or "". */
function text(value: unknown): string {
  return typeof value === "string" ? value : ""
}

/** An `allowed` operand, joined as the canvas joins it. */
function allowedList(value: unknown, label: (entry: string) => string): string {
  return Array.isArray(value)
    ? value
        .filter((entry): entry is string => typeof entry === "string")
        .map(label)
        .join(", ")
    : ""
}

/** The quotes the canvas writes around a value. */
function quoted(value: unknown): string {
  return `“${text(value)}”`
}

/**
 * One reason's sentence, or null where none is drawn.
 *
 * `matricPattern` IS PASSED IN rather than read from an operand: the format
 * reason carries its own `pattern`, and this prefers it — but the draft's
 * value is the fallback, because the operand is the pattern as it was at
 * CHECK time and a registrar reading the card now wants the one that will be
 * enforced.
 */
export function reasonSentence(
  reason: AdmissionReason,
  matricPattern: string
): string | null {
  switch (reason.code) {
    case "MATRIC_MISSING":
      return "no matric number"

    case "MATRIC_FORMAT": {
      const pattern = text(reason.pattern) || matricPattern

      return pattern === "" ? null : `matric isn't in the ${pattern} format`
    }

    case "MATRIC_DUPLICATED":
      return typeof reason.row === "number"
        ? `appears twice in the file (row ${reason.row})`
        : null

    case "JAMB_INVALID":
      /* The drawn sentence names no value, though the wire carries one. */
      return "JAMB number isn't valid"

    case "FACULTY_UNKNOWN": {
      const allowed = allowedList(reason.allowed, (entry) => entry)

      return allowed === ""
        ? null
        : `faculty ${quoted(reason.value)} isn't one of ${allowed}`
    }

    case "NAME_MISSING":
      return "no name — the student types it"

    case "PROGRAMME_INCOMPLETE":
      return "programme incomplete — the student picks the missing parts"

    case "ALREADY_REGISTERED":
      return `already registered (${text(reason.reference)}) — record updated, registration kept`

    default:
      /*
       * `LEVEL_UNKNOWN`, `PROGRAMME_TYPE_UNKNOWN` and `VALUE_TOO_LONG` land
       * here by ruling §9, and so would any code added before its sentence is
       * drawn. Null rather than a generic line, for the reason B110 gives:
       * a fallback hides the next missing sentence instead of surfacing it.
       */
      return null
  }
}

/**
 * A row's reasons as one line, the way the canvas joins them.
 *
 * Returns "" when every reason a row carries is one with no drawn sentence —
 * the row is still listed, because its number and matric are facts worth
 * showing even when the reason cannot be worded.
 */
export function reasonLine(
  reasons: AdmissionReason[],
  matricPattern: string
): string {
  return reasons
    .flatMap((reason) => {
      const said = reasonSentence(reason, matricPattern)

      return said === null ? [] : [said]
    })
    .join("; ")
}

export type CheckRowLine = {
  row: number
  matric: string
  message: string
  /** True for a skip, false for a warning that still imports. */
  refusing: boolean
}

/**
 * The check card's row list: every skipped row first, then every importable
 * row that carries a warning.
 *
 * THE CANVAS CAPS THIS AT EIGHT and draws a "+N more" line for the rest —
 * whose copy does not exist and whose own view model hardwires the line off,
 * while the API returns every row. So the cap is applied here and the
 * overflow is reported by `overflowCount()`, which the caller draws only once
 * Design has words for it.
 */
export function checkRowLines(
  check: AdmissionCheck | undefined,
  matricPattern: string
): CheckRowLine[] {
  const rows = check?.rows ?? []

  const skipped = rows
    .filter((row) => row.skipped.length > 0)
    .map((row) => ({
      row: row.row,
      matric: row.matric === "" ? "—" : row.matric,
      message: reasonLine(row.skipped, matricPattern),
      refusing: true,
    }))

  const warned = rows
    .filter((row) => row.skipped.length === 0 && row.warnings.length > 0)
    .map((row) => ({
      row: row.row,
      matric: row.matric === "" ? "—" : row.matric,
      message: reasonLine(row.warnings, matricPattern),
      refusing: false,
    }))

  return [...skipped, ...warned].slice(0, 8)
}

/** How many rows the eight-row cap left out. */
export function overflowCount(check: AdmissionCheck | undefined): number {
  const rows = check?.rows ?? []
  const listed = rows.filter(
    (row) => row.skipped.length > 0 || row.warnings.length > 0
  ).length

  return Math.max(listed - 8, 0)
}

export type CheckCount = {
  value: number
  label: string
  tone: string
}

/**
 * The three numbers above the row list.
 *
 * SERVER-COMPUTED, never recounted here. `newStudents`, `updates` and
 * `skipped` partition the file, and a row skipped only for a reason this
 * surface cannot word is still counted — which is what keeps the import
 * honestly refused while the sentence is missing.
 */
export function checkCounts(check: AdmissionCheck | undefined): CheckCount[] {
  const counts = check?.counts

  return [
    {
      value: counts?.newStudents ?? 0,
      label: "new students",
      tone: "var(--accent)",
    },
    { value: counts?.updates ?? 0, label: "updates", tone: "var(--txt)" },
    {
      value: counts?.skipped ?? 0,
      label: "rows skipped",
      tone: (counts?.skipped ?? 0) > 0 ? "var(--neg)" : "var(--txt3)",
    },
  ]
}

/** The file line above the counts. */
export function checkFileLine(check: AdmissionCheck | undefined): string {
  if (check === undefined) {
    return ""
  }

  const rows = check.file.rowsInSheet

  return `${check.file.name} · ${rows} ${rows === 1 ? "row" : "rows"}`
}

export type ImportButton = {
  label: string
  enabled: boolean
}

/**
 * The import button.
 *
 * COUNTS THE ROWS THAT WOULD LAND, which is `newStudents + updates` — not
 * `rowsInSheet - skipped`, because those agree only while the counters
 * partition the file and the first says what it means.
 */
export function importButton(check: AdmissionCheck | undefined): ImportButton {
  const counts = check?.counts
  const landing = (counts?.newStudents ?? 0) + (counts?.updates ?? 0)

  return landing === 0
    ? { label: "Nothing to import", enabled: false }
    : {
        label: `Import ${landing} student${landing === 1 ? "" : "s"}`,
        enabled: true,
      }
}

/** What the toast says after an import, naming only the non-zero counters. */
export function importedToast(counts: AdmissionUpload["counts"]): string {
  const parts = [`${counts.added} added`, `${counts.updated} updated`]

  if (counts.removed > 0) {
    parts.push(`${counts.removed} removed`)
  }

  if (counts.skipped > 0) {
    parts.push(`${counts.skipped} skipped`)
  }

  return parts.join(" · ")
}

export type UploadLine = {
  line: string
  sub: string
}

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

/** The canvas's stamp — `D Mon YYYY · HH:MM`. */
export function uploadedAtLine(iso: string | null): string {
  if (iso === null || iso === "") {
    return ""
  }

  const at = new Date(iso)

  if (Number.isNaN(at.getTime())) {
    return ""
  }

  const hours = String(at.getHours()).padStart(2, "0")
  const minutes = String(at.getMinutes()).padStart(2, "0")

  return `${at.getDate()} ${MONTHS[at.getMonth()]} ${at.getFullYear()} · ${hours}:${minutes}`
}

/**
 * One history row.
 *
 * `uploadedBy` IS ALREADY A NAME on this endpoint — resolved server-side by
 * `uploaderNames()`, unlike the version list's id-plus-snapshotted-name. The
 * divergence is argued for in the controller and is a recorded parity
 * question, not a defect; this reads what is sent.
 */
export function uploadLine(upload: AdmissionUpload): UploadLine {
  const counts = upload.counts
  const what =
    upload.mode === "REPLACE" ? "replaced the list" : "added & updated"

  const tail = [`${counts.added} added`, `${counts.updated} updated`]

  if (counts.removed > 0) {
    tail.push(`${counts.removed} removed`)
  }

  if (counts.skipped > 0) {
    tail.push(`${counts.skipped} skipped`)
  }

  const who = (upload.uploadedBy ?? "").trim()
  const when = uploadedAtLine(upload.uploadedAt)

  return {
    line: `${upload.file.name} · ${what}`,
    sub: [when, who, tail.join(", ")].filter((part) => part !== "").join(" · "),
  }
}

export type StudentLine = {
  matric: string
  name: string
  programme: string
  status: string
  tone: string
  background: string
}

/** One row of the live list. */
export function studentLine(student: AdmissionStudent): StudentLine {
  const name = [student.firstName, student.surname]
    .filter((part) => (part ?? "").trim() !== "")
    .join(" ")

  const programme = [student.faculty, student.level, student.programmeType]
    .filter((part) => (part ?? "").trim() !== "")
    .join(" · ")

  return {
    matric: student.matricNumber,
    name: name === "" ? "—" : name,
    programme: programme === "" ? "—" : programme,
    status: student.registered ? "REGISTERED" : "NOT YET",
    tone: student.registered ? "var(--accent)" : "var(--txt3)",
    background: student.registered ? "var(--accent-soft)" : "var(--panel)",
  }
}

/**
 * The cap note, or null when every match is on the page.
 *
 * `matching` AND NOT `total`: the note describes the ACTIVE filter and
 * search, and against the unfiltered total it would read "60 of 4,182" while
 * a search narrowed it to seventy. The count is served for this (RULINGS §11).
 */
export function listCapNote(matching: number, shown: number): string | null {
  return matching > shown
    ? `Showing ${shown} of ${matching} — search to find a student.`
    : null
}

/** A filter chip's label, which carries its own count. */
export function filterChipLabel(label: string, count: number): string {
  return `${label} · ${count}`
}

/**
 * The CSV template, composed client-side (RULINGS §12).
 *
 * THE HEADINGS ARE THE SERVER'S, passed in from `meta.fields`, so the header
 * row cannot drift from what the importer matches — which is the ruling's own
 * requirement and the reason that list is served.
 *
 * THE SAMPLE ROW IS THE INSTITUTION'S OWN, not the canvas's. The canvas
 * hardcodes `Science,100 Level,Degree,Microbiology` against a demo
 * catalogue, and a template teaching values a school does not have is a
 * template that teaches a skipped row. The matric comes from the served
 * `matricExample` and the three dimensions from the form's own pinned
 * options; where any of them is unavailable the row is DROPPED and the
 * template is headings alone, which is still a correct template.
 */
export function templateCsv(
  headings: string[],
  sample: {
    matric: string
    faculty: string
    level: string
    programmeType: string
  }
): string {
  const header = headings.join(",")

  const complete =
    sample.matric !== "" &&
    sample.faculty !== "" &&
    sample.level !== "" &&
    sample.programmeType !== ""

  if (!complete) {
    return `${header}\n`
  }

  /* Column order follows the headings, which follow the parser's own. */
  const row = [
    sample.matric,
    "",
    "",
    "",
    sample.faculty,
    sample.level,
    sample.programmeType,
    "",
  ]

  return `${header}\n${row.join(",")}\n`
}

/** The file the template downloads as. */
export function templateFilename(slug: string): string {
  return `${slug}-admission-list-template.csv`
}
