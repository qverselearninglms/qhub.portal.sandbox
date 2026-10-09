import { errorEnvelope } from "@/lib/api-error"
import {
  featureRefusalCode,
  featureRefusalFeature,
} from "@/modules/learn/data/accommodationGate"
import {
  portalModuleNotice,
  type PortalModuleNotice,
} from "@/modules/portal/data/moduleGate"

/**
 * The three ways the API refuses a module that is not open, as the PORTAL
 * draws them — the admin counterpart of
 * `@/modules/learn/data/accommodationGate`.
 *
 * THE READERS ARE IMPORTED, NOT COPIED. `featureRefusalCode` and
 * `featureRefusalFeature` read the same envelope off the same middleware
 * (`EnsureFeatureEnabled`) for the same three codes, and a second copy of that
 * reading is a second place for FEATURE_NOT_RELEASED to be spelled wrong. Only
 * what differs between the two surfaces lives here, and on this surface that
 * is one thing: the action.
 *
 * B81 #5: "the server sends `message` and clients render it verbatim (portal
 * and student isn't-enabled states use it as the heading); clients never
 * compose their own." So the heading below is the server's sentence, untouched,
 * and there is no path here that builds one.
 *
 * THE BODY AND THE ACTION STAY THE CLIENT'S, keyed on `feature`, exactly as the
 * ruling describes — and they are read out of `portalModuleNotice` rather than
 * retyped, so the one copy of the drawn second paragraph and of the pre-filled
 * ticket stays one copy.
 *
 * FEATURE_NOT_RELEASED DROPS THE TICKET. B82 #1: it renders "in the same
 * isn't-enabled card (no new card), without the support-ticket action" — and
 * the reason is plain on this surface, where the other two codes keep theirs:
 * a module Qverse has not shipped is not something the institution can ask to
 * have switched on, so a ticket naming it would be a request nobody can
 * action. `cta: null` is the drawn Instalments variant of the same card, so no
 * new treatment is invented for it.
 *
 * WHAT IS NOT SETTLED, AND IS REPORTED RATHER THAN DECIDED HERE:
 *
 *  - The shipped card composes its own heading ("Accommodation isn't enabled
 *    for {school}") from the tenant record, and that sentence now says what the
 *    server's `message` says. Rendering both reads as the same fact twice.
 *    Which drawn string the server's sentence REPLACES is a question for
 *    Design; it is not answered by deleting a drawn sentence here.
 *    `portalModuleNotice` is deliberately left alone — it serves the
 *    Instalments card too, and correcting Accommodation's heading inside it
 *    would move Instalments' as well.
 *
 *  - FEATURE_DEPENDENCY_OFF's message is a dependency sentence
 *    ("Accommodation & hostels needs Fee payments on first."), and the ticket
 *    this card pre-fills already says "(it needs Fee payments on)". Whether
 *    that is the right ticket when the refusal is specifically the dependency
 *    is asked in the slice report.
 *
 *  - Before the flags land there is no server message at all, and nothing is
 *    drawn for that: `showsNotEnabled` answers false on "unknown", so the gate
 *    draws neither the module nor the card. That is the honest behaviour and it
 *    is also undrawn.
 */

type FeatureEnvelope = { message?: unknown }

/**
 * The card for a module the API has just refused, or null when there is
 * nothing honest to draw.
 *
 * Null in four cases, each deliberate: the failure is not one of the three
 * feature refusals (a 500 or a dropped connection is not a claim about what
 * this school owns); the refusal was about another module; the envelope
 * carried no `message`, and the heading has no stand-in; or the host resolved
 * to no school, which `portalModuleNotice` already answers null for because
 * the body names the institution.
 */
export function accommodationPortalGateNotice(
  error: unknown,
  school: string
): PortalModuleNotice | null {
  const code = featureRefusalCode(error)

  if (code === null) return null

  if (featureRefusalFeature(error) !== "accommodation") return null

  const message = errorEnvelope<FeatureEnvelope>(error)?.message

  if (typeof message !== "string" || message === "") return null

  const drawn = portalModuleNotice("acc", school)

  if (drawn === null) return null

  return {
    // The server's sentence, as the heading, untouched.
    heading: message,
    body: drawn.body,
    cta: code === "FEATURE_NOT_RELEASED" ? null : drawn.cta,
  }
}

/**
 * The first of several reads that refused for a feature reason.
 *
 * Every accommodation read is gated on the same flag by the same middleware,
 * so which one of them answered first does not matter — the first refusal
 * carrying the envelope is the one that speaks. Written as a function so the
 * seven tabs' queries can be handed in as they are.
 */
export function firstFeatureRefusal(errors: readonly unknown[]): unknown {
  return (
    errors.find(
      (error) =>
        error !== null &&
        error !== undefined &&
        featureRefusalCode(error) !== null
    ) ?? null
  )
}
