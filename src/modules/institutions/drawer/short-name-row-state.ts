/**
 * THE UNLOCKED SHORT-NAME ROW, AS A PURE FUNCTION
 * ===================================================================
 * Extracted from `ShortNameCard` so that every draft state can be asserted,
 * including the ones a static render cannot reach: `draft` lives in component
 * state, so a test that renders the card to a string only ever sees
 * `draft === null`. The case that most needed pinning — a CLEARED field must
 * not commit the derived name — is exactly one of those.
 *
 * WHY THE ARMING PREDICATE IS NOT `dirty`
 * ===================================================================
 * The canvas draws TWO actions in the unlocked row, not one: `snConfirm` under
 * `snSugg` (MI:2813), which commits the suggestion as-is, and `snSave` under
 * `snDirty` (MI:2814), which commits what was typed. The lift collapsed them
 * into a single button gated on `dirty` alone, so an operator who AGREED with
 * the suggestion could not act on it — the button stayed dead until a
 * character was deleted and retyped to the same string. The commonest case,
 * agreeing, was the one case the card refused.
 *
 * Two things made it dead rather than merely awkward. `dirty` is false with no
 * draft, AND `value` is "" whenever `short_name` is NULL — which is exactly
 * the unconfirmed case — so `valid` tested the empty string and failed too.
 * Hence `candidate`: the value the row is DISPLAYING, which is what a button
 * sitting beside it has to mean.
 *
 * `candidate` is not simply `derived`. A school can hold an unconfirmed
 * `short_name` — `platform:set-short-names` writes the column without stamping
 * `short_name_confirmed_at` (SetTenantShortNames.php:86) — and there the row
 * displays the STORED value, so confirming `derived` would silently change
 * what the operator is looking at.
 *
 * `suggesting` requires `draft === null`, so a CLEARED field is not
 * suggesting: it stays `dirty` with an empty candidate, keeps failing `valid`,
 * and still draws the shape error. Clearing the box cannot accidentally commit
 * the derived name.
 *
 * Outside the suggestion state nothing changed: `candidate` is `value.trim()`
 * and `armed` is the old `dirty && valid`.
 *
 * NOW WIDENED TO EVERY ROW — B208 ask 6 decided it.
 * ===================================================================
 * "A locked school that never confirmed a name has no drawn way out; that is
 * filed as `DESIGN_ASKS.md` §10 and is not decided here" stood here. §10 is
 * answered: the canvas is redrawn with a RESCUE row (University of Nairobi)
 * and a STOOD-DOWN row (Addis Ababa University), so `row` below picks between
 * four drawn states instead of the card testing `statementCount > 0` itself.
 *
 * THE CARD MUST NOT DERIVE THE STATE FROM THE COUNT ALONE, which is what it
 * did. `statementCount > 0` conflates the school whose lock binds with the
 * school whose lock stood down because its segment is unreachable — and those
 * are now opposite rows: one has no field at all, the other has the ordinary
 * field plus a warning. The API answers the difference as `lockApplies`
 * (`TenantShortNameService::describe()`), so the predicate is read, not
 * guessed.
 */

/** MI:8081's shape rule, and `TenantShortName::isValid()`'s. */
const SHAPE = /^[A-Z0-9]{2,20}$/

export type ShortNameRowInput = {
  shortName: string | null
  derived: string
  confirmed: boolean
  /** `null` means untouched; `""` means the operator cleared it. */
  draft: string | null
  /** How many issued statements already carry a name. */
  statementCount: number
  /**
   * Whether the lock actually binds — `describe()`'s own field.
   *
   * False WITH statements means the lock stood down: the segment those
   * statements carry is not a short name this school can be given, either
   * because it is not a valid one or because another school holds it.
   */
  lockApplies: boolean
  /** The segment the existing statements carry, which the rescue row offers. */
  inUse: string
}

