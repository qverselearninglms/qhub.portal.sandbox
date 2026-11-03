import { dayYearWat } from "@/lib/datetime"
import { programmeCategoryLabel } from "@/modules/platform-programmes/components/programme-list"
import type { ProgrammeLogRow } from "@/modules/platform-programmes/types"

/**
 * The History card's sentences — `Programmes.dc.html:119` for the markup,
 * `:207` for the row, and `ProgrammeChangeLog` for the vocabulary.
 *
 * ===================================================================
 * THIRTEEN KEYS, SIXTEEN SENTENCES, AND ONE DELIBERATE BLANK
 * ===================================================================
 * The server serves an action key and the values that moved; the sentence is
 * drawn here. `PROGRAM_STATUS_CHANGED` carries five of the sixteen on its
 * own, told apart by which status the programme moved FROM and TO — which is
 * why this reads both and not just the destination.
 *
 * `PROGRAMME_FIELD_CHANGED` has NO sentence, on purpose. The canvas logs four
 * field edits and silently drops the rest — a rename, a department move, a
 * mode or a capacity change pass no log entry at all. An audit trail that did
 * the same would answer "nobody changed anything" about a rename, so the
 * server writes the row anyway under that key. The card has eight slots and
 * no template for it, and does not draw it. The trail is the record; this card
 * is one view of it.
 *
 * ENTRIES 15 AND 16 HAVE TEMPLATES HERE AND NO ROWS YET. B162 §2 rules a
 * levels change school-staff only, and no school-staff path to a programme's
 * levels exists — `ProgrammeChangeLog`'s own header walks through why. They
 * are drawn anyway, and that is NOT the mistake the default case below
 * declines to make for entries 11-14: the objection there is to inventing a
 * label name, and `ProgrammeChangeLog::LEVEL_NAMES_LABEL` pins this one in
 * the same commit as this template. The test asserts the literal, since a
 * TypeScript file cannot import a PHP constant.
 */

/**
 * Re-exported so this file stays the one place a reader looks for the History
 * card. The declaration moved to `types/` when the service needed to name it
 * too — a service importing a type out of a component folder is the layering
 * backwards.
 *
 * `labels` is the snapshot the sentence is drawn FROM, taken AFTER the save
 * (`ProgramController:182-189`), so those are the NEW values. It is null for
 * every row written before the slice that added it, and for any row the audit
 * service's retry had to strip — hence a fallback on every slot that uses it.
 */
export type { ProgrammeLogRow } from "@/modules/platform-programmes/types"

export type ProgrammeLogLine = {
  id: number
  /** `x.t` (`:119`). */
  sentence: string
  /** `x.s` (`:207`) — "A. Rivera · 20 Oct 2026". */
  meta: string
}

const text = (source: Record<string, unknown> | null, key: string): string => {
  const value = source?.[key]

  return typeof value === "string" ? value.trim() : ""
}

/**
 * A label that carries a LIST of names — entry 15's ladder.
 *
 * EVERY NON-STRING IS DROPPED AND A BLANK NAME WITH IT, because the sentence
 * is a joined list and one bad element would print "ND1 ·  · ND2" or, worse,
 * "ND1 · [object Object]". `labels` is JSON off the wire, so the element type
 * is not guaranteed by anything this file can see.
 */
const names = (
  source: Record<string, unknown> | null,
  key: string
): string[] => {
  const value = source?.[key]

  if (!Array.isArray(value)) {
    return []
  }

  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter((item) => item !== "")
}

/**
 * The five status sentences (`:192-195`).
 *
 * TOLD APART BY THE EDGE, NOT THE DESTINATION. "Opened for enrolment" and
 * "Enrolment reopened" both land on OPEN and are different events — the first
 * is a programme going live, the second is one coming back. Reading only `to`
 * would print the same sentence for both, and the one it printed would be
 * wrong half the time.
 */
