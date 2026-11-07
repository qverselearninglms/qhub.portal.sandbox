import { errorCode, errorEnvelope } from "@/lib/api-error"

import { REFUSAL_FALLBACK } from "./refusal-copy"
import type { SubmissionEnrolmentState } from "./submissions"

/**
 * THE REGISTRY'S TWO REPAIRS, COPY AND RULES — B155 §2, B157 §5 and §7,
 * B160 §0. Canvas `Registration Form Builder.dc.html:404-422`.
 *
 * A registration can complete, settle its fees and still produce no student:
 * the version it was made against may not have asked what the student is
 * enrolled in. The canvas draws a panel for that case with four selects and
 * "Create student record" (`:404-411`), a sibling panel for the matric-taken
 * case (`:412-419`, item A3, not yet built), and three one-line outcomes
 * underneath (`:420-422`).
 *
 * ===================================================================
 * EVERY SENTENCE HERE IS DRAWN, NONE IS AUTHORED
 * ===================================================================
 * `RegistrationFormRefusal`'s docblock states this module's standing rule:
 * "NO USER-VISIBLE SENTENCE IS COMPOSED HERE. Every refusal the registrar
 * reads is drawn in the canvas; this carries the code and the operands." So
 * the server sends `ENROLMENT_PICKS_MISSING` with a `fields` operand and the
 * sentence is composed below, exactly as `refusal-copy.ts` composes the
 * inspector's.
 *
 * Where the bytes come from, per string:
 *   - the heading, the note, the four labels, the placeholder and the button
 *     — the canvas's markup, `:405-410`
 *   - "Choose the {…}." — the canvas's own `go` handler, `:669`
 *   - the success line — `:422`
 *   - the go-live line — `:421`, which is B160 §0's sentence
 *   - the three typed refusals — B157 §7 "Complete enrolment refusals",
 *     which fixes their exact words
 *
 * ===================================================================
 * THE CANVAS'S OPTION LISTS ARE DEMO DATA. THE SERVER'S ARE NOT.
 * ===================================================================
 * `:407`'s markup offers four entry modes ending in "Other" and three modes
 * of study. Neither is the vocabulary: B157 §2 withdrew the four-label entry
 * list by name because its "Other" mapped to no enum member, and kept
 * SANDWICH public so the mode list is four. `RegistrationFormDefaults:446-458`
 * holds what shipped — thirteen entry labels and four modes — and those are
 * what the form's own locked pickers offer a student. This panel is served
 * the same lists rather than carrying a third copy.
 */

/* --- The panel's own chrome ---------------------------------------------- */

export const COMPLETE_ENROLMENT_HEADING = "Complete enrolment"

/**
 * `:406`, verbatim, contraction and all.
 *
 * IT NAMES ALL FOUR PICKS even though the level is conditional (see
 * `levelNeeded()`). The sentence explains why there is no student — the form
 * version asked none of the four — which is true whatever the chosen
 * programme later turns out to need.
 */
export const COMPLETE_ENROLMENT_NOTE =
  "Fees are paid, but this registration came through a form version that " +
  "didn't ask for programme, level, entry mode or mode of study, so no " +
  "student record exists yet. Choose them to create it."

/** `:410`. */
export const CREATE_STUDENT_RECORD = "Create student record"

/**
 * `:407`'s first option, with the single-character ellipsis the canvas types.
 *
 * NOT THREE FULL STOPS. `Choose...` and `Choose…` are different bytes, and
 * the estate's other placeholders use the character.
 */
export const CHOOSE_PLACEHOLDER = "Choose…"

/** The four selects, in the canvas's drawn order (`:407`). */
export const PICK_LABELS = {
  programme: "Programme",
  level: "Level",
  entry: "Entry mode",
  mode: "Mode of study",
  /** B168 §5's fifth, drawn only when the server could not resolve it. */
  gender: "Gender",
} as const

export type PickKey = keyof typeof PICK_LABELS

