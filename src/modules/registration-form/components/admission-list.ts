import { dayYearTimeWat } from "@/lib/datetime"
import { errorCode, errorEnvelope } from "@/lib/api-error"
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

/** The four the picker offers, for the gate that `accept` cannot enforce. */
export const UPLOAD_EXTENSIONS = ["csv", "txt", "xlsx", "xls"]

/**
 * The server's own cap, in whole megabytes (`MAX_KILOBYTES = 10240`).
 *
 * THIS CONSTANT WAS DELETED ONCE, correctly, when nothing read it — the only
 * test it had restated its own literal. B113 §9 gives it a reader: the
 * oversize refusal is gated client-side as well as server-side, so a
 * registrar is told before a ten-megabyte upload rather than after.
 */
export const MAX_UPLOAD_MB = 10

/**
 * What a file over the cap is reported as (B113 §9).
 *
 * COMPOSED, BECAUSE THE SERVER SENDS THE NUMBER. The typed refusal carries
 * `maxMb`, so the sentence the server's answer draws is built from the
 * server's own cap; the client gate passes its own constant. They agree
 * today, and if they ever diverge the server's answer is the one that wins
 * on the path that matters.
 */
export function oversizeUpload(maxMb: number): string {
  return `That file is over ${maxMb} MB. Split the list or remove empty columns, then upload it again.`
}

/**
 * What an unreadable file is reported as (B112 §7).
 *
 * TWO CALLERS, BECAUSE §7 RULES TWO CASES for one sentence: "for a file the
 * server can't parse, or one with an unaccepted extension". The first arrives
 * as a typed refusal (`fileRefusalSaid`); the second never reaches the parser
 * at all — Laravel's `mimes:` rule refuses it first, in an untyped 422 that
 * carries no code — so the extension is checked here before the upload, as
 * the canvas does (`:564`).
 */
export const UNREADABLE_FILE =
  "That file couldn't be read. Upload a CSV or an Excel workbook (.csv, .txt, .xlsx or .xls)."

/**
 * Whether a chosen file's name ends in one of the four the server reads.
 *
 * THE `accept` ATTRIBUTE IS A FILTER, NOT A GUARANTEE: a registrar who
 * switches the dialog to "All files" walks past it, and the server's refusal
 * for that case is the one untyped 422 on this surface.
 */
export function readableUpload(name: string): boolean {
  const dot = name.lastIndexOf(".")

  return (
    dot > 0 && UPLOAD_EXTENSIONS.includes(name.slice(dot + 1).toLowerCase())
  )
}

/** The upload card's heading and its explanation (canvas `:313-314`). */
export const UPLOAD_HEADING = "Upload the registry's admission list"
export const UPLOAD_INTRO =
  "A CSV with one row per admitted student. Only these matric numbers can register; their names and programme are filled in for them and checked on submit."

/**
 * The picker's label, VERBATIM (canvas `:316`).
 *
 * B112 §5 TOOK THE CALL: the label widens rather than the picker narrowing.
 * It read "Choose CSV" while the picker offered four formats, and the gap was
 * escalated rather than patched — editing drawn copy to match behaviour was
 * the wrong fix, twice. Design re-cut the canvas instead, and this is the
 * re-cut word.
 *
 * THE CARD'S HELPER STILL SAYS CSV, and that is also §5: "A CSV remains the
 * template you download." See UPLOAD_INTRO.
 */
export const CHOOSE_FILE = "Choose file"

export const DOWNLOAD_TEMPLATE = "Download template"
export const HOW_TO_IMPORT = "How to import"
export const CHECK_HEADING = "Check before importing"
export const CANCEL_LABEL = "Cancel"
export const UPLOAD_HISTORY_HEADING = "Upload history"

/**
 * What the history card says before anything has been imported (B112 §6,
 * canvas `:336`).
 *
 * The card used to draw a heading over nothing, because the canvas had a bare
 * `sc-for` and no empty state — an absence that read as an oversight and was
 * escalated rather than filled in. §6 answers it.
 */
