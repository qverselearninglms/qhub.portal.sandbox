import { errorCode, errorEnvelope } from "@/lib/api-error"

import type { RegistrationDraft, RegistrationStep } from "../types"

import { FIELD_TYPE_LABELS } from "./field-palette"
import { lockedFieldName } from "./locked-fields"
import { BEFORE_PUBLISHING } from "./publish-tab"

/**
 * WHAT THE BUILDER SAYS WHEN A CHANGE DOES NOT SAVE — B110.
 *
 * ===================================================================
 * THE SERVER SENDS A CODE AND OPERANDS; THE SENTENCES ARE HERE
 * ===================================================================
 * `RegistrationFormRefusal` says so in its own docblock: "NO USER-VISIBLE
 * SENTENCE IS COMPOSED HERE. Every refusal the registrar reads is drawn in
 * the canvas; this carries the code and the operands." Its envelope is
 * `{ error: { code, …operands } }` with no top-level `message`, and that is
 * deliberate — which is why this file exists and why an unknown code falls
 * back to one generic line rather than to the server's words.
 *
 * ===================================================================
 * THREE OF B110's CODE NAMES ARE NOT THE SERVER'S, AND TWO OF ITS ROWS
 * DESCRIBE WRITES THAT DO NOT EXIST
 * ===================================================================
 * B110 marked its last three inspector rows ⚠ verify, and the check was
 * worth making:
 *
 *  - `LOCKED_FIELD_CANNOT_BE_DELETED` is `LOCKED_FIELD_CANNOT_BE_REMOVED`.
 *    A rekey only: B110's sentence already says "removed".
 *  - `LOCKED_FIELD_TYPE_FIXED` has nothing to refuse. `type` is not a key on
 *    `PATCH /draft/fields/{field}` at all (`fieldRules()`), so no write can
 *    change a field's answer type, locked or otherwise.
 *  - `FIELD_LABEL_REQUIRED` is the wrong LAYER, not just the wrong name. The
 *    label rule is `['sometimes', 'nullable', …]` with a comment saying why:
 *    "a 422 here would refuse the keystroke the design accepts". An empty
 *    question is a publish BLOCK — the checklist's `FIELD_HAS_NO_QUESTION`,
 *    which already has its own drawn line — and never an inline refusal.
 *
 * ===================================================================
 * {label} IS THE FIELD'S OWN QUESTION, NOT THE SEEDED DEFAULT
 * ===================================================================
 * Each of these refusals carries `fieldId`, and a locked field can be
 * renamed — the inspector's own note says "It can be renamed and moved, not
 * removed or made optional." So the label is read off the draft, and a
 * canned default would name the field something the registrar no longer sees
 * on screen. The seeded labels are the right source only where there is no
 * row to read: `LOCKED_FIELD_MISSING`, which is the checklist's and not
 * this file's.
 */

/**
 * WHAT ANYTHING UNWORDED SAYS — B144 §A5(a), and §B7 on the contraction.
 *
 * ONE SENTENCE, NO SECOND LINE. §A5 collapses the builder's eleven
 * engineer-authored failure titles — "That step was not saved.", "That logo
 * was not saved.", "Those fields were not reordered.", "That form was not
 * published." and the rest — into this one, and §A5(b) forbids the server's
 * own `message` from being shown under it, untyped framework 422s included.
 * A typed refusal still earns its drawn sentence; only the unworded lands
 * here.
 *
 * §B7 WITHDREW B110's "did not" in as many words, for the reason that the
 * estate uses contractions. The sentence carries §A5's "Try again." because
 * §A5 is the ruling for this screen; §B7's shorter form is the fee-collection
 * surface's, where it already ships.
 *
 * IT IS THE INLINE FALLBACK TOO. The inspector renders `refusalSentence`
 * under the field rather than as a toast, and a second catch-all on the same
 * screen is the drift §A5 exists to remove.
 */
export const REFUSAL_FALLBACK = "That change didn't save. Try again."

/**
 * The sentence for a min/max pair that can never be satisfied (B110 §2).
 *
 * IT IS NOT A REFUSAL. The write succeeds — "a half-typed pair is a normal
 * state" — so this is drawn under the pair while the publish checklist's own
 * `FIELD_RANGE_INVERTED` is what actually blocks. All three of B110 §2's
 * layers are shipped now: this note, that block, and the submit validator
 * reading an inverted pair as unbounded so no student is punished for a
 * registrar's mistake.
 */
export const RANGE_INVERTED =
  "The minimum is above the maximum, so no answer can pass."

/** The two step-strip refusals, which are toasts rather than inline. */
const STEP_SENTENCES: Record<string, string> = {
  LAST_STEP_CANNOT_BE_REMOVED: "A form needs at least one step.",
}

/**
 * Whether a min/max pair is inverted (B110 §2's "when it applies").
 *
 * BOTH BOUNDS SET AND THE MAXIMUM ABOVE ZERO. A maximum of 0 is the cleared
 * box — `boundToSend` sends null for it and the snapshot reads null back —
 * so treating it as a real ceiling would call every half-typed pair invalid.
 */