/** The drawn order, stated once so the grid and the refusal cannot disagree. */
export const PICK_ORDER: ReadonlyArray<PickKey> = [
  "programme",
  "level",
  "entry",
  "mode",
  /*
   * LAST, which is where the canvas puts it — the fifth select is appended to
   * the same two-column grid (`:408`) rather than inserted among the four,
   * and `:673`'s missing-list appends it after "mode of study" too. The
   * refusal and the grid read in one order because they share this list.
   */
  "gender",
]

/* --- The three outcome lines --------------------------------------------- */

/**
 * `:422`, with the curly quotes the canvas types around the tag.
 *
 * THE TAG IS QUOTED AND THE REFERENCE IS NOT: the registrar is being told the
 * literal words they will see on the Students list, which is why the quotes
 * are part of the sentence rather than decoration. B157 §7 fixes that tag's
 * bytes as "Registered · {ref} · programme needed" for the UNREPAIRED row;
 * the repaired one carries the plain "Registered · {ref}" of B155 §3, which
 * is what this line promises.
 */
export function studentRecordCreatedLine(reference: string): string {
  return (
    "✓ Student record created. They now appear on Students, tagged " +
    `“Registered · ${reference}”.`
  )
}

/**
 * `:421` — B160 §0's sentence, drawn on its own `gltOn` gate.
 *
 * ITS LAST CLAUSE IS WHY THIS SHIPS WITH A2 AND NOT BEFORE IT. "Complete
 * enrolment isn't offered" describes an affordance being withheld, and until
 * this slice there was no affordance to withhold — the sentence would have
 * named a button that existed nowhere. Now the panel exists for
 * `PROGRAMME_NEEDED` and is withheld here, so the line reports something
 * true of the surface a registrar is looking at.
 */
export const GO_LIVE_TEST_LINE =
  "Go-live test · no student record. This registration proves the form and " +
  "payment path; it is never added to the roll, and Complete enrolment " +
  "isn't offered."

/* --- Which block is shown ------------------------------------------------ */

/**
 * The panel is drawn for exactly one state.
 *
 * ===================================================================
 * THE CANVAS GATES ON "NOT THE DUPLICATE AND NOT ALREADY DONE"; WE GATE ON
 * THE SERVED STATE
 * ===================================================================
 * `:667` reads `so.status === "COMPLETE" && so.id !== this._dupId(st) &&
 * !ceDone[so.id]` — three local facts, because the canvas's store has no
 * enrolment state and has to reconstruct one. The server has the state, so
 * the three collapse into one comparison: `PROGRAMME_NEEDED` is precisely
 * "complete, no student, and the matric is free", and `ENROLLED` is precisely
 * what `ceDone` meant.
 *
 * READ WHAT IT EXCLUDES. `MATRIC_TAKEN` gets A3's panel, not this one, and
 * `GO_LIVE_TEST` gets the line above and no panel at all — which is the whole
 * of B160 §0's "Complete enrolment isn't offered", and is why that state had
 * to exist before this panel could be drawn correctly. Before the sixth state
 * shipped, a go-live test row WAS `PROGRAMME_NEEDED`, so this gate would have
 * drawn the panel on it and the server would have refused every press.
 */
export function repairPanelShown(state: SubmissionEnrolmentState): boolean {
  return state === "PROGRAMME_NEEDED"
}

/** `:421`'s gate. */
export function goLiveTestLineShown(state: SubmissionEnrolmentState): boolean {
  return state === "GO_LIVE_TEST"
}

/** `:422`'s gate — the row the repair has already fixed, or that never broke. */
export function studentRecordLineShown(
  state: SubmissionEnrolmentState
): boolean {
  return state === "ENROLLED"
}

/* --- What the panel needs filled in -------------------------------------- */

/** One level on a programme's ladder. */
export type LevelPick = {
  id: number
  name: string
}

