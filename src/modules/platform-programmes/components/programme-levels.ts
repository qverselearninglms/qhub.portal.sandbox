/**
 * THE LEVELS ROW ON THE PROGRAMME RECORD CARD — B160 §6, B161 §2.
 *
 * Everything here is lifted from the canvas's own derivation
 * (`b161/Programmes.dc.html`, the `rung*` block) rather than reasoned out, so
 * the row that ships is the row that was drawn. The component holds the
 * markup; this holds every decision the markup reads.
 *
 * ONE THING IN THE CANVAS IS DELIBERATELY NOT LIFTED. Its `hasStu` is
 * `/^(100L|ND1|HND1)$/.test(name) && p.status === "OPEN"` — a stand-in for
 * "this rung has students", written so a canvas with no server could draw the
 * refusal. The real check is the server's, in `ProgrammeLadderWriter`, which
 * counts students on THIS programme at that rung. Lifting the heuristic would
 * have shipped a client that refuses "ND1" at any open programme and permits
 * "ND-One" at one with a hundred students on it.
 */

/** The canvas's school-default rungs: "100 Level" … "600 Level". */
const DEFAULT_LEVEL_NAMES = [
  "100 Level",
  "200 Level",
  "300 Level",
  "400 Level",
  "500 Level",
  "600 Level",
] as const

/**
 * The most rungs a ladder can have, and the fewest.
 *
 * The canvas clamps the duration into 1..6 before using it. That matches the
 * server twice over: `ProgrammeRules` caps `durationYears` at 6 on both write
 * verbs, and `Program::derivedLevels()` honours a named ladder only at
 * exactly `max(1, duration_years)` rungs.
 */
const MIN_RUNGS = 1
const MAX_RUNGS = 6

/**
 * How many characters a rung name may carry.
 *
 * TWELVE, WHICH IS THE CANVAS'S NUMBER AND NOT THE COLUMN'S. `levels.name` is
 * `varchar(20)`, so this is stricter than the database and stricter than the
 * server's own refusal. It is the drawn number — the chip is 92px wide and a
 * longer name would not fit it — so the input stops at twelve rather than
 * letting an operator type a name the box cannot show.
 */
export const RUNG_NAME_LIMIT = 12

/** The categories whose record card draws this row at all. */
const CATEGORIES_WITH_RUNGS = ["DEGREE", "DIPLOMA"] as const

export type LevelsRowInput = {
  programCategory: string | null | undefined
  isCohortBased: boolean
  durationYears: number | null | undefined
  /** The programme's own named rungs, in ladder order, as the API serves them. */
  savedNames: readonly string[] | null | undefined
  /** What the operator has typed but not saved, or null when they have not. */
  draft: readonly string[] | null | undefined
  /** The server's last refusal for this programme, or "". */
  error: string
  /** `degree_type` and the name, which is where an HND gives itself away. */
  degreeType: string | null | undefined
  name: string | null | undefined
}

export type LevelsRowChip = {
  value: string
  ariaLabel: string
  /** `--neg` while this chip is one the error is about; `--line-strong` otherwise. */
  borderToken: string
}

export type LevelsRow = {
  /** Whether the row is drawn for this programme at all. */
  shown: boolean
  hint: string
  chips: LevelsRowChip[]
  note: string
  error: string
  errorShown: boolean
  dirty: boolean
}

/**
 * THE NOTE UNDER THE CHIPS — B161 §2, verbatim, and the whole reason reading
 * (b) was chosen: a name edits this programme's pivot and never the shared
 * `levels` row another programme derives.
 */
export const LEVELS_NOTE = "Names apply to this programme only."

/**
 * B161 §2'S CONFIRM BODY, verbatim.
 *
 * It answers the question the note above the chips raises: if names apply to
 * this programme only, does resetting take them off the others? §2 says so in
 * the dialog rather than leaving an operator to reason about a pivot they
 * cannot see.
 *
 * The title carries the programme's name and is composed at the call site, the
 * shape `DELETE_DRAFT_BODY`'s own note settled — a fixed title naming no
 * programme is unreadable to somebody with two cards open.
 */
