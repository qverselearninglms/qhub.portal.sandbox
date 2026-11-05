import { describe, expect, it } from "vitest"

import {
  LOCKED_FIELD_NAMES,
  LOCKED_FIELD_RESTORE_AVAILABLE,
  canRestoreLockedField,
  restoreLockedFieldAction,
  restoreRefusalSaid,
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
  /*
   * FIFTEEN SINCE B157 §6 LOCKED THE PROGRAMME, and this count said eleven
   * while `LockedField::KEYS` said fifteen — so `programme`, `entry`, `mode`
   * and `gender` were unnamed, and the count agreed with the gap instead of
   * catching it.
   *
   * The harm was not the sentence. `canRestoreLockedField()` is false without
   * a name, so "Restore {label}" was HIDDEN for those four: a registrar told
   * something required is missing, not told what, with no way to put it back.
   */
  it("names all fifteen", () => {
    expect(Object.keys(LOCKED_FIELD_NAMES)).toHaveLength(15)
  })

  it("names every key the seed locks", () => {
    expect(Object.keys(LOCKED_FIELD_NAMES).sort()).toEqual([
      "consent",
      "email",
      "entry",
      "faculty",
      "first",
      "gender",
      "jamb",
      "level",
      "matric",
      "mode",
      "phone",
      "programme",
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
   * THE VERB SHIPPED, so this is the test that had to change — it was written
   * to assert the gate was the missing VERB rather than a missing name, and
   * it is the line that says so either way.
   */
  it("offers a restore for a field it can name", () => {
    expect(LOCKED_FIELD_NAMES.matric).toBeDefined()
    expect(canRestoreLockedField("matric")).toBe(true)
  })

  it("is open because the verb exists", () => {
    expect(LOCKED_FIELD_RESTORE_AVAILABLE).toBe(true)
    expect(lockedFieldName("matric")).not.toBeNull()
  })

  /**
   * THE NAME HALF IS NOW THE ONLY GATE, and it is reachable at last: while
   * the verb flag was false it short-circuited everything after it, so no
   * mutation of the name check could fail anything. A key the map does not
   * name still gets no action, because the label interpolates that name.
   */
  it("offers none for a key it cannot name", () => {
    expect(LOCKED_FIELD_NAMES.guardian).toBeUndefined()
    expect(canRestoreLockedField("guardian")).toBe(false)
  })

  /** The consent box IS named now (B111 §3), so it earns one. */
  it("offers one for the consent box", () => {
    expect(canRestoreLockedField("consent")).toBe(true)
  })

  it("offers none for an operand that is not a string", () => {
    expect(canRestoreLockedField(null)).toBe(false)
  })
})

describe("restoreRefusalSaid", () => {
  /** B110 §3's sentence, which shipped as a code with no words. */
  it("says the field is already there", () => {
    expect(restoreRefusalSaid("LOCKED_FIELD_ALREADY_PRESENT", "matric")).toBe(
      "Matric number is already on the form."
    )
  })

  /**
   * B113.2 §2's TWO VARIANTS, and the unnamed one is the COMMON case rather
   * than a fallback: this refusal fires when `LockedField::KEYS` holds a key
   * the seed does not define, which is precisely when the client's map does
   * not name it either.
   */
  it("words a key it cannot name, and one it can", () => {
    expect(restoreRefusalSaid("LOCKED_FIELD_NOT_SEEDED", "guardian")).toBe(
      "This version doesn't include that field, so it can't be restored. Start a new draft from the latest version to get it back."
    )
    expect(restoreRefusalSaid("LOCKED_FIELD_NOT_SEEDED", "matric")).toBe(
      "This version doesn't include “Matric number”, so it can't be restored. Start a new draft from the latest version to get it back."
    )
  })

  /** Both are whole sentences, so both end in a full stop (B106). */
  it("ends both in a full stop, unlike the check card's fragments", () => {
    for (const code of [
      "LOCKED_FIELD_ALREADY_PRESENT",
      "LOCKED_FIELD_NOT_SEEDED",
    ]) {
      expect(restoreRefusalSaid(code, "matric")?.endsWith(".")).toBe(true)
    }
  })

  it("says nothing for a code it does not know", () => {
    expect(restoreRefusalSaid("SOMETHING_NEW", "matric")).toBeNull()
    expect(restoreRefusalSaid(null, "matric")).toBeNull()
  })

  /**
   * AND NOTHING FOR AN ALREADY-PRESENT FIELD IT CANNOT NAME, because that
   * sentence is the name plus four words — there is no version of it without
   * one, unlike NOT_SEEDED which was given its own.
   */
  it("says nothing it would have to say with a hole in it", () => {
    expect(
      restoreRefusalSaid("LOCKED_FIELD_ALREADY_PRESENT", "guardian")
    ).toBeNull()
  })
})

describe("restoreLockedFieldAction", () => {
  /** B110 §3's label, with the name the line already used. */
  it("names the field it would put back", () => {
    expect(restoreLockedFieldAction("matric")).toBe("Restore Matric number")
    expect(restoreLockedFieldAction("jamb")).toBe(
      "Restore JAMB registration number"
    )
  })

  /**
   * THE CONSENT BOX READS MID-SENTENCE (B111 §3). Its name begins with an
   * article, so the label would otherwise read "Restore The consent box".
   *
   * NOT A BLANKET LOWER-CASING, which the second pair is here to pin: that
   * would give "Restore matric number" and "Restore jamb registration
   * number", and those are names rather than phrases.
   */
  it("lower-cases the consent box's article and nothing else", () => {
    expect(restoreLockedFieldAction("consent")).toBe("Restore the consent box")
    expect(restoreLockedFieldAction("matric")).not.toBe("Restore matric number")
    expect(restoreLockedFieldAction("jamb")).toContain("JAMB")
  })

  /*
   * THE FOUR B157 §6 LOCKED, which this offered nothing for.
   *
   * `canRestoreLockedField()` is false without a name, so the repair was
   * HIDDEN on every one of them — a registrar told that something required
   * is missing, not told what, and given no way to put it back. These are
   * the four seeded on every new form, so it was the ordinary case rather
   * than an edge.
   *
   * Their labels are the canvas's own seed strings and the API seeds the
   * same four, which is why none of them needs a mid-sentence variant: they
   * are names, not phrases.
   */
  it("names the four the programme lock added", () => {
    expect(restoreLockedFieldAction("programme")).toBe("Restore Programme")
    expect(restoreLockedFieldAction("entry")).toBe("Restore Entry mode")
    expect(restoreLockedFieldAction("mode")).toBe("Restore Mode of study")
    expect(restoreLockedFieldAction("gender")).toBe("Restore Gender")
  })

  it("offers nothing for a key it cannot name", () => {
    /*
      `guardian` is the stand-in for a key the map has not caught up with —
      it is NOT in `LockedField::KEYS`. The point of the case is that the
      unnamed path still exists; it is not a claim that any seeded key lacks
      a name, which is what let the real four hide here.
    */
    expect(restoreLockedFieldAction("guardian")).toBeNull()
    expect(restoreLockedFieldAction(null)).toBeNull()
    expect(restoreLockedFieldAction(7)).toBeNull()
  })
})
