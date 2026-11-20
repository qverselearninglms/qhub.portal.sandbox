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
 * The rungs the roll importer cannot place, lowest first by `numericValue`.
 *
 * Empty when every rung is inside the range. Because "exceeds" is a monotone
 * threshold on `numericValue`, this set is always the ladder's top-k by value
 * whatever order the array arrives in — `program_levels.position` has no
 * tiebreaker on the read, so array order is not the ladder's order.
 *
 * REPLACES `unplaceableRung`, which returned a single name. B184 ask 3 gives
 * three sentences and one of them names the LOWEST exceeding rung, so "the
 * rung" is no longer a well-formed question: a `string | null` carries two
 * states and the composer now needs four outcomes.
 *
 * A DERIVED LADDER USUALLY CANNOT TRIP THIS, AND THE EXCEPTION IS THE POINT.
 * `derivedLevels()` returns every level at or below `min(600, max(100, years
 * * 100))`, which is the ceiling or lower by construction — EXCEPT for a
 * postgraduate programme, where `Program::derivedLevels()`
 * (`Program.php:629-655`) returns the single 700 rung and bypasses that clamp
 * altogether. A postgraduate programme at a school that provisioned the
 * `Postgraduate` level therefore derives a ladder above every ceiling a
 * validated duration (1-6) can produce, with nobody having named anything.
 *
 * THIS FILE ASSERTED THE OPPOSITE UNTIL 2026-11-19 — "A DERIVED LADDER CAN
 * NEVER TRIP THIS, which is why the ruling says 'named'". That claim is
 * false, and it is false precisely in the case B184 ask 7 is about, which is
 * also the case this surface cannot show: the Levels row is not drawn for
 * postgraduate programmes, so the warning has nowhere to sit there. The
 * reconciliation is `DEFERRED_BACKLOG.md` item 11.
 *
 * The other way past the ceiling is the one B161 names: a ladder a human
 * named. `levels.numeric_value` is UNIQUE tenant-wide, which is what forces a
 * polytechnic's HND rungs above its ND ones — hence item 11's worked case, a
 * two-year HND named 210/220 against a ceiling of 200.
 */
export function exceedingRungs(
  levels: readonly { name: string; numericValue: number }[] | null | undefined,
  durationYears: number | null | undefined
): { name: string; numericValue: number }[] {
  const ceiling = rollImportCeiling(durationYears)

  return (levels ?? [])
    .filter(
      (level) =>
        typeof level.numericValue === "number" && level.numericValue > ceiling
    )
    .sort((a, b) => a.numericValue - b.numericValue)
}

/**
 * B184 ask 3's three sentences, or "" when there is nothing to warn about.
 *
 * THREE SENTENCES, EVALUATED IN ORDER. B183 §9 offered three variants and the
 * reply showed two of them collide on a one-rung ladder, where "one rung
 * exceeds" and "every rung exceeds" are both true with no precedence given.
 * B184 ask 3 settles it: every-rung wins whenever it is true, length 1
 * included.
 *
 *   1. every rung exceeds        → names no rung
 *   2. only the top rung exceeds → names that rung
 *   3. otherwise                 → names the LOWEST exceeding rung, "or above"
 *
 * Case 2 needs no separate search: the exceeding set is the top-k by value,
 * so k === 1 means that one rung IS the top rung.
 *
 * CASE 3's RUNG IS THE LOWEST BY VALUE, NOT THE EARLIEST BY POSITION. The two
 * coincide on every ladder `nextFreeValue()` writes, but `Program.php:566-570`
 * orders the read by `position` precisely because they can diverge, and
 * "{rung} or above" only reads correctly as a claim about value order — under
 * it the sentence names exactly the exceeding set and nothing else.
 *
 * THE BLANK-NAME GUARD SURVIVES, RE-SCOPED. Ask 3 says "a blank name is never
 * interpolated, so its guard no longer matters there", and *there* is the
 * one-rung case this file pins below, which case 1 now answers with a
 * sentence carrying no name. Cases 2 and 3 still interpolate, and a blank
 * `levels.name` still reaches them — the write path trims and refuses `''`
 * (`ProgrammeLadderWriter.php:177-181`), so it takes a legacy row or a direct
 * write, but this module already models a blank name as reachable. Deleting
 * the guard outright would print a sentence with a hole in it.
 *
 * NOTHING RENDERS THIS YET. B183 §8 rules a warn block inside the Levels row
 * and B184 asks 5-6 place it, but the block is a separate lift: this function
 * has no non-test caller, so changing it is invisible until that lands.
 */
export function rollImportWarning(
  levels: readonly { name: string; numericValue: number }[] | null | undefined,
  durationYears: number | null | undefined
): string {
  const rungs = (levels ?? []).filter(
    (level) => typeof level.numericValue === "number"
  )
  const exceeding = exceedingRungs(levels, durationYears)

  if (exceeding.length === 0) {
    return ""
  }

  if (exceeding.length === rungs.length) {
    return "Roll import can't place students on this programme yet."
  }

  const named = exceeding[0].name.trim()

  if (named === "") {
    return ""
  }

  return exceeding.length === 1
    ? `Roll import can't place students on ${named} yet.`
    : `Roll import can't place students on ${named} or above yet.`
}