/**
 * A programme the repair may choose, with its own ladder.
 *
 * THE LEVELS COME WITH THE PROGRAMME rather than as a flat list, because
 * whether a level is needed AT ALL is a fact about the programme and the
 * server decides it the same way: `complete()` asks
 * `! $programme->derivedLevels()->isEmpty()`. A flat level list plus a
 * separate `needsLevel` boolean would be two facts that can disagree — and
 * the one that would be believed is the boolean, which is the one a future
 * read could forget to recompute. One nested list cannot disagree with
 * itself.
 */
export type ProgrammePick = {
  id: number
  name: string
  levels: ReadonlyArray<LevelPick>
}

/**
 * Everything the four selects are drawn from, as the detail read serves it.
 *
 * ===================================================================
 * WHY THE DETAIL READ AND NOT THREE SEPARATE ONES
 * ===================================================================
 * None of these four lists was reachable from the console before this slice:
 * `routes/api/registration_form.php` has no programmes or levels read, and
 * `grep ENTRY_MODES app/` finds the constant only in the two classes that
 * consume it. So something had to serve them, and the choice was between a
 * new lookup endpoint and the read the panel is already inside.
 *
 * The detail read wins on two counts. The programme list is not a static
 * vocabulary — it carries each programme's LADDER, which is what decides
 * whether this registration needs a level at all — so it is as
 * school-specific as the rest of the detail. And the panel cannot be drawn
 * before the detail arrives, so a second request would be a second
 * round trip for something nothing else needs first.
 *
 * ENTRY MODES AND MODES OF STUDY RIDE ALONG rather than getting a read of
 * their own. They are two short constant lists; serving them beside the
 * programmes keeps one answer that the panel is wholly drawn from, and means
 * a drawn label can never be a frontend copy of a server member.
 */
export type EnrolmentPicks = {
  programmes: ReadonlyArray<ProgrammePick>
  entryModes: ReadonlyArray<string>
  modesOfStudy: ReadonlyArray<string>

  /**
   * Whether the server could NOT resolve this registration's gender — B168 §5.
   *
   * SERVED, BECAUSE THE CLIENT CANNOT DERIVE IT. `genderFrom()` tries three
   * things in order: the sent pick, the locked `gender` answer, then any
   * field whose label is in `GENDER_LABELS` (`gender`, `sex`) carrying a
   * value `genderWord()` recognises. The console has neither the version
   * snapshot nor that vocabulary, so the only way it could learn the answer
   * is to submit and take a 422 — which §5 forbids, because the select has
   * to be on screen BEFORE the registrar presses.
   *
   * FALSE IS THE QUIET CASE. Almost every registration resolves, and the
   * panel keeps its four selects.
   */
  genderNeeded: boolean

  /**
   * The registration's own programme, when it exists and is no longer open —
   * B168 §6. Null when it is open, or when no programme row matches.
   *
   * NULL FOR "NO MATCH" AND NOT AN EMPTY STRING, because §6's sentence is
   * composed around the name: "{programme} is closed." A registration whose
   * answer matches no row at all — renamed, deleted, or free text from a
   * version published before the picker — has no name to put there, and a
   * sentence reading " is closed." would be worse than none.
   */
  /**
   * This registration's own programme when it is NOT OPEN, with which kind of
   * not-open it is — B169 §2. Null when it is open, or when no programme row
   * matches the answer at all.
   *
   * THE STATE TRAVELS BECAUSE THE INSTRUCTION DIFFERS. B168 §6 wrote one
   * sentence, for CLOSED; §2 adds two more, and which to draw is a fact about
   * the programme that only the server holds.
   */
  unavailableProgramme: UnavailableProgramme | null
}

/** The four states a programme can be in that are not OPEN. */
export type ProgrammeState = "CLOSED" | "ARCHIVED" | "DRAFT" | "APPROVED"

export type UnavailableProgramme = {
  name: string
  state: ProgrammeState
}

/** What the registrar has chosen so far. */
export type PickChoices = {
  programmeId: number | null
  levelId: number | null
  entry: string
  mode: string
  gender: string
}

export const NO_CHOICES: PickChoices = {
  programmeId: null,
  levelId: null,
  entry: "",
  mode: "",
  gender: "",
}

