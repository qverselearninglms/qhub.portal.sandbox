import { errorEnvelope } from "@/lib/api-error"
import {
  learnModuleNotice,
  type LearnModuleNotice,
} from "@/modules/learn/data/moduleGate"

/**
 * The three ways the API refuses a request to a module that is not open, and
 * the one card the student app draws for all of them.
 *
 * B81 #5, already implemented server-side (`EnsureFeatureEnabled`): a request
 * to a route whose module is off answers 403 with
 *
 *   { "error": { "code": "FEATURE_DISABLED", "feature": "accommodation",
 *                "label": "Accommodation & hostels", "requires": [],
 *                "message": "Accommodation & hostels isn't enabled for
 *                            University of Lagos." } }
 *
 * and two siblings on the same shape: FEATURE_DEPENDENCY_OFF, whose `requires`
 * names the flags that are off and whose message is a dependency sentence
 * ("Accommodation & hostels needs Fee payments on first."), and
 * FEATURE_NOT_RELEASED ("Accommodation & hostels is on its way — it isn't
 * available yet."), which is the state accommodation is in TODAY: the module's
 * catalogue entry marks both surfaces pending, and the gate answers that code
 * ahead of the dependency check.
 *
 * THE CLIENT'S JOB IS RULED AND IT IS NARROW: "the server sends `message` and
 * clients render it verbatim (portal and student isn't-enabled states use it as
 * the heading); clients never compose their own." So the heading below is the
 * server's sentence, passed through untouched, and there is no code path here
 * that builds one.
 *
 * WHY THE BODY IS STILL THE CLIENT'S, and why it is the SHIPPED body rather
 * than a new one. The ruling makes `message` the heading; it does not supply a
 * second paragraph, and the student card is drawn with one (SA:1221-1226). The
 * drawn body is also where this surface's client-side action lives — "For a bed
 * this session, go to the Student Affairs hall office", the student-side
 * counterpart of the portal's support ticket, keyed on `feature` exactly as the
 * ruling describes. It is read from `learnModuleNotice` rather than retyped, so
 * the one copy of that sentence stays one copy.
 *
 * WHAT IS NOT SETTLED, AND IS REPORTED RATHER THAN DECIDED HERE. The shipped
 * card's own heading ("Accommodation isn't available here yet") and the first
 * sentence of its body ("{school} hasn't switched on hostel applications in
 * Qverse") both say what the server's `message` now says, so rendering all
 * three reads as the same fact three times. Which of the drawn strings the
 * server's sentence REPLACES is a question for Design — asked in the slice
 * report — and it is not answered by quietly deleting a drawn sentence here.
 * Nor is `learnModuleNotice` changed: it serves the Payments card too, and
 * correcting Accommodation's heading in it would move Payments' as well.
 *
 * NO BUTTON, FOR ANY OF THE THREE. The student card is drawn without one and a
 * student does not raise the ticket that switches a module on — which is also
 * what B82 #1 asks for FEATURE_NOT_RELEASED specifically ("the same
 * isn't-enabled card, without the support-ticket action"). On this surface that
 * costs nothing: there was never an action to suppress.
 */

/** The three codes that mean "this module is not open to you". */
export const FEATURE_REFUSAL_CODES = [
  "FEATURE_DISABLED",
  "FEATURE_DEPENDENCY_OFF",
  "FEATURE_NOT_RELEASED",
] as const

export type FeatureRefusalCode = (typeof FEATURE_REFUSAL_CODES)[number]

type FeatureEnvelope = {
  code?: unknown
  feature?: unknown
  label?: unknown
  requires?: unknown
  message?: unknown
}

/**
 * The refusal's code, when the failure carried one of the three.
 *
 * Read off the typed envelope rather than off the status, because a 403 from
 * this API is also what a permission refusal looks like and the two draw
 * different things.
 */
export function featureRefusalCode(error: unknown): FeatureRefusalCode | null {
  const envelope = errorEnvelope<FeatureEnvelope>(error)

  if (envelope === null) return null

  const code = envelope.code

  return typeof code === "string" &&
    (FEATURE_REFUSAL_CODES as readonly string[]).includes(code)
    ? (code as FeatureRefusalCode)
    : null
}

/** Which module the refusal was about — the field the client keys its own copy on. */
export function featureRefusalFeature(error: unknown): string | null {
  const envelope = errorEnvelope<FeatureEnvelope>(error)
  const feature = envelope?.feature

  return typeof feature === "string" && feature !== "" ? feature : null
}

/**
 * The card for a module the API has just refused, or null when there is nothing
 * honest to draw.
 *
 * Null in three cases, each deliberate. The failure is not one of the three
 * feature refusals — a 500 or a dropped connection is not a claim about what
 * this school owns. The envelope carried no `message` — the heading is the
 * server's sentence and there is no stand-in for it. Or the host resolved to no
 * school, which is what `learnModuleNotice` already answers null for, since the
 * body names the institution.
 */
export function accommodationGateNotice(
  error: unknown,
  school: string
): LearnModuleNotice | null {
  if (featureRefusalCode(error) === null) return null

  if (featureRefusalFeature(error) !== "accommodation") return null

  const envelope = errorEnvelope<FeatureEnvelope>(error)
  const message = envelope?.message

  if (typeof message !== "string" || message === "") return null

  const drawn = learnModuleNotice("acc", school)

  if (drawn === null) return null

  // The server's sentence, as the heading, untouched.
  return { heading: message, body: drawn.body }
}