export const RESET_LEVELS_BODY =
  "It goes back to the school's default ladder (100L, 200L…). Level names " +
  "other programmes use aren't affected."

/** How many rungs this programme's ladder has, clamped as the canvas clamps it. */
export function rungCount(
  input: Pick<LevelsRowInput, "isCohortBased" | "durationYears">
): number {
  if (input.isCohortBased) return 0

  return Math.max(
    MIN_RUNGS,
    Math.min(MAX_RUNGS, input.durationYears || MIN_RUNGS)
  )
}

/** The school's default ladder for a programme of this length: "100L", "200L" … */
export function defaultRungNames(count: number): string[] {
  return DEFAULT_LEVEL_NAMES.slice(
    0,
    Math.max(MIN_RUNGS, Math.min(MAX_RUNGS, count))
  ).map((label) => label.replace(" Level", "L"))
}

/**
 * What a diploma's chips are PRE-FILLED with — B161 §6's "ND1, ND2 suggested
 * for a diploma (HND1… for an HND award)".
 *
 * THE HND TELL IS THE AWARD OR THE NAME, which is the canvas's own test:
 * `/higher|HND/i` over `degreeType` then the programme name. A polytechnic
 * files both an ND and an HND under the same DIPLOMA category, so the category
 * alone cannot say which ladder is meant — and `DIPLOMA_AWARDS` is exactly
 * "National Diploma (ND)" and "Higher National Diploma (HND)", so the award is
 * the field that knows.
 */
export function suggestedRungNames(
  count: number,
  degreeType: string | null | undefined,
  name: string | null | undefined
): string[] {
  const higher = /higher|HND/i.test(`${degreeType ?? ""} ${name ?? ""}`)
  const prefix = higher ? "HND" : "ND"

  return Array.from({ length: count }, (_, index) => `${prefix}${index + 1}`)
}

/**
 * A SAVED LADDER ONLY COUNTS AT THE RIGHT LENGTH, which mirrors the server
 * exactly: `Program::derivedLevels()` discards a named ladder whose length is
 * not the duration, so a ladder of four names on a programme shortened to two
 * is not what the programme runs and must not be shown as if it were.
 */
function savedLadder(
  input: LevelsRowInput,
  count: number
): readonly string[] | null {
  const saved = input.savedNames

  return saved != null && saved.length === count ? saved : null
}

/**
 * Whether a chip is one the current error is about.
 *
 * The canvas marks a chip `--neg` when there IS an error and the chip is
 * either blank or a case-insensitive duplicate of another — the two conditions
 * its two refusals name ("Each level needs a name." and "Level names must be
 * different."). A chip that is merely present while some OTHER chip is wrong
 * keeps its ordinary border, so the operator is pointed at the box to fix.
 */
function chipIsAtFault(value: string, all: readonly string[]): boolean {
  const folded = value.trim().toLowerCase()

  if (folded === "") return true

  return all.filter((other) => other.trim().toLowerCase() === folded).length > 1
}

/** The whole row, as the markup reads it. */
export function levelsRow(input: LevelsRowInput): LevelsRow {
  const count = rungCount(input)
  const saved = savedLadder(input, count)
  const isDiploma = (input.programCategory ?? "") === "DIPLOMA"

  const suggestion = isDiploma
    ? suggestedRungNames(count, input.degreeType, input.name)
    : defaultRungNames(count)

  const current = input.draft ?? saved ?? suggestion

  const hint = saved
    ? `named for this programme · ${count} level${count === 1 ? "" : "s"}`
    : isDiploma
      ? "suggested for a diploma · not saved yet"
      : "school default"

  return {
    /*
     * ONLY DEGREE AND DIPLOMA, which is the canvas's gate and narrower than
     * "uses levels". A certificate runs weeks and a secondary school runs
     * terms; a postgraduate programme has one rung by B156 §10 and naming it
     * would be naming the thing the ruling fixed. So the row is drawn for the
     * two categories whose ladders an operator actually names.
     */
    shown:
      !input.isCohortBased &&
      CATEGORIES_WITH_RUNGS.includes(
        (input.programCategory ?? "") as (typeof CATEGORIES_WITH_RUNGS)[number]
      ),
    hint,
    chips: current.map((value, index) => ({
      value,
      ariaLabel: `Level ${index + 1} name`,
      borderToken:
        input.error !== "" && chipIsAtFault(value, current)
          ? "var(--neg)"
          : "var(--line-strong)",
    })),
    note: LEVELS_NOTE,
    error: input.error,
    errorShown: input.error !== "",
    /*
     * DIRTY WHEN THERE IS A DRAFT, OR WHEN A DIPLOMA IS SHOWING A SUGGESTION
     * IT HAS NOT SAVED. The second half is the canvas's, and it is what puts
     * "Save levels" in front of an operator who has just created an ND
     * programme: the chips already read ND1/ND2, and without this they would
     * look saved when nothing is.
     */
    dirty: input.draft != null || (isDiploma && saved === null),
  }
}

