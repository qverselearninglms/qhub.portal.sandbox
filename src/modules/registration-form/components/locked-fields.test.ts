import { describe, expect, it } from "vitest"

import {
  LOCKED_FIELD_NAMES,
  LOCKED_FIELD_RESTORE_AVAILABLE,
  canRestoreLockedField,
  lockedFieldMissingLine,
  lockedFieldName,
} from "@/modules/registration-form/components/locked-fields"

/**
 * THE LOCKED-FIELD NAMES AND THE MISSING-FIELD LINE — S9A.4, B110 §4.
 *
 * THE KEY PAIR THAT DISCRIMINATES is a key the map HAS against one it has
 * NOT, because the two take different drawn sentences. `consent` USED TO BE
 * the interesting half of that pair — one of the eleven, deliberately
 * unnamed — until B111 §3 gave it a short name. So the pair is now a seeded
 * key against a key the map has not caught up with (`guardian`), and the
 * unnamed sentence keeps a path for exactly that case.
 */
describe("LOCKED_FIELD_NAMES", () => {
  it("names all eleven", () => {
    expect(Object.keys(LOCKED_FIELD_NAMES)).toHaveLength(11)
  })

  it("names every key the seed locks", () => {
    expect(Object.keys(LOCKED_FIELD_NAMES).sort()).toEqual([
      "consent",
      "email",
      "faculty",
      "first",
      "jamb",
      "level",
      "matric",
      "phone",
      "ptype",
      "state",
      "surname",
    ])
  })

  /**
   * THE SHORT NAME, NOT THE AGREEMENT (B111 §3). The seeded consent "label"
   * is the paragraph a student ticks — "I confirm the information I've given
   * is true…" — so the entry has to be the ruling's short name and nothing
   * derived from the label, or the sentence reads the whole agreement before
   * saying it is missing.
   */
  it("names the consent box by its short name, not by its agreement", () => {
    expect(LOCKED_FIELD_NAMES.consent).toBe("The consent box")
    expect(LOCKED_FIELD_NAMES.consent).not.toContain("I confirm")
  })

  it("carries the seeded strings and not paraphrases of them", () => {
    /* These are the names the form shows while the field is still on it, so a
     * paraphrase here renames the field the moment it goes missing. */
    expect(LOCKED_FIELD_NAMES.matric).toBe("Matric number")
    expect(LOCKED_FIELD_NAMES.jamb).toBe("JAMB registration number")
    expect(LOCKED_FIELD_NAMES.ptype).toBe("Programme type")
    expect(LOCKED_FIELD_NAMES.first).toBe("First name")
  })

  it("keys on the wire's short keys, not on readable ones", () => {
    /* The payload sends `first` and `ptype`, not `firstName` or
     * `programmeType` — a map keyed on the readable form would match nothing
     * and every line would fall back to the unnamed sentence. */
    expect(LOCKED_FIELD_NAMES.first).toBeDefined()
    expect(LOCKED_FIELD_NAMES.firstName).toBeUndefined()
    expect(LOCKED_FIELD_NAMES.ptype).toBeDefined()
    expect(LOCKED_FIELD_NAMES.programmeType).toBeUndefined()
  })
})