function statusSentence(row: ProgrammeLogRow): string | null {
  const to = text(row.newValues, "status")
  const from = text(row.oldValues, "status")

  if (to === "APPROVED") {
    return "Approved"
  }

  if (to === "DRAFT") {
    return "Returned to draft"
  }

  /*
   * CLOSED IS NOW A TWO-EDGE DESTINATION TOO, so this arm has to read `from`.
   *
   * B107 ruling 11 adds "Restore to closed" (ARCHIVED → CLOSED) beside the
   * ordinary close (OPEN → CLOSED). Without the guard a restore printed
   * "Enrolment closed" — a restore from the archive reported as somebody
   * closing enrolment, indistinguishable from the real close row above it.
   *
   * That is exactly the mis-attribution the OPEN arm below already guards
   * against ("Opened for enrolment" vs "Enrolment reopened"), and B107 is what
   * made CLOSED the second case. Found by an adversarial pass, not by me.
   */
  if (to === "CLOSED" && from !== "ARCHIVED") {
    return "Enrolment closed"
  }

  if (to === "OPEN") {
    if (from === "CLOSED") {
      return "Enrolment reopened"
    }

    /* The session is the one it opened FOR; absent on a row with no labels. */
    return `Opened for enrolment ${text(row.labels, "intakeSessionName")}`.trim()
  }

  /*
   * ===================================================================
   * THE TWO ARCHIVE EDGES, NOW WORDED
   * ===================================================================
   * These arms returned NULL and said so at length: B107 ruling 11 added
   * ARCHIVED and the Restore verb and gave the History card no wording for
   * either, so an archive and a restore were absent from the card rather than
   * mislabelled on it.
   *
   * B108's canvas draws both — `setStatus("ARCHIVED", "Archived")` and
   * `setStatus("CLOSED", "Restored from archive")` — so the vocabulary now
   * exists and the silence is over. The sentences come from the canvas's own
   * log calls, not from the ruling's prose, which is silent on the History
   * card.
   *
   * THE RESTORE ARM STILL HAS TO READ `from`, and must stay BELOW the
   * ordinary-close arm above: ARCHIVED → CLOSED and OPEN → CLOSED share a
   * target, and keying on `to` alone is what once printed "Enrolment closed"
   * over a restore.
   */
  if (to === "ARCHIVED") {
    return "Archived"
  }

  if (to === "CLOSED" && from === "ARCHIVED") {
    return "Restored from archive"
  }

  return null
}

