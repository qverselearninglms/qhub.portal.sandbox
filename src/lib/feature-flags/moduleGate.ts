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
 * the registry has `admissions`. The three LMS-bridge keys it used to carry
 * beyond the API's catalogue — `moodle_lms`, `moodle_sso`, `course_sync`, of
 * the six the API withdrew on 25 Sep — are now gone from it too, with the LMS
 * integration. It has no `installments` and no `accommodation` at all. Its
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

/** The registry keys of the four modules the canvases draw a gate for. */
export type ModuleFlagKey =
  | "payments"
  | "installments"
  | "accommodation"
  | "messaging"
  | "built_application_form"

export const PAYMENTS: ModuleFlagKey = "payments"
export const INSTALLMENTS: ModuleFlagKey = "installments"
export const ACCOMMODATION: ModuleFlagKey = "accommodation"
/**
 * Messaging is the fourth, and the only one that is gated because the school
 * BUYS it rather than because it asked for it to be switched on.
 *
 * Drawn as `["messaging", "Messaging \u00b7 paid add-on", false]` in the
 * console's own flag catalogue (`Marketing Intelligence.dc.html:6080`), and
 * `Staff Mobile.dc.html:275` states that it is one switch for every app:
 * "Switching it off here is the same switch as the console's Feature flags."
 * The API's own catalogue carries the matching key, marked as an add-on so
 * that only a QHub operator may raise it.
 */
export const MESSAGING: ModuleFlagKey = "messaging"

/**
 * WHICH APPLICATION FORM THIS SCHOOL'S APPLICANTS FILL — B209 §5 stage 5.
 *
 * The fifth key, and the only one that gates a MIGRATION rather than a module:
 * on, the hub sends an applicant to the registrar's built application at
 * `/admission/apply`; off, to the hand-built steps at
 * `/admission-application-form` that stage 5 deletes once the last school has
 * moved.
 *
 * ⚠ IT READS "off" EVERYWHERE TODAY, AND THAT IS THE BUILT STATE. The API
 * marks the key `student`-PENDING, so `FeatureSurfaces::released()` is false
 * and the switch cannot be raised at either console (409) while stage 4's
 * server write is missing. A switched-over applicant would otherwise reach a
 * form that renders and refuses to submit. The read is wired now so that
 * landing the write is one surface edit rather than a second migration.
 */
export const BUILT_APPLICATION_FORM: ModuleFlagKey = "built_application_form"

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
 * ===================================================================
 * ONE BIT PER MODULE PER APP, NOT ONE PER MODULE
 * ===================================================================
 * This used to be a single map, so `accommodation` was one bit standing for
 * both apps at once. That bit could not express what is actually true of this
 * repository: the admin console draws all seven staff tabs, and the student app
 * draws ONE of its seven drawn states. A single bit forces those two to ship
 * together, which means the finished console waits on the unfinished student
 * screens for no reason either app can see.
 *
 * So the surface is now the pair it always was. The API's own catalogue has
 * carried this shape from the start — `FeatureCatalogue`'s entries declare
 * `surfaces => ['portal' => …, 'student' => …]` — and this file was the half
 * that collapsed it. The two maps below are that field, client-side.
 *
 * AND THE SHARED PREDICATES NO LONGER DEFAULT. `navItemShown`, `moduleViewOpens`,
 * `moduleViewRestores` and `visibleNav` take the map as a REQUIRED argument,
 * where they used to default to the single map. There is no app-agnostic answer
 * to "are this module's screens built" any more, so a function that cannot know
 * which app it is running in must not be able to guess: the default is removed
 * so the typecheck names every call site instead. Each app's own wrapper module
 * supplies its map once (`portal/data/moduleGate.ts`, `learn/data/moduleGate.ts`)
 * and every seam inside that app inherits it.
 *
 * ===================================================================
 * THE STUDENT ACCOMMODATION BIT IS NOW UP. THE PORTAL'S IS NOT.
 * ===================================================================
 * This is what the split was for: the two doors move on their own work.
 *
 * `student` — ALL SEVEN DRAWN STATES ARE BUILT AND WIRED. The header, the
 * five-dot rail, the intro with its hall catalogue, "applications aren't open",
 * the five-step application form, the tracker, the offer card, the allocation
 * slip with its room grid, and the resident surface. Which one draws is
 * `accommodationScreen`, a named predicate with a suite that calls it rather
 * than grepping the page. Every `/me` read the old paragraph here listed as
 * missing is served, and the six states that waited on them are drawn.
 *
 * WHAT IS STILL WITHHELD IS A LIST OF LINES, NOT A LIST OF STATES, which is why
 * the door opens. The nav pill's question is whether it leads to a screen, and
 * it does; each of these leaves one line or one control short and is filed with
 * the field that closes it:
 *
 *   · the header's sub-line `acCycleLine`, which needs the student's `name` on
 *     `/me/cycle`'s `student` block, and the drawn reading of its last clause
 *     for a male student;
 *   · the tracker's open-phase body and the withdraw dialog's open-phase sub,
 *     both of which need `appCloseAt` on the nested application cycle;
 *   · "Pay damages", drawn and REFUSED because no route pays a damages charge;
 *   · the allocation slip's download, drawn and REFUSED because the document
 *     opens with the student's name and programme and neither is served;
 *   · the pay dialog's `done` phase, which has no moment to be true in: the bed
 *     is confirmed by the Fee module's acceptance hook and no client can
 *     observe it.
 *
 * `portal` — all seven staff tabs are drawn and wired, and TWO OF THEM ARE
 * NOT FINISHED:
 *
 *   1. CYCLE & SETTINGS HAS TWO CONTROLS NOBODY HAS DRAWN. The save itself is
 *      wired: `GET /cycles/{cycle}` serves `fees`, which is the read the tab
 *      was read-only without, and `PUT /cycles/{cycle}` now takes the whole
 *      cycle from the form. What is still missing is drawn, not served — the
 *      four date boxes hold PROSE the endpoint's five instants cannot be
 *      parsed out of, so they stay `readOnly`, and `fee_type_id` has no
 *      per-room-type picker at all, without which a newly-priced room type
 *      cannot be charged. Both are Design's to draw.
 *   2. THE OVERVIEW'S ACTIVITY CARD HAS NO SENTENCE TO DRAW. The module now has
 *      its own audit read, `GET /audit`, which closes two of the three
 *      objections `OverviewTab`'s header raises: it interleaves all eight
 *      entity types rather than filtering one, and it is gated at
 *      `accommodation.read` rather than `audit.read`. The third stands. The
 *      drawn row is a SENTENCE — "Mrs. B. Ogunleye checked Adaeze Okafor into
 *      Moremi A104-B" — naming the actor, the subject and the bed; the row
 *      serves `actionLabel`, `actor.name` and `at`, which is a label and not
 *      that sentence. Composing it here is the thing that header already
 *      refused as this client authoring the module's audit copy, so the
 *      sentence belongs on the row and the card waits for it.
 *
 * Each bit flips in the slice that closes its own list, independently of the
 * other, which is what this split is for — and the student bit has now done
 * exactly that while the portal's stayed down.
 *
 * READ-ONLY AT BOTH LAYERS, and deliberately. A gate any code could flip at
 * runtime is not a gate, and a test that flipped an entry on a map the app
 * itself reads would leak a built surface into every case after a forgotten
 * reset. `Readonly` refuses the write at the typecheck; `Object.freeze` refuses
 * it in the running bundle, where ES modules are strict and the assignment
 * throws rather than passing silently. Every predicate takes a surface map as
 * an argument instead: the app's wrapper passes its own, and a test passes its
 * own.
 */