describe("lockedFieldMissingLine", () => {
  it("names the field and the school", () => {
    expect(lockedFieldMissingLine("matric", "KASU")).toBe(
      "Matric number is missing — every KASU form must ask it."
    )
  })

  /** B111 §3's own example sentence, word for word. */
  it("names the consent box in the missing line", () => {
    expect(lockedFieldMissingLine("consent", "KASU")).toBe(
      "The consent box is missing — every KASU form must ask it."
    )
  })

  it("uses the unnamed sentence for a key the map has not caught up with", () => {
    expect(lockedFieldMissingLine("guardian", "KASU")).toBe(
      "A required field is missing — every KASU form must ask it."
    )
  })

  it("tells the two sentences apart", () => {
    /* A composer that ignored the map would answer the same string for both.
       The unnamed half is a key the map has not caught up with, consent
       having been named by B111 §3. */
    expect(lockedFieldMissingLine("matric", "KASU")).not.toBe(
      lockedFieldMissingLine("guardian", "KASU")
    )
  })

  it("says nothing rather than composing a line with a hole in it", () => {
    expect(lockedFieldMissingLine("matric", "")).toBeNull()
  })

  it("survives an operand that is not a string", () => {
    /* `context.lockedField` is typed `unknown` on this side — the checklist's
     * context is `Record<string, unknown>`. */
    expect(lockedFieldMissingLine(undefined, "KASU")).toBe(
      "A required field is missing — every KASU form must ask it."
    )
    expect(lockedFieldMissingLine(7, "KASU")).toBe(
      "A required field is missing — every KASU form must ask it."
    )
  })

  it("interpolates the school into both sentences", () => {
    expect(lockedFieldMissingLine("matric", "FUTA")).toContain("every FUTA")
    expect(lockedFieldMissingLine("guardian", "FUTA")).toContain("every FUTA")
  })

  it("uses an em dash, as the ruling writes it", () => {
    expect(lockedFieldMissingLine("matric", "KASU")).toContain("—")
  })
})

describe("lockedFieldName", () => {
  it("answers the name for a key the map holds", () => {
    expect(lockedFieldName("faculty")).toBe("Faculty")
  })

  it("answers the short name for the consent box", () => {
    expect(lockedFieldName("consent")).toBe("The consent box")
  })

  it("answers null for a key the map has not caught up with", () => {
    expect(lockedFieldName("guardian")).toBeNull()
  })

  /**
   * THE PROTOTYPE KEYS ARE THE REASON THIS READS THE MAP WITH `hasOwn`.
   * A plain object literal answers `map["toString"]` with a FUNCTION off
   * `Object.prototype`, so a bare index would treat it as the field's name
   * and interpolate the function into the sentence. "toString" is a string,
   * so a typeof guard does not catch it.
   */
  it("answers null for a key that lives on Object.prototype", () => {
    for (const key of [
      "toString",
      "constructor",
      "valueOf",
      "hasOwnProperty",
    ]) {
      expect(lockedFieldName(key)).toBeNull()
    }
  })

  it("never leaks a function into the sentence", () => {
    const said = lockedFieldMissingLine("toString", "KASU")

    expect(said).toBe(
      "A required field is missing — every KASU form must ask it."
    )
    expect(said).not.toContain("function")
    expect(said).not.toContain("[object")
  })

  it("answers null for an operand that is not a string", () => {
    expect(lockedFieldName(undefined)).toBeNull()
    expect(lockedFieldName(7)).toBeNull()
    expect(lockedFieldName(null)).toBeNull()
  })
})

describe("canRestoreLockedField", () => {
  /**
   * FALSE FOR A KEY THE MAP NAMES is the assertion that matters: it shows the
   * gate is the missing VERB and not the missing name. When
   * `locked-fields/{key}/restore` ships, this test is the one that has to
   * change, which is the point of writing it this way.
   */
  it("offers no restore even for a field it can name", () => {
    expect(LOCKED_FIELD_NAMES.matric).toBeDefined()
    expect(canRestoreLockedField("matric")).toBe(false)
  })

  /**
   * THE VERB GATE IS ASSERTED ON ITS OWN, because while it is false it
   * short-circuits everything after it — the name condition is unreachable
   * through this function and no mutation of it could fail a test. Covering
   * `lockedFieldName` directly above is what keeps the second half honest,
   * and this is the line that has to change when the route ships.
   */
  it("is held shut by the missing verb and not by the missing name", () => {
    expect(LOCKED_FIELD_RESTORE_AVAILABLE).toBe(false)
    expect(lockedFieldName("matric")).not.toBeNull()
  })

  it("offers none for a key it cannot name", () => {
    expect(canRestoreLockedField("consent")).toBe(false)
  })

  it("offers none for an operand that is not a string", () => {
    expect(canRestoreLockedField(null)).toBe(false)
  })
})