/** The drawn sentence, or null when this action has no template. */
export function programmeLogSentence(row: ProgrammeLogRow): string | null {
  switch (row.action) {
    case "PROGRAMME_CREATED":
      return "Created"

    case "PROGRAM_STATUS_CHANGED":
      return statusSentence(row)

    case "PROGRAMME_TYPE_CHANGED": {
      /*
       * `labels.typeLabel` first — it is the post-save snapshot, and already
       * a label. The fallback maps the raw key, so a pre-slice row still
       * reads "Type → Degree" rather than "Type → DEGREE".
       */
      const label =
        text(row.labels, "typeLabel") ||
        programmeCategoryLabel(text(row.newValues, "program_category"))

      return label === "" ? null : `Type → ${label}`
    }

    case "PROGRAMME_DURATION_CHANGED": {
      const years = row.newValues?.duration_years

      return typeof years === "number" ? `Duration → ${years} years` : null
    }

    case "PROGRAMME_COORDINATOR_CHANGED": {
      /*
       * "→ none" WHEN CLEARED, which is a real edit and not an absence of one.
       * `coordinatorName` is null both for "not assigned" and for an id whose
       * account is gone; after a clear the snapshot says null, which is what
       * this draws. The id in `newValues` disambiguates: null id means it was
       * really cleared.
       */
      const name = text(row.labels, "coordinatorName")

      return `Coordinator → ${name === "" ? "none" : name}`
    }

    /*
     * B162 §2's two, in the card's own "{field} → {value}" register.
     *
     * THE JOINER IS " · ", which is the canvas's (`:305`,
     * `"Levels → " + a.join(" · ")`) and the same separator the meta line and
     * the status note use.
     */
    case "PROGRAMME_LEVELS_NAMED": {
      const ladder = names(row.labels, "levelNames")

      /*
       * NULL ON AN EMPTY LADDER rather than a bare "Levels → ". A row whose
       * labels the audit service's retry had to strip would otherwise draw a
       * sentence with nothing on the right of the arrow — and the same fallback
       * is on every other slot that reads `labels`.
       */
      return ladder.length === 0 ? null : `Levels → ${ladder.join(" · ")}`
    }

    /*
     * NO VALUE TO READ, which is why §2 gives it its own sentence: "It reads
     * differently from a naming because nothing is named."
     */
    case "PROGRAMME_LEVELS_RESET":
      return "Levels reset to default"

    default:
      /*
       * ===================================================================
       * FIVE DEFINED KEYS HAVE NO TEMPLATE HERE, AND THAT IS NOT AN OMISSION
       * ===================================================================
       * PROGRAMME_FACULTY_CHANGED, PROGRAMME_COURSE_ADDED,
       * PROGRAMME_COURSE_REMOVED, PROGRAMME_COURSE_LECTURER_ASSIGNED and
       * PROGRAMME_COURSE_LECTURER_UNASSIGNED are all declared in
       * `ProgrammeChangeLog` and all documented there as "nothing emits this
       * yet" — the faculty one permanently, since ruling Q4 keeps faculty
       * derived through `department->faculty` and a programme has no faculty
       * field to move; the other four until S8.11b's and S8.12's writers land.
       *
       * Their sentences ARE drawn in the canvas ("Added {code}", "{lecturer}
       * assigned to {code}"). What does not exist is the data to fill them:
       * `snapshot()` carries exactly `programmeName`, `coordinatorName`,
       * `intakeSessionName` and `typeLabel`, and no `courseCode` or
       * `lecturerName`. Writing templates against invented label names would
       * ship logic that cannot match the rows when they do start arriving, and
       * would fail silently — a row with no match prints nothing either way.
       *
       * So they fall through here on purpose. When the writers land, the real
       * label names are knowable and the four templates are a small, testable
       * addition against rows that actually exist.
       *
       * PROGRAMME_FIELD_CHANGED falls through for the different reason in the
       * file docblock: it is written deliberately and deliberately not drawn.
       * PROGRAM_DELETED falls through because a deleted programme has no
       * History card to read.
       */
      return null
  }
}

/**
 * `x.s` (`:207`) — "A. Rivera · 20 Oct 2026".
 *
 * EITHER HALF CAN BE ABSENT. `byName` is null when the actor's account is
 * gone, and `at` is null on a row with no timestamp; the same empty-segment
 * filter the sub-line and the status note use keeps a doubled separator off
 * the screen.
 */
export function programmeLogMeta(row: ProgrammeLogRow): string {
  return [row.byName ?? "", row.at === null ? "" : dayYearWat(row.at)]
    .map((part) => part.trim())
    .filter((part) => part !== "")
    .join(" · ")
}

/**
 * The eight drawn rows, newest first, untemplated actions omitted.
 *
 * THE SERVER ALREADY ORDERS AND CAPS (`orderByDesc('id')`, limit 8), so this
 * does not re-sort — a second sort here would be a second opinion on the
 * trail's order, and `id` is the only total order the rows have. The cap is
 * applied again because dropping untemplated rows happens AFTER the fetch:
 * eight rows in can be fewer than eight drawn, which is the documented
 * consequence of `PROGRAMME_FIELD_CHANGED` having no sentence.
 */
export function programmeLogLines(rows: ProgrammeLogRow[]): ProgrammeLogLine[] {
  return rows
    .map((row) => ({ row, sentence: programmeLogSentence(row) }))
    .filter(
      (drawn): drawn is { row: ProgrammeLogRow; sentence: string } =>
        drawn.sentence !== null
    )
    .slice(0, 8)
    .map(({ row, sentence }) => ({
      id: row.id,
      sentence,
      meta: programmeLogMeta(row),
    }))
}