/**
 * The Gender select's two options (`:408`).
 *
 * THE DRAWN LABELS, which are not the stored members: `students.gender`
 * holds `FEMALE` and `MALE`, and `genderWord()` folds "female"/"f" and
 * "male"/"m" onto them. So these go on the wire as drawn and the server
 * folds, exactly as the entry-mode and mode-of-study labels do.
 */
export const GENDER_OPTIONS: ReadonlyArray<string> = ["Female", "Male"]

/**
 * The note above the selects, composed around the programme's own name —
 * B168 §6 for CLOSED, B169 §2 for the other three.
 *
 * ===================================================================
 * THREE SENTENCES, AND THE DIFFERENCE IS THE INSTRUCTION
 * ===================================================================
 * `Program::transitions()` is what makes them three rather than one:
 *
 *   CLOSED   => [OPEN, ARCHIVED]   "Reopen it" is one press.
 *   ARCHIVED => [CLOSED]           two presses, and the drawn label for the
 *                                  first is "Restore to closed" — hence
 *                                  §2's "Restore it to closed, then reopen".
 *   DRAFT    => [APPROVED]         never admitted anyone, so "is closed"
 *   APPROVED => [DRAFT, OPEN]      would be untrue; §2 says "isn't open for
 *                                  enrolment yet".
 *
 * ALL THREE END THE SAME WAY — "…to complete this enrolment, or choose
 * another open programme." The registrar always has the second road, because
 * the picker offers open programmes only.
 *
 * Drawn at `:407`, ABOVE the grid rather than beside the Programme select —
 * it is about the registration, not about the field.
 */
export function unavailableProgrammeNote(
  programme: UnavailableProgramme
): string {
  const tail = "to complete this enrolment, or choose another open programme."

  switch (programme.state) {
    case "CLOSED":
      return `${programme.name} is closed. Reopen it in Programmes ${tail}`

    case "ARCHIVED":
      return (
        `${programme.name} is archived. Restore it to closed, then reopen ` +
        `it in Programmes ${tail}`
      )

    /*
     * DRAFT AND APPROVED SHARE A SENTENCE, which is §2's own grouping
     * ("Draft or approved"). Both are a programme that has never admitted
     * anyone, and the instruction for both is Open it.
     */
    case "DRAFT":
    case "APPROVED":
      return `${programme.name} isn't open for enrolment yet. Open it in Programmes ${tail}`
  }
}

/** The chosen programme, or null before one is chosen. */
export function chosenProgramme(
  picks: EnrolmentPicks,
  choices: PickChoices
): ProgrammePick | null {
  if (choices.programmeId === null) {
    return null
  }

  return (
    picks.programmes.find(
      (programme) => programme.id === choices.programmeId
    ) ?? null
  )
}

/**
 * Whether the Level select may be satisfied at all.
 *
 * ===================================================================
 * THE CANVAS DRAWS FOUR UNCONDITIONAL SELECTS AND THE SERVER DOES NOT
 * REQUIRE FOUR
 * ===================================================================
 * `complete()` requires a level only when the chosen programme has a ladder,
 * and its own comment says why: B157 §3 withdrew the claim that
 * `current_level_id` stays NOT NULL, so for a cohort programme
 * `derivedLevels()` is empty, the form hides Level and nothing is written.
 * Its words: "Demanding a level there would refuse a repair with a sentence
 * naming a field that has no options — a refusal the registrar could not
 * satisfy."
 *
 * So this is not a visual improvisation over the canvas's four selects; it is
 * the only reading under which the panel can be submitted for a cohort
 * programme at all. The select stays drawn in its grid cell — removing it
 * would reflow the two-column grid the canvas fixes — and reads as having no
 * options, which is what it has.
 *
 * NULL PROGRAMME IS NOT "NO LEVEL NEEDED". Before a programme is chosen the
 * answer is unknown, and treating unknown as not-needed would let the button
 * submit with three picks and take the server's refusal instead of the
 * canvas's own sentence. Unknown is reported as needed, and the missing
 * programme is what the sentence names first.
 */
