import { describe, expect, it } from "vitest"

import {
  BUILT_APPLICATION_PATH,
  LEGACY_APPLICATION_PATH,
  applicationFormPath,
  builtApplicationState,
} from "./application-form-destination"

/**
 * THE PER-SCHOOL SWITCH-OVER — B209 §5 stage 5.
 *
 * The hub has one CTA into the application form, and stage 5 makes which form
 * it opens a per-school decision. These cases pin the three states the read
 * can be in, and in particular that an absent answer is not read as "off".
 */
describe("which application form a school's applicants fill", () => {
  it("sends a school that has moved to the built application", () => {
    expect(applicationFormPath({ built_application_form: true })).toBe(
      BUILT_APPLICATION_PATH
    )
    expect(BUILT_APPLICATION_PATH).toBe("/admission/apply")
  })

  it("sends a school that has not moved to the hand-built steps", () => {
    expect(applicationFormPath({ built_application_form: false })).toBe(
      LEGACY_APPLICATION_PATH
    )
    expect(LEGACY_APPLICATION_PATH).toBe("/admission-application-form")
  })

  /**
   * ⚠ THE CASE THAT DISCRIMINATES, and the reason the switch is not a boolean.
   *
   * While the features read is in flight — or after it has failed — there is
   * no answer, and a two-state switch would have to call that "off" or "on".
   * Both are guesses; they are not equally cheap. A moved school sent to the
   * legacy form sees a working form; an unmoved school sent to the built one
   * hits the feature gate's 403 on `/admissions/applications/form` and sees
   * nothing it can act on. So the absent answer resolves to legacy.
   */
  it("sends a school whose switch is not yet known to the hand-built steps", () => {
    expect(applicationFormPath(undefined)).toBe(LEGACY_APPLICATION_PATH)
    expect(builtApplicationState(undefined)).toBe("unknown")
  })

  /**
   * AND AN ANSWER THAT OMITS THE KEY IS NOT "unknown". A school whose estate
   * predates the key carries no row for it, and the envelope then simply has
   * no such property — which is a real answer about that school ("this module
   * is not switched on") rather than a failed read, and `moduleState` says so.
   */
  it("reads a school that carries no row for the key as off, not unknown", () => {
    expect(builtApplicationState({ payments: true })).toBe("off")
    expect(applicationFormPath({ payments: true })).toBe(
      LEGACY_APPLICATION_PATH
    )
  })

  /**
   * THE TWO PATHS ARE DIFFERENT, asserted on its own because every case above
   * would still pass if they were the same string — which is exactly what a
   * careless "flatten the prefix" edit to the route directory would produce.
   */
  it("does not send both kinds of school to one address", () => {
    expect(BUILT_APPLICATION_PATH).not.toBe(LEGACY_APPLICATION_PATH)
  })
})
