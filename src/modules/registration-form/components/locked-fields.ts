/**
 * THE ELEVEN LOCKED FIELDS' NAMES, AND THE LINE THAT REPORTS A MISSING ONE —
 * S9A.4's last item, unblocked by B110 §4.
 *
 * ===================================================================
 * WHY THE CLIENT HOLDS THESE WHEN THE WIRE ALREADY CARRIES A LABEL
 * ===================================================================
 * Every field ON a form carries its own `label`, and that is what the
 * inspector's refusal sentences use — a locked field can be renamed, so a
 * canned name there would report a question the registrar no longer sees.
 *
 * `LOCKED_FIELD_MISSING` is the one case with no row to read. The checklist
 * computes it as `array_diff(LockedField::KEYS, $present)` and sends
 * `{ lockedField: <key> }` and nothing else, because there is no field to
 * take a label off. B110 §4 rules that the client supplies the name: "labels
 * are copy, and copy is drawn."
 *
 * ===================================================================
 * VERIFIED AGAINST THE SEED, NOT COPIED FROM THE RULING
 * ===================================================================
 * The names below are the canvas's `F(...)` labels (regform.js's
 * `defaultForm`), and the server seeds the identical strings in
 * `RegistrationFormDefaults` — checked key-for-key at the lift. That
 * agreement matters: a form that still has the field shows the seeded label,
 * and a form that lost it shows this one, so a divergence would rename a
 * field the moment it went missing.
 *
 * ===================================================================
 * WHEN THIS CAN FIRE AT ALL
 * ===================================================================
 * `RegistrationFormChecklist`'s own docblock says a locked field "cannot be
 * removed — no route deletes one and the eleven arrive with the form". True
 * today, and the block is still reachable two ways: a form created before a
 * key was ADDED to `LockedField::KEYS`, and a raw write. So the line is not
 * dead, just not reachable by pressing anything.
 *
 * THE "RESTORE" ACTION IS NOT HERE. B110 §3 attaches one to this line, and it
 * calls `POST /registration-forms/{form}/locked-fields/{key}/restore` — a
 * verb that does not exist yet (recorded in DEFERRED_BACKLOG.md). The
 * sentence ships without it; a button calling a 404 would be worse than no
 * button.
 */

/**
 * The name each locked key is reported by.
 *
 * THE CONSENT BOX HAS A SHORT NAME NOW (B111 §3), and it is the reason this
 * map exists in this shape. Its seeded "label" is the whole agreement — "I
 * confirm the information I've given is true. I understand a false statement
 * can cancel my registration, and that submitting raises the fees shown." —
 * which is the text a student ticks, not a name, so interpolating it into
 * B110 §4's sentence read "I confirm the information I've given is true. … is
 * missing — every KASU form must ask it." The key had no entry at all rather
 * than that, and the gap was escalated.
 *
 * §3 RULES A `short` PER LOCKED FIELD, of which the other ten are their own
 * label — so one map still serves, and this is it. The lower-case variant §3
 * also rules ("restore the consent box") belongs to B110 §3's restore action,
 * which has no endpoint to call; it is not written here because an unused
 * export is indistinguishable from dead code.
 */
export const LOCKED_FIELD_NAMES: Record<string, string> = {
  matric: "Matric number",
  jamb: "JAMB registration number",
  surname: "Surname",
  first: "First name",
  email: "Email address",
  phone: "Phone number",
  state: "State of origin",
  faculty: "Faculty",
  level: "Level",
  ptype: "Programme type",
  consent: "The consent box",
}

/**
 * The checklist line for a locked field the form no longer has (B110 §4).
 *
 * TWO SENTENCES, BOTH DRAWN. The named one when the key is in the map, and
 * the ruling's own unnamed one otherwise — which now covers only a key this
 * map has not caught up with, the consent box having been named by B111 §3.
 */
export function lockedFieldMissingLine(
  lockedField: unknown,
  short: string
): string | null {
  if (short === "") {
    /*
     * BOTH SENTENCES NEED THE SCHOOL, so there is no half-composed version
     * to fall back to. The caller shows its generic checklist line instead
     * of a line with a hole in it.
     */
    return null
  }

  const named = lockedFieldName(lockedField)

  return named === null
    ? `A required field is missing — every ${short} form must ask it.`
    : `${named} is missing — every ${short} form must ask it.`
}

/**
 * The name for a key, or null — the one place the map is read.
 *
 * `Object.hasOwn` AND NOT A BARE INDEX, which is not defensive noise. The
 * operand arrives as `unknown` out of a checklist entry's
 * `Record<string, unknown>` context, and a plain object literal answers
 * `LOCKED_FIELD_NAMES["toString"]` with a function off `Object.prototype` —
 * not undefined. A bare index would then treat that function as the field's
 * name and interpolate its source into the sentence.
 *
 * The typeof check below did NOT catch that — "toString" is a string — and a
 * bare index was what stood here first. Removing the typeof check fails no
 * test either, because `hasOwn` misses for a number or an undefined just as
 * surely. It is kept because it is load-bearing for the COMPILER rather than
 * at runtime: without it, `unknown` is neither a `PropertyKey` nor an index
 * type and the file does not build. A mutation that deletes it is a
 * non-compiling mutant — invalid, not a surviving one — and a test harness
 * that only runs vitest cannot tell those apart, because vitest transpiles
 * without typechecking.
 */
export function lockedFieldName(lockedField: unknown): string | null {
  if (typeof lockedField !== "string") {
    return null
  }

  return Object.hasOwn(LOCKED_FIELD_NAMES, lockedField)
    ? (LOCKED_FIELD_NAMES[lockedField] ?? null)
    : null
}

/**
 * Whether `POST /registration-forms/{form}/locked-fields/{key}/restore`
 * exists to be called.
 *
 * EXPORTED, AND FALSE, so the one place this is decided has a name and a
 * test. It was a local const first, which made the rest of the condition
 * below unreachable — the `&&` short-circuited and no mutation of the map
 * check could fail anything.
 */
export const LOCKED_FIELD_RESTORE_AVAILABLE = false

/**
 * Whether the line may offer B110 §3's "Restore {label}" action.
 *
 * TWO CONDITIONS, BOTH REAL. The verb has to exist, and the key has to be one
 * this map names — B110 §4 hides the action otherwise, because the action's
 * own label interpolates the name. Each is covered on its own, so when the
 * verb ships the second does not become untested by the first going true.
 */
export function canRestoreLockedField(lockedField: unknown): boolean {
  return LOCKED_FIELD_RESTORE_AVAILABLE && lockedFieldName(lockedField) !== null
}