export function levelNeeded(
  picks: EnrolmentPicks,
  choices: PickChoices
): boolean {
  const programme = chosenProgramme(picks, choices)

  return programme === null || programme.levels.length > 0
}

/** The level options the chosen programme offers, empty before one is chosen. */
export function levelOptions(
  picks: EnrolmentPicks,
  choices: PickChoices
): ReadonlyArray<LevelPick> {
  return chosenProgramme(picks, choices)?.levels ?? []
}

/**
 * Choosing a different programme drops a level from the old one's ladder.
 *
 * A LEVEL ID FROM ANOTHER PROGRAMME'S LADDER IS NOT A HARMLESS LEFTOVER —
 * `createWith()`'s own comment calls it out: it "would say they were" at a
 * level they are not enrolled at. The server defends itself by writing null
 * where the programme has no ladder, but it does NOT check that a sent level
 * belongs to the sent programme, so a stale id from a previous selection
 * would be written verbatim.
 */
export function afterProgrammeChange(
  picks: EnrolmentPicks,
  choices: PickChoices,
  programmeId: number | null
): PickChoices {
  const next = { ...choices, programmeId }
  const stillOffered = levelOptions(picks, next).some(
    (level) => level.id === choices.levelId
  )

  return stillOffered ? next : { ...next, levelId: null }
}

/* --- The refusal sentences ----------------------------------------------- */

/**
 * The canvas's own names for the picks, in the order it lists them (`:669`).
 *
 * THE SAME NAMES THE SERVER SENDS. `SubmissionEnrolment::PICKS` holds
 * `programme`, `level`, `entry mode`, `mode of study` and `gender`, and
 * `names()` returns them in that order — so a locally composed sentence and a
 * server-composed one read identically for the same set of gaps. They are
 * duplicated here only because the pre-submit check has no server answer to
 * compose from yet; `picksMissingSentence()` below takes either source.
 */
const PICK_NAMES: Readonly<Record<PickKey, string>> = {
  programme: "programme",
  level: "level",
  entry: "entry mode",
  mode: "mode of study",
  /*
   * "student's gender", NOT "gender" — B168 §5, and the canvas composes it
   * that way at `:673`. The possessive is what stops the sentence reading as
   * a question about the registrar: "Choose the student's gender."
   *
   * The SERVER sends this name too (`SubmissionEnrolment::PICKS`), so the two
   * must agree or a locally composed sentence and a server-composed one read
   * differently for the same gap.
   */
  gender: "student's gender",
}

/**
 * Which picks are still unchosen, in the drawn order.
 *
 * THE LEVEL IS SKIPPED WHERE IT CANNOT BE SATISFIED, which is the same
 * condition `complete()` applies. Naming it for a cohort programme would
 * produce "Choose the level." over a select with no options.
 */
export function missingPicks(
  picks: EnrolmentPicks,
  choices: PickChoices
): ReadonlyArray<string> {
  const chosen: Readonly<Record<PickKey, boolean>> = {
    programme: choices.programmeId !== null,
    level: choices.levelId !== null || !levelNeeded(picks, choices),
    entry: choices.entry.trim() !== "",
    mode: choices.mode.trim() !== "",
    /*
     * SATISFIED WHEN THE SERVER DID NOT ASK, which is the same shape the
     * level uses: a pick that is not needed is not missing. `genderNeeded`
     * false is the ordinary case, and naming gender then would demand a
     * select the panel does not draw — the dead end §5 exists to close.
     */
    gender: !picks.genderNeeded || choices.gender.trim() !== "",
  }

  return PICK_ORDER.filter((key) => !chosen[key]).map((key) => PICK_NAMES[key])
}

