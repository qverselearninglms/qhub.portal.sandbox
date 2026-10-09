import type { FeatureFlagMap } from "@/schemas/featureFlags.schema"

/**
 * The gate on the three drawn, flag-gated modules — START_HERE §5 step 1:
 * "gate nav items and routes by it… A disabled module's routes return the
 * 'isn't enabled' state, not a 404."
 *
 * WHY THIS IS NOT `featureAccess.ts`, which is the other feature gate in this
 * folder. That one belongs to the legacy `(dashboard)` app and is built on a
 * DIFFERENT CATALOGUE: `src/config/featureRegistry.ts` names 25 keys, and they
 * are not the API's. It has `payment` where the registry has `payments`,
 * `registration` where the registry has `user_registration`, `admission` where
 * the registry has `admissions`, and `moodle_lms` / `moodle_sso` /
 * `course_sync`, three of the six LMS-bridge features the API withdrew on
 * 25 Sep. It has no `installments` and no `accommodation` at all. Its
 * `isFeatureEnabled` then resolves a key it cannot find to ENABLED, so every
 * one of those mismatches reads as "on" whatever the school owns — which is
 * why a gate on the drawn modules cannot be expressed in it. The two are
 * deliberately separate until the legacy registry is reconciled with the API's
 * catalogue; see the module's own note below on which direction an absent key
 * resolves.
 *
 * WHAT THE API ANSWERS (GET /tenant/features): every non-withdrawn
 * `feature_registry` key, with a JSON boolean each. Never a subset. So:
 *
 *   true      → the school has the module
 *   false     → it does not
 *   absent    → the catalogue entry was WITHDRAWN, which is not a licence to
 *               open the module. This is the exact inverse of the legacy
 *               `isFeatureEnabled`, and the inversion is the point: a client
 *               that reads an absent key as enabled shows a withdrawn module
 *               as ON.
 *   no answer → the read is in flight or it failed, and the gate says so
 *               rather than guessing either way (§6 data honesty: unmeasured
 *               is not zero).
 */

/** The registry keys of the three modules the canvases draw a gate for. */
export type ModuleFlagKey = "payments" | "installments" | "accommodation"

export const PAYMENTS: ModuleFlagKey = "payments"
export const INSTALLMENTS: ModuleFlagKey = "installments"
export const ACCOMMODATION: ModuleFlagKey = "accommodation"

/**
 * What is known about one module.
 *
 * Three states, not two, because the canvas's `!!(window.QVAcc && …)` has a
 * localStorage read that cannot fail where this has a network read that can.
 * "off" is a claim about the school — the isn't-enabled card names the school
 * in its own first line — and a failed read is not grounds for making it.
 */
export type ModuleState = "on" | "off" | "unknown"

export function moduleState(
  key: ModuleFlagKey,
  flags: FeatureFlagMap | undefined
): ModuleState {
  /*
   * NOT `=== undefined`. The declared type says this is a map or nothing, and
   * the reader now parses the envelope so that stays true — but this function
   * runs inside a render, and a property read on `null` there takes the whole
   * shell down rather than resolving to a state. `{"flags": null}` from a
   * proxy, a gateway error page or a future API change is exactly the body that
   * would do it. Widened to "anything that is not a map I can read is an answer
   * I do not have", which is what "unknown" already means.
   */
  if (flags === null || typeof flags !== "object") return "unknown"

  return flags[key] === true ? "on" : "off"
}

/**
 * WHETHER THIS BUILD HAS THE MODULE'S SCREENS — a fact about the repository,
 * not about the institution, and the second half of the gate.
 *
 * The flag answers "did the school buy it". This answers "is there anything
 * behind the door yet". Both must be true before a nav item is drawn, because
 * the product rule is "no dead controls: a button that does nothing is worse
 * than no button" (§6) — and a nav pill that opens an empty frame is one.
 *
 * Each entry flips to true in the slice that lifts that module's surfaces,
 * and nothing else about the gate has to change when it does — START_HERE §5
 * builds the gate (step 1) before the gateway (2), invoices (3), instalments
 * (4) and accommodation (5).
 *
 * `accommodation` IS STILL FALSE, AND A PREVIOUS EDIT OF THIS COMMENT CLAIMED
 * OTHERWISE. It read: "`accommodation` IS TRUE as of the B75 lift, which is
 * what earns it: the admin app draws all seven staff tabs and the student app
 * draws EVERY ONE OF ITS STATES". The second half was not true when it was
 * written and is not true now. `modules/learn/components/accommodation`'s own
 * header says so in writing: it draws the RESIDENT state and nothing else, and
 * names the six other drawn states it withholds, each with the `/me` field or
 * endpoint it waits on. One of seven is not every one.
 *
 * SO THE BIT STAYS DOWN, on this file's own rule: "is there anything behind
 * the door yet". For a student who is not already a resident there is not — no
 * header sub-line, no tracker, no apply path, no offer card — and the staff
 * tab for the cycle's settings cannot save (no read serves the room-type fee
 * map `PUT /cycles/{cycle}` requires) while the Overview's drawn Activity card
 * has no audit read to draw from. A pill opened onto that is the empty frame
 * this bit exists to prevent.
 *
 * WHAT WOULD EARN IT, precisely, so the next slice does not have to re-derive
 * it: the `/me` reads listed on `AccommodationView` (the cycle's session name
 * and its four dates, a student-visible hall catalogue with fees, the offer's
 * pinned price), the three unrouted application acts (submit, edit, withdraw),
 * a read of the cycle's room-type fees, and a tenant-side accommodation audit
 * read. Each is in the slice report with the signature that would close it.
 *
 * READ-ONLY AT BOTH LAYERS, and deliberately. A gate any code could flip at
 * runtime is not a gate, and a test that flipped an entry on the map the app
 * itself reads would leak a built surface into every case after a forgotten
 * reset. `Readonly` refuses the write at the typecheck; `Object.freeze` refuses
 * it in the running bundle, where ES modules are strict and the assignment
 * throws rather than passing silently. Every predicate below takes a surface
 * map as its last argument instead, defaulted to this one: the app passes
 * nothing, and a test passes its own.
 */