/** What a chip's value becomes when the operator types into it. */
export function rungNameFromInput(typed: string): string {
  return typed.slice(0, RUNG_NAME_LIMIT)
}

/**
 * THE ROLL IMPORTER'S CEILING — B161's "Backlog item 11", lifted from the
 * server rule rather than restated.
 *
 * `RunRollImport::levelRejection()` computes `max(100, duration_years * 100)`
 * and rejects any level cell below 100 or above it. NOTE WHAT IT DOES **NOT**
 * DO: there is no 600 cap here, where `Program::derivedLevels()` has one, and
 * there is no cohort exemption. Both differences are real and
 * `DEFERRED_BACKLOG.md` item 11 is the record of them; reconciling the two
 * rules is a ruling, not something to paper over here.
 */
export function rollImportCeiling(
  durationYears: number | null | undefined
): number {
  return Math.max(100, (durationYears || 0) * 100)
}

/**
 * The rung the roll importer cannot place, or null when every rung is inside
 * its range — B161: "A named ladder whose top rung's `numeric_value` exceeds
 * the roll importer's ceiling shows on the programme card."
 *
 * A DERIVED LADDER CAN NEVER TRIP THIS, which is why the ruling says "named".
 * `derivedLevels()` returns every level at or below `min(600, max(100, years *
 * 100))`, and that is the ceiling or lower by construction — so the only way
 * past it is a ladder a human named, and `levels.numeric_value` being UNIQUE
 * tenant-wide is what forces a polytechnic's HND rungs above its ND ones.
 * Hence the worked case in item 11: a two-year HND named 210/220 has a ceiling
 * of 200, and every roll row for it rejects while the programme is otherwise
 * approvable, openable and correct on the card.
 *
 * THE TOP RUNG IS WHAT IS NAMED, because that is the rung B161's condition is
 * about. When a whole ladder sits above the ceiling, every one of its rungs is
 * equally unplaceable and the singular sentence understates it — recorded in
 * the design request rather than decided here.
 */
export function unplaceableRung(
  levels: readonly { name: string; numericValue: number }[] | null | undefined,
  durationYears: number | null | undefined
): string | null {
  const ceiling = rollImportCeiling(durationYears)

  const top = (levels ?? [])
    .filter((level) => typeof level.numericValue === "number")
    .reduce<{
      name: string
      numericValue: number
    } | null>(
      (highest, level) =>
        highest === null || level.numericValue > highest.numericValue
          ? level
          : highest,
      null
    )

  if (top === null || top.numericValue <= ceiling) {
    return null
  }

  return top.name.trim() === "" ? null : top.name.trim()
}

/**
 * B161's sentence, verbatim, or "" when there is nothing to warn about.
 *
 * ONLY THE WARNING IS DRAWN. Item 11 stays deferred — "which rule wins stays
 * filed" — so nothing here changes what the importer accepts.
 */
export function rollImportWarning(
  levels: readonly { name: string; numericValue: number }[] | null | undefined,
  durationYears: number | null | undefined
): string {
  const rung = unplaceableRung(levels, durationYears)

  return rung === null ? "" : `Roll import can't place students on ${rung} yet.`
}