/**
 * Which of the four drawn rows the card shows — B208 ask 6's table.
 *
 * `locked`     the lock binds and a name is confirmed: the name and the chip,
 *              no field (MI:2515).
 * `rescue`     the lock binds and NOTHING is confirmed: the in-use segment,
 *              a warn chip, and one button offering it (Nairobi).
 * `stood-down` statements exist but the lock does not bind: the ordinary
 *              field plus a warn line, and a typed confirmation (Addis Ababa).
 * `editable`   everything else — no statements, or a stood-down lock on a
 *              school that has since confirmed a name.
 */
export type ShortNameRow = "locked" | "rescue" | "stood-down" | "editable"

export type ShortNameRowState = {
  /** What the input shows. */
  showing: string
  /** MI:8083 `snSugg` — unconfirmed and untouched, so one press commits. */
  suggesting: boolean
  /** MI:8083 `snDirty`. */
  dirty: boolean
  /** The value a press would send. */
  candidate: string
  valid: boolean
  /** Whether the action may be pressed at all. */
  armed: boolean
  /** Which drawn row this is. */
  row: ShortNameRow
  /**
   * Whether committing needs the drawer's typed confirmation.
   *
   * Only the stood-down row: there the school's future references DIVERGE
   * from the ones it has already sent, which is the one case worth stopping an
   * operator over. The rescue row gets none — B208 Q6, "its references don't
   * diverge".
   */
  needsTypedConfirm: boolean
  /**
   * Whether the shape refusal may be drawn under the row.
   *
   * HERE RATHER THAN IN THE CARD because the card is rendered to a string in
   * its own suite, where `draft` is always null — so a card-level guard of
   * `row !== "rescue" && dirty && !valid` is unfalsifiable there, and a
   * mutation that drops the `row` half survives. The rows without a field
   * cannot show a refusal about a typed value, and a stale draft held in
   * component state across a refreshed read is exactly how that becomes
   * reachable in the running app.
   */
  showsShapeRefusal: boolean
}

export function shortNameRowState(input: ShortNameRowInput): ShortNameRowState {
  const stored = input.shortName ?? ""
  const value = input.draft ?? stored
  const showing = value || input.derived
  const dirty = input.draft !== null && input.draft.trim() !== stored
  const suggesting = !input.confirmed && input.draft === null
  const candidate = (suggesting ? showing : value).trim()
  const valid = SHAPE.test(candidate)

  /*
   * THE ORDER IS THE TABLE'S. `lockApplies` decides first, because a binding
   * lock removes the field whatever else is true; only then does `confirmed`
   * choose between the locked row and the rescue row. A stood-down lock is
   * the remaining case with statements behind it, and a school that has since
   * confirmed a name is back to the ordinary row — it has nothing left to be
   * rescued from.
   */
  const row: ShortNameRow = input.lockApplies
    ? input.confirmed
      ? "locked"
      : "rescue"
    : input.statementCount > 0 && !input.confirmed
      ? "stood-down"
      : "editable"

  return {
    showing,
    suggesting,
    dirty,
    candidate,
    valid,
    armed: (suggesting || dirty) && valid,
    row,
    needsTypedConfirm: row === "stood-down",
    /*
     * GATED ON A DRAFT EXISTING, NOT ON `dirty` — the canvas's own predicate
     * (`snErrOn: SN.draft != null && !!err`, MI:8098).
     *
     * `dirty` IS THE WRONG GATE AND THIS IS THE CASE THAT PROVES IT. An
     * unconfirmed school has `short_name` NULL, so `stored` is "", so clearing
     * the box gives `draft === ""` which EQUALS `stored` — not dirty. The
     * operator emptied the field and the card said nothing at all, while the
     * action beside it sat dead with no reason given. Caught by mounting the
     * card; the static suite cannot reach a draft.
     */
    showsShapeRefusal:
      (row === "editable" || row === "stood-down") &&
      input.draft !== null &&
      !valid,
  }
}