export const NO_UPLOADS_YET =
  "No lists uploaded yet. Each import is listed here with who uploaded it and what changed."

/**
 * WHY THE CONSOLE CANNOT UPLOAD THE LIST — B144 §E6.
 *
 * §E6: "the tab shows the list read-only. Note: 'Uploading from the console
 * comes in a later update. {short}'s registry can upload the list in its own
 * portal now.'"
 *
 * THE NOTE IS THE WITHHELD AFFORDANCE'S REPLACEMENT, which is why it exists
 * at all. §7 withholds the console's three write cards rather than disabling
 * them — it has no `check`, `import` or `uploads` route to satisfy them — and
 * a column that is simply absent reads as a screen that forgot something. The
 * note says which of the two hosts does this today, so an operator stops
 * looking.
 *
 * NULL WITHOUT A SHORT NAME, because the second sentence names the school and
 * "'s registry can upload the list in its own portal now" is not a sentence.
 * The first half would still be true on its own, and it is still not shipped
 * alone: half of a drawn sentence is a wording nobody drew.
 */
export function consoleUploadNote(shortName: string): string | null {
  const short = shortName.trim()

  return short === ""
    ? null
    : `Uploading from the console comes in a later update. ${short}'s registry can upload the list in its own portal now.`
}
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
 * ALL THREE ARE NOW WORDED. Two were verbatim from the start
 * (`regform.js:149`, `:152`); the third was the seventh copy gap. The canvas's
 * nearest sentence for an unreadable file — "Upload a .csv file — in Excel,
 * use Save As → CSV." — belonged to a client-side CSV gate that ruling §12
 * removed, so drawing it would have told a registrar to convert a workbook the
 * server reads perfectly well. B112 §7 re-cut it, and the withdrawn sentence
 * survives in the canvas only behind a dead `if (false)` (`:564`).
 *
 * ===================================================================
 * TWO OF THE THREE CODES ARE NOT PREFIXED `ADMISSION_LIST_`
 * ===================================================================
 * AND GUESSING THAT THEY WERE SHIPPED A DEAD BRANCH. `AdmissionListParser`
 * declares only `ADMISSION_LIST_NO_MATRIC_COLUMN`; it inherits the other two
 * from `AliasMappedSheetParser`, which it shares with the roll importer, and
 * those are spelled `ROLL_FILE_UNREADABLE` and `ROLL_SHEET_EMPTY`. The API
 * pins the first of those by name in a test of its own, for exactly this
 * reason: "If this constant is renamed, the assertion below stops meaning
 * what it says."
 *
 * So "The file is empty." was unreachable from the day it was written — the
 * fixture that tested it carried an invented code, which is why the test
 * passed. The assertions below now pin the wire strings AND refuse the
 * plausible-looking names, because the plausible name is what a reader
 * reaches for.
 *
 * `ROLL_FILE_UNREADABLE` IS ALSO THE CONTROLLER'S CATCH-ALL for any
 * unrecognised `RuntimeException`, so this sentence can be shown for a fault
 * that has nothing to do with the file's format — it would tell a registrar
 * to re-save a workbook after, say, a storage error. The alternative is the
 * generic line for genuinely unreadable files, which is worse for the common
 * case; narrowing the server's mapping is the real fix and is raised with
 * Design.
 *
 * SHOWN ON THE CARD, NOT AS A TOAST, because that is where the canvas draws
 * it (`:320`) — an inline chip under the picker row.
 */