export type ModuleSurfaceMap = Readonly<Record<ModuleFlagKey, boolean>>

export const MODULE_SURFACE_BUILT: ModuleSurfaceMap = Object.freeze({
  payments: false,
  installments: false,
  accommodation: false,
})

/**
 * Whether a nav item for this module belongs in the rail.
 *
 * GATING (README B75): "off → the menu item is removed in the portal (admin)
 * and the student app". Removed, not disabled: the canvas splices the entry
 * out of its NAV array, so there is no greyed pill to click.
 */
export function navItemShown(
  key: ModuleFlagKey,
  flags: FeatureFlagMap | undefined,
  built: ModuleSurfaceMap = MODULE_SURFACE_BUILT
): boolean {
  return moduleState(key, flags) === "on" && built[key]
}

/**
 * Whether a nav click may open a view belonging to this module.
 *
 * The same condition as the nav item, written once and read at both seams: a
 * pill the rail does not draw must not be openable by whatever else can set the
 * view. A view with no module behind it (`null`) is always openable.
 *
 * NOT THE CONDITION FOR A RESTORED SESSION — see `moduleViewRestores`, which
 * reads the same two facts at a moment when one of them has no answer yet.
 */
export function moduleViewOpens(
  key: ModuleFlagKey | null,
  flags: FeatureFlagMap | undefined,
  built: ModuleSurfaceMap = MODULE_SURFACE_BUILT
): boolean {
  return key === null ? true : navItemShown(key, flags, built)
}

/**
 * Whether the screen a lapsed session wrote down may be reopened — the gate at
 * the one seam where the flags are GUARANTEED not to have arrived.
 *
 * `useSessionTimeout` calls `onRestore` synchronously, inside the effect that
 * fires on the authed transition, once (`signedInAt === null`, and
 * `takeSessionEnd` consumes the record, so it is never retried). The flags read
 * is `enabled` for the first time in that same render, and nothing can be
 * cached: both sign-out paths clear the query cache, and a fresh page load has
 * nothing to clear. So at this seam `flags` is `undefined` and `moduleState` is
 * "unknown" — which is why `moduleViewOpens` is the WRONG predicate here. It
 * requires a definite "on", so it refuses every gated view every time, and the
 * banner's promise "you'll land back on {screen}" is quietly broken for a
 * school that owns the module.
 *
 * The two facts are not the same kind of fact, so they are not read the same
 * way:
 *   - THE FLAG is a network fact that may not have arrived. It may only REFUSE,
 *     and only on a definite "off". On "unknown" the view is restored and the
 *     view-level gate draws the isn't-enabled card itself once the answer comes
 *     — which is the honest half of the choice: the card explains the refusal,
 *     landing silently on Overview does not.
 *   - THE BUILT SURFACE is a fact about this bundle, known synchronously and
 *     never "unknown". It can refuse safely, and it must: restoring onto a
 *     module whose screens do not exist is a blank frame, and no copy is drawn
 *     for that state.
 */
export function moduleViewRestores(
  key: ModuleFlagKey | null,
  flags: FeatureFlagMap | undefined,
  built: ModuleSurfaceMap = MODULE_SURFACE_BUILT
): boolean {
  if (key === null) return true

  const state = moduleState(key, flags)
  if (state === "off") return false
  if (state === "on") return built[key]

  // "unknown": restore it, and let the view's own gate speak when the flags land.
  return true
}

/**
 * Whether the drawn isn't-enabled card replaces the module on this screen.
 *
 * ONLY on a definite "off". "unknown" draws neither the module nor the card:
 * the card's first line names the school — "Accommodation isn't enabled for
 * {school}" — and a sentence about what a school owns is not something to put
 * on screen because a request was still in flight.
 */
export function showsNotEnabled(
  key: ModuleFlagKey | null,
  flags: FeatureFlagMap | undefined
): boolean {
  return key !== null && moduleState(key, flags) === "off"
}

/**
 * The rail, with every entry whose module is not open to this reader removed.
 *
 * Generic over the entry shape because the two apps' nav entries differ — the
 * portal's carry `view`, the student app's carry `key` — and the rule they
 * share is this one. `flagOf` returns the module an entry belongs to, or null
 * for an entry no flag governs, which is most of them.
 */
export function visibleNav<T>(
  entries: readonly T[],
  flagOf: (entry: T) => ModuleFlagKey | null,
  flags: FeatureFlagMap | undefined,
  built: ModuleSurfaceMap = MODULE_SURFACE_BUILT
): T[] {
  return entries.filter((entry) => moduleViewOpens(flagOf(entry), flags, built))
}
