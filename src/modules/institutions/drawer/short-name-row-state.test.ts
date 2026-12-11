import { describe, expect, it } from "vitest"

import { shortNameRowState } from "./short-name-row-state"

/**
 * The defect these pin: the card's only action was gated on `dirty`, so a
 * school sitting on its derived initials could not confirm them without
 * retyping the exact string the field was already showing. Agreeing with the
 * suggestion — the commonest thing an operator does here — was the one case
 * the card refused.
 *
 * They also pin the two ways a naive fix goes wrong: committing `derived` for
 * a school that holds an unconfirmed stored name (so the value on screen
 * changes under the operator), and arming the derived name when the operator
 * has CLEARED the field.
 */
describe("the short-name row's arming", () => {
  const KASU = { shortName: null, derived: "KSU", confirmed: false }

  it("arms on a derived suggestion with nothing typed — the defect", () => {
    const row = shortNameRowState({ ...KASU, draft: null })

    expect(row.showing).toBe("KSU")
    expect(row.suggesting).toBe(true)
    expect(row.dirty).toBe(false)
    expect(row.candidate).toBe("KSU")
    // Gated on `dirty` this was false, and a second time over because `value`
    // is "" when short_name is NULL, so `valid` tested the empty string.
    expect(row.armed).toBe(true)
  })

  it("sends the STORED name, not the derived one, when a school holds an unconfirmed short name", () => {
    // platform:set-short-names writes the column without stamping the
    // confirmation, so this row shows KASU while the initials are KSU.
    const row = shortNameRowState({
      shortName: "KASU",
      derived: "KSU",
      confirmed: false,
      draft: null,
    })

    expect(row.showing).toBe("KASU")
    expect(row.suggesting).toBe(true)
    expect(row.armed).toBe(true)
    // The whole point: one press must not change what is on screen.
    expect(row.candidate).toBe("KASU")
    expect(row.candidate).not.toBe("KSU")
  })

  /*
   * Both populations, because a school with a NULL short name sits in a
   * DEGENERATE region for this case: clearing the box makes `draft` and
   * `stored` both "", so `dirty` is false and the row is unarmed by the
   * suggestion test alone. Only the school that HOLDS a name exercises the
   * `dirty`-with-empty-candidate path. Asserting one of the two would have
   * passed against a predicate that armed the other.
   */
  it("does not arm the derived name when the operator clears the field", () => {
    const fresh = shortNameRowState({ ...KASU, draft: "" })

    // Still displays the derived value, as drawn — `showing` falls back.
    expect(fresh.showing).toBe("KSU")
    // A cleared box is a TOUCHED box, so it is not a suggestion...
    expect(fresh.suggesting).toBe(false)
    // ...and with nothing stored there is nothing to differ from either.
    expect(fresh.dirty).toBe(false)
    expect(fresh.candidate).toBe("")
    expect(fresh.armed).toBe(false)

    const held = shortNameRowState({
      shortName: "KASU",
      derived: "KSU",
      confirmed: false,
      draft: "",
    })

    expect(held.suggesting).toBe(false)
    // Here the clearing IS a change, which is the path that could have armed.
    expect(held.dirty).toBe(true)
    expect(held.candidate).toBe("")
    expect(held.valid).toBe(false)
    expect(held.armed).toBe(false)
  })

  it("keeps the action dead when the derived value is not a short name", () => {
    // A single-word school derives ONE capital, below the minimum of two, so
    // there is nothing to confirm and pressing would only earn a 422.
    const row = shortNameRowState({
      shortName: null,
      derived: "Y",
      confirmed: false,
      draft: null,
    })

    expect(row.suggesting).toBe(true)
    expect(row.candidate).toBe("Y")
    expect(row.valid).toBe(false)
    expect(row.armed).toBe(false)
  })

  it("leaves a confirmed, untouched row unarmed", () => {
    const row = shortNameRowState({
      shortName: "KASU",
      derived: "KSU",
      confirmed: true,
      draft: null,
    })

    expect(row.suggesting).toBe(false)
    expect(row.dirty).toBe(false)
    expect(row.armed).toBe(false)
  })

  it("still arms a confirmed row once something different is typed", () => {
    const row = shortNameRowState({
      shortName: "KASU",
      derived: "KSU",
      confirmed: true,
      draft: "KASUPOLY",
    })

    expect(row.dirty).toBe(true)
    expect(row.candidate).toBe("KASUPOLY")
    expect(row.armed).toBe(true)
  })

  it("does not arm retyping the same confirmed name", () => {
    const row = shortNameRowState({
      shortName: "KASU",
      derived: "KSU",
      confirmed: true,
      draft: "KASU",
    })

    expect(row.dirty).toBe(false)
    expect(row.armed).toBe(false)
  })

  it("refuses a typed value of the wrong shape", () => {
    for (const draft of ["K", "kasu", "KA SU", "K-ASU", "A".repeat(21)]) {
      const row = shortNameRowState({ ...KASU, draft })
      expect(row.valid, draft).toBe(false)
      expect(row.armed, draft).toBe(false)
    }
  })

  it("trims what it sends", () => {
    const row = shortNameRowState({ ...KASU, draft: " KASU " })

    expect(row.candidate).toBe("KASU")
    expect(row.armed).toBe(true)
  })
})