/**
 * `:669`'s sentence: `"Choose the " + miss.join(", ") + "."`
 *
 * A COMMA LIST AND NOT AN "AND" LIST — the canvas joins on ", " and the drawn
 * example in `SubmissionEnrolment`'s own docblock is "Choose the programme,
 * level." Lifted as drawn; an Oxford "and" would be an editorial decision.
 *
 * Empty in, empty out, so a caller cannot draw a bare "Choose the ." from a
 * payload that named nothing.
 */
export function picksMissingSentence(
  names: ReadonlyArray<string>
): string | null {
  return names.length === 0 ? null : `Choose the ${names.join(", ")}.`
}

/** The `fields` operand, if the refusal carried a usable one. */
function fieldsFrom(error: unknown): ReadonlyArray<string> | null {
  const context = errorEnvelope<Record<string, unknown>>(error) ?? {}
  const fields = context.fields

  if (!Array.isArray(fields)) {
    return null
  }

  const names = fields.filter(
    (field): field is string => typeof field === "string" && field.trim() !== ""
  )

  return names.length === 0 ? null : names
}

/** A string operand, or null when the payload did not carry a usable one. */
function operand(error: unknown, key: string): string | null {
  const context = errorEnvelope<Record<string, unknown>>(error) ?? {}
  const value = context[key]

  return typeof value === "string" && value.trim() !== "" ? value : null
}

/**
 * The sentence a repair refusal earns.
 *
 * ===================================================================
 * B157 §7 FIXES THREE OF THESE EXACTLY, AND THEY ARE NOT PARAPHRASED
 * ===================================================================
 * Under "Complete enrolment refusals" it gives:
 *   - not COMPLETE: "This registration isn't complete yet — its fees aren't
 *     settled."
 *   - no account: "This registration has no account yet. Try again in a
 *     minute."
 *   - student exists: "{name} already has a student record."
 * The em dash, the contractions and the two sentences of the second are the
 * ruling's. `ENROLMENT_MATRIC_TAKEN`'s is the canvas's `dupErr` (`:665`).
 *
 * AN UNKNOWN CODE FALLS BACK rather than reaching for the server's `message`,
 * which B144 §A5(b) requires: "Server `message` never reaches a registrar,
 * including untyped framework 422s." So does a typed code whose operand is
 * missing — a line reading " already has a student record." is worse than the
 * generic one, and a missing operand means the payload is not the one these
 * sentences were written against. `refusal-copy.ts` makes the same call for
 * the same reason.
 *
 * THREE CODES ARE DELIBERATELY ABSENT. `ENROLMENT_GO_LIVE_TEST`,
 * `ENROLMENT_NO_MATRIC` and `ENROLMENT_NOTHING_TO_LINK` are undrawn —
 * `RegistrationFormRefusal` says so of each — and they are unreachable from
 * this panel by construction, because `repairPanelShown()` draws it only for
 * `PROGRAMME_NEEDED`. Adding invented sentences for them would be three
 * editorial decisions to cover three presses nobody can make.
 */
export function enrolmentRefusalSentence(error: unknown): string {
  const code = errorCode(error)

  const said = ((): string | null => {
    switch (code) {
      case "ENROLMENT_PICKS_MISSING": {
        const fields = fieldsFrom(error)

        return fields === null ? null : picksMissingSentence(fields)
      }

      case "ENROLMENT_NOT_COMPLETE":
        return "This registration isn't complete yet — its fees aren't settled."

      case "ENROLMENT_NO_ACCOUNT":
        return "This registration has no account yet. Try again in a minute."

      case "ENROLMENT_STUDENT_EXISTS": {
        const name = operand(error, "name")

        return name === null ? null : `${name} already has a student record.`
      }

      case "ENROLMENT_MATRIC_TAKEN": {
        const name = operand(error, "name")

        /* The canvas's `dupErr` (`:665`), which sends the registrar to the
         * admission letter rather than offering a second student. */
        return name === null
          ? null
          : `That matric number belongs to ${name}. Check the admission ` +
              "letter, then correct the matric on this registration."
      }

      default:
        return null
    }
  })()

  return said ?? REFUSAL_FALLBACK
}