export function fileRefusalSaid(error: unknown): string | null {
  switch (errorCode(error)) {
    /* Inherited from AliasMappedSheetParser, not the admission list's own. */
    case "ROLL_SHEET_EMPTY":
      return "The file is empty."

    case "ADMISSION_LIST_NO_MATRIC_COLUMN":
      return "No matric number column found. The first row must be headings — download the template to see them."

    /* Likewise inherited, and also the controller's catch-all. */
    case "ROLL_FILE_UNREADABLE":
      return UNREADABLE_FILE

    case "ROLL_FILE_TOO_LARGE": {
      /* The server's own cap, not this client's — see `oversizeUpload`. */
      const sent = errorEnvelope<{ maxMb?: unknown }>(error)?.maxMb

      return oversizeUpload(typeof sent === "number" ? sent : MAX_UPLOAD_MB)
    }

    case "ADMISSION_LIST_IMPORT_FAILED":
      /*
       * THE ONE SENTENCE ON THIS CARD THAT IS NOT ABOUT THE FILE. B113 §9
       * narrowed the server's catch-all so this case stopped arriving as
       * "that file couldn't be read" — advice that sent a registrar to
       * re-save a file that was never the problem.
       */
      return "The list couldn't be imported because of a problem on our side. Nothing was changed — try again in a few minutes."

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

/**
 * An `allowed` operand as B112 §2-4 lists it: catalogue order, ", " between,
 * " or " before the last, and a fold past six.
 *
 * NO REASON ENDS IN A FULL STOP (B113 §2). B112's table wrote all three of
 * its new sentences with one and they shipped that way; §2 withdrew the
 * table's stops, because these are fragments joined with "; " beside eight
 * that never had any. The inconsistency was caught by a test asserting the
 * four dimensions read alike, which is what that test is for.
 *
 * ALL FOUR REASONS OF THIS SHAPE USE IT since B113 §3 brought faculty in.
 * The plain ", " joiner it replaced had no other consumer and is gone with
 * it.
 *
 * THE COMMA BEFORE "or" IS THERE ON THE FOLDED PATH AND NOT THE SHORT ONE,
 * which the canvas's own joiner does (`regform.js:150`) and which reads
 * correctly both ways: "A, B or C" against "A, B, C, D, E, or one of 3
 * others".
 */
function orList(value: unknown, label: (entry: string) => string): string[] {
  const all = Array.isArray(value)
    ? value
        .filter((entry): entry is string => typeof entry === "string")
        .map(label)
    : []

  if (all.length > 6) {
    return [`${all.slice(0, 5).join(", ")}, or one of ${all.length - 5} others`]
  }

  if (all.length > 1) {
    return [`${all.slice(0, -1).join(", ")} or ${all[all.length - 1]}`]
  }

  return all
}

/** The quotes the canvas writes around a value. */
function quoted(value: unknown): string {
  return `“${text(value)}”`
}

/**
 * What a row's reasons are composed against — everything not on the reason.
 *
 * ONE OBJECT RATHER THAN POSITIONALS, because B112 §2-4 add a second and a
 * third operand of this kind and the call sites are already three deep
 * (`checkRowLines` → `reasonLine` → `reasonSentence`).
 */
export type ReasonContext = {
  /**
   * The draft's matric format. The format reason carries its own `pattern`
   * and that is preferred — but this is the fallback, because the operand is
   * the pattern as it was at CHECK time and a registrar reading the card now
   * wants the one that will be enforced.
   */
  matricPattern: string
  /**
   * The eight columns, key to heading, as `meta.fields` serves them.
   *
   * A VALUE_TOO_LONG SKIP NAMES ITS COLUMN and the operand is the snake_case
   * key, so the heading has to come from here — the server says why it serves
   * the map at all: "Showing a registrar `programme_type` is showing them a
   * column name."
   *
   * IT ARRIVES ON A DIFFERENT REQUEST from the reason that needs it: the map
   * rides the list query, the reason rides the check mutation, and nothing
   * serialises them. So it can legitimately be empty, and the sentence is
   * withheld rather than falling back to the key.
   */
  columns: Record<string, string>
  /**
   * The school's short name, as the draft carries it.
   *
   * CAN BE "", and then the sentences that name it are WITHHELD rather than
   * composed around the hole. The canvas draws `form.short || "the school"`
   * (`regform.js:149`), and that was a real choice between two conventions —
   * the user took the module's own, which `refusal-copy.ts` states: "a
   * missing operand means the payload is not the one these sentences were
   * written against". The row still lists, with an empty reason column, the
   * way an unworded reason does.
   */
  short: string
}

/** One reason's sentence, or null where none is drawn. */
export function reasonSentence(
  reason: AdmissionReason,
  { matricPattern, columns, short }: ReasonContext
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
      /*
       * B113 §3 BROUGHT FACULTY INTO THE RULE. It was the fourth reason of
       * this shape and the only one left outside it — lower-case, a plain
       * ", " join, no possessive and no fold — which B112 §2-4 had not ruled
       * and the canvas had left untouched, so it was escalated rather than
       * changed. Faculties are a per-tenant table and unbounded, so it was
       * also the dimension most likely to print a dozen values in a row.
       */
      const allowed = orList(reason.allowed, (entry) => entry)

      return allowed.length === 0 || short === ""
        ? null
        : `Faculty ${quoted(reason.value)} isn't one of ${short}'s faculties: ${allowed[0]}`
    }

    case "NAME_MISSING":
      return "no name — the student types it"

    case "PROGRAMME_INCOMPLETE":
      return "programme incomplete — the student picks the missing parts"

    case "ALREADY_REGISTERED":
      return `already registered (${text(reason.reference)}) — record updated, registration kept`

    case "LEVEL_UNKNOWN": {
      /*
       * THE SCHOOL'S OWN LEVELS, off the reason. The withdrawn sentence
       * hardcoded "isn't 100 Level–500 Level" while the wire carries the
       * catalogue the server actually checked against — a school running
       * "Year 1" to "Year 4" was told otherwise, beside a list saying so.
       */
      const allowed = orList(reason.allowed, (entry) => entry)

      return allowed.length === 0 || short === ""
        ? null
        : `Level ${quoted(reason.value)} isn't one of ${short}'s levels: ${allowed[0]}`
    }

    case "PROGRAMME_TYPE_UNKNOWN": {
      /*
       * THE KEYS ARE TRANSLATED (ruling §10). `allowed` carries
       * `program_category` values — DEGREE, SECONDARY_SCHOOL — and printing
       * them verbatim shows database identifiers in a sentence contradicting
       * the spelling the clerk typed.
       *
       * ORDER IS THE WIRE'S. §2-4 says catalogue order, and `allowed` as
       * served IS the catalogue's order, so it is not re-sorted through
       * programme-list's own ordered constant.
       */
      const allowed = orList(reason.allowed, programmeTypeLabel)

      return allowed.length === 0 || short === ""
        ? null
        : `Programme type ${quoted(reason.value)} isn't one ${short} offers: ${allowed[0]}`
    }

    case "VALUE_TOO_LONG": {
      /*
       * THE LIMIT COMES OFF THE WIRE, NOT OFF THE CANVAS. The canvas has its
       * own `MAXLEN` table and four of its six entries disagree with the real
       * columns — surname and first name are 100, faculty and department 200
       * — while level and programme_type, both 40, are missing from it
       * altogether. `limit` is the width the server actually checked against,
       * and the server's widths are pinned to the live schema by a test that
       * reads information_schema. B112 §2-4 marked these caps "⚠ verify"; the
       * verification fails, so the canvas's numbers are not lifted.
       *
       * NO HEADING, NO SENTENCE — never the raw key. See `columns`.
       */
      const column = text(columns[text(reason.field)])

      return column === "" || typeof reason.limit !== "number"
        ? null
        : `${column} is too long — keep it to ${reason.limit} characters`
    }

    default:
      /*
       * ALL ELEVEN REASONS ARE WORDED NOW, so only a code this client has
       * never seen reaches here — which is what the next server-side skip
       * will arrive as. Null rather than a generic line, for the reason B110
       * gives: a fallback hides the next missing sentence instead of
       * surfacing it.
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
  context: ReasonContext
): string {
  return reasons
    .flatMap((reason) => {
      const said = reasonSentence(reason, context)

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
 * THE CANVAS CAPS THIS AT EIGHT and draws an overflow line for the rest.
 * B112 §1 words that line, and NO CONSTANT FOR IT EXISTS IN THIS FILE: its
 * sentence ends "Download the check to see them all" and the export it names
 * is net-new, so the cap is applied here and the overflow stays reported by
 * `overflowCount()` until the two can ship together. A line telling a
 * registrar to click something absent is worse than the silence it replaces.
 */
export function checkRowLines(
  check: AdmissionCheck | undefined,
  context: ReasonContext
): CheckRowLine[] {
  const rows = check?.rows ?? []

  const skipped = rows
    .filter((row) => row.skipped.length > 0)
    .map((row) => ({
      row: row.row,
      matric: row.matric === "" ? "—" : row.matric,
      message: reasonLine(row.skipped, context),
      refusing: true,
    }))

  const warned = rows
    .filter((row) => row.skipped.length === 0 && row.warnings.length > 0)
    .map((row) => ({
      row: row.row,
      matric: row.matric === "" ? "—" : row.matric,
      message: reasonLine(row.warnings, context),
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

  /*
   * " rows" UNCONDITIONALLY, which is what the canvas draws
   * (`:566`, `P.file + " · " + P.rows.length + " rows"`). A singular was
   * invented here and is removed: a one-row file now reads "roll.csv · 1
   * rows", which is what the drawn line says.
   *
   * THAT IS UGLY AND IT IS STILL NOT MINE TO FIX. Every other time drawn
   * copy and better English disagreed this session, editing the copy was the
   * wrong answer — the picker's label and the logo note both went back to
   * Design and both came back re-cut. The grammar is raised with them; a
   * one-row list is reachable, since a single late admission is a real
   * import.
   */
  return `${check.file.name} · ${check.file.rowsInSheet} rows`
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

/**
 * The canvas's stamp — `D Mon YYYY · HH:MM`, IN LAGOS.
 *
 * ===================================================================
 * THE HOUSE HELPER, BECAUSE THE LOCAL ONE READ THE WRONG CLOCK
 * ===================================================================
 * This was a local `MONTHS` array over `new Date(iso)` and `getDate()`,
 * `getMonth()`, `getFullYear()`, `getHours()`, `getMinutes()` — every one of
 * them the READER's zone. `publish-tab.ts` already recorded the consequence
 * when it reached for the house helper for its own first date: a bare
 * `2026-11-01` "lands on UTC midnight and renders the previous day west of
 * Greenwich".
 *
 * `dayYearTimeWat` renders the same format — "11 Sep 2025 · 10:00" — in the
 * zone the university keeps, which is the only clock a registrar's upload
 * history can sensibly be stamped in.
 *
 * AND IT IS NOW LOAD-BEARING FOR THE CONSOLE. `console-dates.test.ts` walks
 * the console's import graph and allows no local-zone getter beyond a
 * two-entry list reserved for machine formats. Once a console route mounts the
 * builder these files are console files, so the getters would fail that sweep
 * — and the failure would present as the route's fault.
 */
export function uploadedAtLine(iso: string | null): string {
  if (iso === null || iso === "") {
    return ""
  }

  return dayYearTimeWat(iso)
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

  /*
   * "Uploaded by {name} · {d Mon yyyy} · {HH:MM}" — B144 §C2(c), which
   * changes two things at once: the name is PREFIXED, and it comes BEFORE the
   * date. The shipped line had the date first and the bare name after it,
   * which read as two timestamps to anyone who did not already know the
   * second part was a person.
   *
   * `uploadedBy` IS NULLABLE and the part is still dropped rather than left
   * as a gap — §C2(c) words only the populated case, and "Uploaded by  · 21
   * Oct 2026" is worse than the date alone. An import by a job rather than a
   * person is the real source of the null.
   */
  const by = who === "" ? "" : `Uploaded by ${who}`

  return {
    line: `${upload.file.name} · ${what}`,
    sub: [by, when, tail.join(", ")].filter((part) => part !== "").join(" · "),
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

  /*
   * THE PROGRAMME TYPE IS TRANSLATED, the other two are not. `programme_type`
   * stores `program_category` — the catalogue's key — so a row reads
   * "SECONDARY_SCHOOL" without this, where the canvas draws "Secondary
   * school" (`:347`). Faculty and level store the catalogue's own human
   * names and need nothing.
   *
   * IT MATTERS MORE SINCE THE FOLD FIX. A clerk typing the ruling's label
   * used to have the row refused outright; now it imports and stores the key,
   * so the rows that reach this list carry keys far more often. Ruling §10
   * already settled that the client does this translation.
   */
  const programme = [
    student.faculty,
    student.level,
    (student.programmeType ?? "") === ""
      ? student.programmeType
      : programmeTypeLabel(student.programmeType ?? ""),
  ]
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
 * ===================================================================
 * NO SAMPLE ROW — B144 §C2(a), AND IT IS A SAFETY FIX
 * ===================================================================
 * §C2(a): "No sample row. It would be imported as a student. The template is
 * the header row only."
 *
 * It would, and that is the whole point. The template used to append a row
 * built from the school's own `matricExample` and its pinned faculty, level
 * and programme type — which made it a BETTER example than the canvas's demo
 * values, and that is exactly what made it dangerous. A registrar downloads
 * the template, types their intake under the example and uploads it, and the
 * example goes up with the rest: a student with the matric number the form
 * shows every applicant as a specimen, admitted.
 *
 * The earlier reasoning — "a template teaching values a school does not have
 * is a template that teaches a skipped row" — was answering the wrong
 * question. A skipped row is a line in a report. An imported one is a person
 * on the admission list who can register.
 *
 * WHICH IS WHY `headings` IS NOW THE WHOLE SIGNATURE, rather than the sample
 * being made optional: an optional sample is one call site away from coming
 * back.
 */
export function templateCsv(headings: string[]): string {
  return `${headings.join(",")}\n`
}

/** The file the template downloads as. */
export function templateFilename(slug: string): string {
  return `${slug}-admission-list-template.csv`
}

/* ------------------------------------------------------------------ *
 * B143 §5, as B144 §A2 re-rules it
 * ------------------------------------------------------------------ */

/*
 * THE SENTENCE THAT WAS HERE IS WITHDRAWN — B144 §A2.
 *
 * B143 §5 quoted a body of its own, "You need {label} to see the admission
 * list. Ask a platform owner for it.", while calling it "the standard
 * grant-refusal card" — and B143 §4, in the same bundle, said `grantRefusal()`
 * "then composes its existing sentence". Two answers for one moment; the
 * request raised it as B5 and §A2 settles it: "Withdrawn: B105 §B1 and B143
 * §5's own wordings. They call the composer."
 *
 * So `admissionListRefused()` is gone and `AdmissionListTab` calls
 * `grantRefusal("contracts.read")`, which answers "Your role can't see this.
 * Ask a platform owner for Fees & contracts · view."
 *
 * WHAT IS LOST, AND IT IS DELIBERATE: the withdrawn sentence named the
 * SURFACE ("to see the admission list"), which the composer's does not. §5's
 * own reasoning for naming it was that the gate is `contracts.read` — a grant
 * from a different family than the tab it sits in — so an operator holding
 * `regforms.manage` has no reason to guess that the admission list is fees.
 * The composer keeps the LABEL, which is the part that tells them what to ask
 * for; only the surface's name goes. §A2 prefers one sentence everywhere to a
 * per-surface one, and that is the trade it makes.
 *
 * §5's "There's no Try again." survives unchanged: the card renders one
 * sentence and no button, and the suite scans the refusal branch for both.
 */