export type ModuleSurfaceMap = Readonly<Record<ModuleFlagKey, boolean>>

/** Which app a surface map belongs to — the API catalogue's two `surfaces` keys. */
export type ModuleSurfaceApp = "portal" | "student"

/** The admin console's built surfaces. */
export const PORTAL_SURFACE_BUILT: ModuleSurfaceMap = Object.freeze({
  payments: false,
  installments: false,
  accommodation: false,
  // The lecturer's Messages card ships and is wired to the live endpoints.
  // It is the NARROW one-to-one inbox, not the B158 module — which is why
  // this says "built" while most of what `Messaging Staff.dc.html` draws is
  // still unlifted.
  messaging: true,
  // The registrar's builder opens either of a school's two forms (B209 §5
  // stage 2), so the console half of the switch-over is built.
  built_application_form: true,
})

/** The student app's built surfaces. */
export const STUDENT_SURFACE_BUILT: ModuleSurfaceMap = Object.freeze({
  payments: false,
  installments: false,
  accommodation: true,
  // Same as the portal's: the student Messages card ships and is wired.
  messaging: true,
  /*
   * ⚠ FALSE, AND IT IS THE READ THAT IS BUILT, NOT THE WRITE. An applicant
   * can be served the school's published application (B209 §5 stage 4) and
   * cannot submit it: `registration_form_fields` has no key column, so only
   * the thirteen locked keys identify a question, and every NOT NULL column on
   * `admission_applications` answered by a non-locked field has no handle to
   * write through. Six rulings are out. The API agrees — it marks this key
   * `student`-PENDING, which refuses the raise at both consoles.
   */
  built_application_form: false,
})

/**
 * The two maps by app name, for a caller that holds the app as data rather than
 * as a choice of import — the registry test reads it to assert that every app
 * the API catalogue declares has a map here.
 */
export const MODULE_SURFACE_BUILT: Readonly<
  Record<ModuleSurfaceApp, ModuleSurfaceMap>
> = Object.freeze({
  portal: PORTAL_SURFACE_BUILT,
  student: STUDENT_SURFACE_BUILT,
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
  built: ModuleSurfaceMap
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
  built: ModuleSurfaceMap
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
  built: ModuleSurfaceMap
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
  built: ModuleSurfaceMap
): T[] {
  return entries.filter((entry) => moduleViewOpens(flagOf(entry), flags, built))
}