export function rangeInverted(
  min: string | number | null | undefined,
  max: string | number | null | undefined
): boolean {
  /*
   * ONE EXPRESSION, AND THREE GUARDS THAT CAME OUT OF IT. Empty, absent and
   * half-typed bounds were each tested for first; every one of those tests
   * was unreachable, and removing any of them failed no test — not a gap in
   * the tests but three branches the expression already answers:
   *
   *   Number("") and Number(null) are 0, so a cleared or absent bound fails
   *   `hi > 0` as a maximum and `0 > hi` as a minimum;
   *   Number(undefined) and Number("-") are NaN, and every comparison with
   *   NaN is false.
   *
   * Those are language guarantees rather than an ordering that happens to
   * agree, which is why the lines went rather than staying as a comment
   * claiming to do work.
   */
  return Number(max) > 0 && Number(min) > Number(max)
}

/**
 * The five attribute refusals, which arrive as Laravel validation and not as
 * a typed code (B110 §1, "Attribute refusals").
 *
 * KEYED ON THE VALIDATION KEY, because that is all a 422 carries. The two
 * `accept` entries are a prefix pair: `accept` alone is the `min:1` rule —
 * the emptied list — while `accept.0` is one entry failing `Rule::in`, and
 * Laravel keys them exactly that way.
 */
const ATTRIBUTE_SENTENCES: { key: string; said: string }[] = [
  { key: "accept.", said: "Files can be PDF, JPG, PNG or DOCX." },
  { key: "accept", said: "Allow at least one file type." },
  { key: "maxMB", said: "Choose 1, 2, 5 or 10 MB." },
  { key: "minLength", said: "Use a number from 0 to 65,535." },
  { key: "maxLength", said: "Use a number from 0 to 65,535." },
  { key: "min", said: "That number is too long — use 40 digits or fewer." },
  { key: "max", said: "That number is too long — use 40 digits or fewer." },
]

/** The `errors` bag of a 422, when the failure carried one. */
function validationKeys(error: unknown): string[] {
  const errors = (error as { data?: { errors?: unknown } } | null)?.data?.errors

  return typeof errors === "object" && errors !== null
    ? Object.keys(errors as Record<string, unknown>)
    : []
}

/**
 * The sentence a validation 422 earns, or null when it is not one of the five.
 *
 * THE LONGEST MATCHING PREFIX WINS, so the order of the table above decides
 * nothing. An earlier version marked each entry exact or prefix, and the flag
 * survived every mutation of it: the table happened to list the longer keys
 * first, so plain prefix matching already gave the same answer for all seven.
 * That was an ordering that agreed rather than a rule, and a key added in the
 * wrong place would have broken it silently — `min` listed above `minLength`
 * sends "that number is too long" for a length bound.
 *
 * Longest-prefix is the rule the two real collisions need: `accept.0` takes
 * `accept.`'s sentence over `accept`'s, and `minLength` takes its own over
 * `min`'s, wherever they sit in the table.
 *
 * DELETING THE SORT SURVIVES MUTATION AND REVERSING IT DOES NOT — eight
 * tests fail on shortest-first, none on no sort at all. That is not a reason
 * to drop the line: it is the measurement of what the line buys. The table
 * as written happens to agree with longest-first, so the sort changes no
 * answer TODAY; it is what stops a sentence added in the wrong place from
 * changing one tomorrow, and a test cannot be written against a table entry
 * that does not exist yet.
 */
export function attributeSentence(error: unknown): string | null {
  const keys = validationKeys(error)

  const matches = ATTRIBUTE_SENTENCES.filter((entry) =>
    keys.some((key) => key.startsWith(entry.key))
  ).sort((a, b) => b.key.length - a.key.length)

  return matches[0]?.said ?? null
}

/**
 * The question a field asks, read off the steps by id.
 *
 * TAKES THE STEPS AND NOT THE DRAFT because the step strip has only the
 * steps, and the two sentences it draws need nothing else. The inspector's
 * sentences DO need the draft — three of them name the school — so that is
 * the one function that asks for the whole thing.
 */
function labelOf(
  steps: RegistrationStep[],
  id: unknown,
  consent?: RegistrationDraft["consent"]
): string {
  if (typeof id !== "number") {
    return ""
  }

  const found = steps
    .flatMap((step) => step.fields)
    .find((field) => field.id === id)

  if (found !== undefined) {
    return found.label
  }

  /*
   * THE CONSENT BOX IS NAMED, NOT QUOTED (B111 §3, which names B110 §1 as
   * one of the three places the short name belongs — this is the one that
   * was missed).
   *
   * ITS `label` IS THE WHOLE AGREEMENT: "I confirm the information I've
   * given is true. I understand a false statement can cancel my
   * registration, and that submitting raises the fees shown." Returning it
   * put that paragraph in front of a registrar who had only tried to make
   * the box optional, followed by "is required on every KASU form, so it
   * can't be made optional."
   *
   * EVERY OTHER FIELD STILL USES ITS OWN LABEL, which is B110 §1's point: a
   * locked field can be renamed, and a canned name would report a question
   * the registrar no longer sees. Consent is the exception because its
   * label is a text to tick rather than a name — the same exception
   * `LOCKED_FIELD_NAMES` already makes for it.
   */
  return consent?.id === id ? (lockedFieldName("consent") ?? consent.label) : ""
}

