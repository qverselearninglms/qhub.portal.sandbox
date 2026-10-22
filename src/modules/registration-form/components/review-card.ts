import type { RegistrationDraft, RegistrationField } from "../types"

/**
 * THE REVIEW & SUBMIT CARD — canvas `:120-129`.
 *
 * ===================================================================
 * WHY THIS EXISTS: THE ELEVENTH LOCKED FIELD WAS UNREACHABLE
 * ===================================================================
 * S9A.4 asks for eleven badges and the shipped screen drew ten. The consent
 * box is the eleventh, and it is the one field carried OUTSIDE `steps` — the
 * snapshot puts it on `draft.consent`, because its row has a null `step_id`.
 * So nothing in a step list can select it.
 *
 * The canvas reaches it from here, two ways the lift had dropped:
 *
 *  - the Review card draws a CLICKABLE consent row (`:124-127`), wired to
 *    `out.pickConsent = () => this.setState({ fsel: D.consent.id })` (`:462`);
 *  - the inspector column (`:132`) sits OUTSIDE both the `stepOn` and `revOn`
 *    branches, and `out.insOn = !!f` — so the panel draws whenever a field is
 *    selected, Review included.
 *
 * The lift did the opposite on both counts: it suppressed the inspector on
 * Review and replaced this whole card with one sentence. That sentence —
 * "Review & submit is composed from the steps above it." — appears nowhere in
 * the bundle. It was invented copy, which is the second time in this card:
 * its own code comment describes replacing an earlier invented sentence
 * ("This step's fields are not built yet.") and then put another one there.
 * Both are gone now; what follows is the canvas's.
 */

/** The card's heading, which is also the strip row's title. */
export const REVIEW_HEADING = "Review & submit"

/** The chip on the consent row. */
export const CONSENT_CHIP = "Consent"

/**
 * What the card says it will contain, with the school's short name in it
 * (canvas `:123`, verbatim).
 *
 * IT DESCRIBES THE STUDENT'S REVIEW STEP, not this screen — the fees quoted
 * on submit and the grouped answers are 9B's renderer. Drawing the sentence
 * needs no API: `short` is on the draft, and the rest is a promise about the
 * published form.
 *
 * Returns null without the school rather than a sentence with a gap in it.
 */
export function reviewDescription(
  draft: RegistrationDraft | undefined
): string | null {
  const short = draft?.short ?? ""

  if (short === "") {
    return null
  }

  return (
    "Built for you, always the last step: every answer grouped by step with " +
    "Edit links, the fees this student is billed on submit (worked out from " +
    `${short}'s published contract and their state of origin, faculty, level ` +
    "and programme type), the later fees for information, and the consent " +
    "below."
  )
}

/**
 * The consent row, or null on a form that has no consent field.
 *
 * NULL IS A REAL STATE: `consentField()` returns the row only if one exists,
 * and the snapshot sends `consent: null` otherwise — which is also the state
 * the checklist reports as a missing locked field.
 */
export type ConsentRow = {
  id: number
  label: string
  /** Whether the inspector is currently open on it. */
  selected: boolean
}

export function consentRow(
  draft: RegistrationDraft | undefined,
  fieldId: number | null
): ConsentRow | null {
  const consent = draft?.consent

  if (consent === null || consent === undefined) {
    return null
  }

  return {
    id: consent.id,
    label: consent.label,
    selected: consent.id === fieldId,
  }
}

/**
 * The field the inspector is open on, looked up across the steps AND the
 * consent box.
 *
 * THE CONSENT LOOKUP IS THE WHOLE POINT. The screen resolved the selection
 * out of the chosen step's fields alone, so `fieldId` could hold the consent
 * id — the Review card sets it — and find nothing.
 *
 * SEARCHED ACROSS EVERY STEP, not just the selected one: pressing the consent
 * row leaves the strip on Review, and a later press on a step row must not
 * have to re-find a field the strip already moved away from.
 */
export function selectedField(
  draft: RegistrationDraft | undefined,
  fieldId: number | null
): RegistrationField | undefined {
  /*
   * A SHORT-CIRCUIT, NOT A CORRECTNESS GUARD, and worth saying so because
   * removing it changes no answer: nothing has a null id, so the search below
   * would miss anyway. It is here to avoid flattening every step's fields on
   * every render while the panel is empty, which is the screen's opening
   * state.
   */
  if (fieldId === null) {
    return undefined
  }

  const inStep = (draft?.steps ?? [])
    .flatMap((step) => step.fields)
    .find((field) => field.id === fieldId)

  if (inStep !== undefined) {
    return inStep
  }

  return draft?.consent?.id === fieldId ? draft.consent : undefined
}
