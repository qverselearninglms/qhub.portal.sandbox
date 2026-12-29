import {
  BUILT_APPLICATION_FORM,
  moduleState,
  type ModuleState,
} from "@/lib/feature-flags/moduleGate"
import type { FeatureFlagMap } from "@/schemas/featureFlags.schema"

/**
 * WHERE THE HUB SENDS AN APPLICANT TO FILL THE FORM — B209 §5 stage 5.
 *
 * ===================================================================
 * THE SWITCH-OVER IS PER SCHOOL, AND THIS IS THE ONE PLACE IT IS DECIDED
 * ===================================================================
 * Stage 5 is "per-school switch-over, then delete `app/(admission)/` steps
 * when the last school has moved". No ruling names a mechanism, so this reuses
 * the one the estate already has rather than inventing a second: the
 * `feature_flags` / `feature_registry` pair every school carries, read through
 * `GET /tenant/features`, resolved by `moduleState`.
 *
 * ⚠ TODAY EVERY SCHOOL GETS THE LEGACY PATH, BY CONSTRUCTION. The API marks
 * `built_application_form` as `student`-PENDING, and `FeatureSurfaces::
 * released()` is `pending(surfaces) === []`, so the switch is refused at both
 * consoles with a 409 and the applicant read answers 403. That is deliberate
 * while stage 4's server write is missing — an applicant on the new form could
 * fill it and not submit it. Landing the write flips one surface value.
 */

/**
 * THE THREE PUBLIC "Apply now" LINKS ARE DELIBERATELY NOT SWITCHED, AND THEY
 * ARE WHAT BLOCKS THE DELETION HALF OF STAGE 5.
 *
 * `NavBar.tsx:151`, `NavBar.tsx:235` and `InfoBar.tsx:101` all point at the
 * legacy path. Each is the SIGNED-OUT arm of its CTA (`isAuthenticated ?
 * dashboardHref : "/admission-application-form"`, and the public marketing
 * bar), and `GET /tenant/features` is behind `auth:api` — so a signed-out
 * visitor cannot read the switch at all. Wiring these to it would be a gate
 * whose predicate can never be true, which reads as protection and is not: they
 * would resolve to the legacy path on every render, exactly as the literal does
 * today, while looking switched.
 *
 * So they stay literal, and they are the reason the directory cannot simply be
 * deleted when the last school moves: three public links would 404. Re-pointing
 * them is part of that deletion, not of this switch.
 */

/** The hand-built steps, which stage 5's second half deletes. */
export const LEGACY_APPLICATION_PATH = "/admission-application-form"

/**
 * The registrar's built application.
 *
 * ⚠ `/admission/apply` WITH THE PREFIX. Its route groups are parenthesised, so
 * the directory carries a real `admission` segment to answer this address —
 * see the page's own docblock. Its siblings are flat, which is why this is
 * written out rather than derived from them.
 */
export const BUILT_APPLICATION_PATH = "/admission/apply"

/**
 * Which form this school's applicants fill.
 *
 * ===================================================================
 * "unknown" TAKES THE LEGACY PATH, AND THAT IS THE WHOLE POINT OF THREE STATES
 * ===================================================================
 * `moduleState` answers "unknown" when the features read has not landed or
 * failed. Both destinations are real pages, so there is no empty state to
 * fall back to — the question is only which is the safer guess when we do not
 * know.
 *
 * It is the legacy one, for an asymmetric reason rather than a conservative
 * instinct: a school that HAS moved and is sent to the old form sees a form
 * that works, built from the same answers; a school that has NOT moved and is
 * sent to the new one hits a 403 from the feature gate on
 * `/admissions/applications/form` and sees nothing it can act on. One guess
 * costs a stale layout, the other costs the step entirely.
 */
export function applicationFormPath(flags: FeatureFlagMap | undefined): string {
  return moduleState(BUILT_APPLICATION_FORM, flags) === "on"
    ? BUILT_APPLICATION_PATH
    : LEGACY_APPLICATION_PATH
}

/** The state itself, for a caller that needs to tell "off" from "unknown". */
export function builtApplicationState(
  flags: FeatureFlagMap | undefined
): ModuleState {
  return moduleState(BUILT_APPLICATION_FORM, flags)
}