/**
 * The sentence an inspector refusal earns.
 *
 * Returns the fallback rather than a half-composed sentence when an operand
 * it needs is missing — a line reading " is required on every form" is worse
 * than the generic one, and a missing operand means the payload is not the
 * one these sentences were written against.
 */
export function refusalSentence(
  error: unknown,
  draft: RegistrationDraft | undefined
): string {
  const code = errorCode(error)
  const context = errorEnvelope<Record<string, unknown>>(error) ?? {}
  const short = draft?.short ?? ""
  const named = (id: unknown) => labelOf(draft?.steps ?? [], id, draft?.consent)

  const said = ((): string | null => {
    switch (code) {
      case "LOCKED_FIELD_CANNOT_BE_OPTIONAL": {
        const label = named(context.fieldId)

        return label === "" || short === ""
          ? null
          : `${label} is required on every ${short} form, so it can't be made optional.`
      }

      case "LOCKED_FIELD_CANNOT_BE_CONDITIONAL": {
        const label = named(context.fieldId)

        return label === ""
          ? null
          : `${label} is asked of every student, so it can't depend on another answer.`
      }

      case "LOCKED_FIELD_CANNOT_BE_REMOVED": {
        const label = named(context.fieldId)

        /* B110 words this one WITHOUT the school's short name, where the
         * optional refusal has it. Lifted as drawn. */
        return label === ""
          ? null
          : `${label} is required on every form, so it can't be removed.`
      }

      /*
       * B219 §28 — THE PUBLISH REFUSAL, which until now landed on the
       * module's generic line because `PublishTab` never read the code.
       *
       * THE COUNT COMES OFF THE ENVELOPE. `RegistrationFormPublisher` throws
       * with the blocking checklist attached (`['blocks' => …]`), so {n} is
       * the length of that array and not a number this side recomputes from
       * its own copy of the checklist — two counts of one thing is how the
       * toast comes to disagree with the list the reader is looking at.
       *
       * "Before publishing" IS THE DRAWN HEADING, already exported as
       * `BEFORE_PUBLISHING`, so the sentence points at a section the reader
       * can actually see rather than naming the items again.
       *
       * NULL WITHOUT A USABLE COUNT, which falls to the generic line. A
       * sentence reading "Fix the 0 items" would be worse than the fallback:
       * it would tell somebody to fix nothing while refusing their publish.
       */
      case "PUBLISH_BLOCKED": {
        const blocks = context.blocks

        if (!Array.isArray(blocks) || blocks.length === 0) return null

        return `This form can't be published yet. Fix the ${blocks.length} ${
          blocks.length === 1 ? "item" : "items"
        } under ${BEFORE_PUBLISHING}.`
      }

      case "PINNED_OPTIONS_NOT_EDITABLE":
        return short === ""
          ? null
          : `These options come from ${short}'s Fees & contract. Change them there.`

      case "ATTRIBUTE_NOT_ON_THIS_TYPE": {
        const type = typeof context.type === "string" ? context.type : ""
        const drawn = FIELD_TYPE_LABELS[type]

        /*
         * THE BUILDER'S OWN TYPE NAME, LOWER-CASED — B110 is explicit that
         * {type} is "the builder's own type label, lower-case: 'short
         * answer', 'dropdown'". The raw enum value ("textarea") is not a
         * name any registrar has seen, so a type the palette does not
         * describe falls back rather than printing it.
         */
        return drawn === undefined
          ? null
          : `A ${drawn.toLowerCase()} field doesn't have that setting.`
      }

      default:
        return null
    }
  })()

  return said ?? attributeSentence(error) ?? REFUSAL_FALLBACK
}

/**
 * The sentence a step-strip refusal earns — shown as a toast.
 *
 * `CONDITION_MUST_REFERENCE_EARLIER_FIELD` names the DEPENDENT field, which
 * is the envelope's `fieldId`; `sourceFieldId` is the answer it depends on
 * and is not in the sentence.
 */
export function stepRefusalSaid(
  error: unknown,
  steps: RegistrationStep[]
): string | null {
  const code = errorCode(error)
  const context = errorEnvelope<Record<string, unknown>>(error) ?? {}

  if (code === "CONDITION_MUST_REFERENCE_EARLIER_FIELD") {
    const label = labelOf(steps, context.fieldId)

    return label === ""
      ? null
      : `That order would put “${label}” before the answer it depends on, so the steps weren't moved.`
  }

  return (code === null ? undefined : STEP_SENTENCES[code]) ?? null
}

/** The same, with the generic line where there is no drawn sentence. */
export function stepRefusalSentence(
  error: unknown,
  steps: RegistrationStep[]
): string {
  return stepRefusalSaid(error, steps) ?? REFUSAL_FALLBACK
}
