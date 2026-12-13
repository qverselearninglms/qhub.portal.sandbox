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
  /*
   * A SCHOOL THAT HAS BILLED NOTHING, which is what every case below was
   * written against: no statements, so no lock to apply and no segment in use.
   * The lock's own cases are in their own describe block at the foot.
   */
  const KASU = {
    shortName: null,
    derived: "KSU",
    confirmed: false,
    statementCount: 0,
    lockApplies: false,
    inUse: "",
  }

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
      statementCount: 0,
      lockApplies: false,
      inUse: "",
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
      statementCount: 0,
      lockApplies: false,
      inUse: "",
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
      statementCount: 0,
      lockApplies: false,
      inUse: "",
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
      statementCount: 0,
      lockApplies: false,
      inUse: "",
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
      statementCount: 0,
      lockApplies: false,
      inUse: "",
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
      statementCount: 0,
      lockApplies: false,
      inUse: "",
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

/**
 * WHICH ROW THE CARD DRAWS — B208 ask 6's table.
 *
 * The table is small and every cell is reachable, so every cell is asserted:
 * a wrong row here is an operator shown a field where there is none to fill,
 * or a locked chip where there is a way out.
 */
describe("the drawn row", () => {
  const billed = (
    over: Partial<Parameters<typeof shortNameRowState>[0]> = {}
  ) =>
    shortNameRowState({
      shortName: null,
      derived: "KSU",
      confirmed: false,
      draft: null,
      statementCount: 3,
      lockApplies: true,
      inUse: "KSU",
      ...over,
    })

  it("is the ordinary row for a school that has billed nothing", () => {
    expect(
      billed({ statementCount: 0, lockApplies: false, inUse: "" }).row
    ).toBe("editable")
  })

  it("is the locked row once the lock binds and a name is confirmed", () => {
    expect(billed({ confirmed: true }).row).toBe("locked")
  })

  /*
   * THE DEFECT ASK 6 WAS FILED FOR. A school whose lock binds and that never
   * confirmed anything had no way out at all: the card replaced its field with
   * a chip, so there was nothing to press.
   */
  it("is the rescue row when the lock binds and nothing is confirmed", () => {
    expect(billed({ confirmed: false }).row).toBe("rescue")
  })

  it("is the stood-down row when statements exist but the lock does not bind", () => {
    expect(billed({ lockApplies: false }).row).toBe("stood-down")
  })

  /*
   * A STOOD-DOWN SCHOOL THAT HAS SINCE CONFIRMED A NAME IS BACK TO ORDINARY —
   * the table's top-left cell, "Editable (no statements, or lock stood down)"
   * with ✓ Confirmed. It has nothing left to be rescued from.
   */
  it("is the ordinary row once a stood-down school confirms a name", () => {
    expect(billed({ lockApplies: false, confirmed: true }).row).toBe("editable")
  })

  /*
   * `lockApplies` DECIDES FIRST, and this is the case that proves the card
   * cannot go back to testing the count: both schools here have statements,
   * and they draw opposite rows.
   */
  it("tells two billed schools apart on the lock, not the count", () => {
    const binds = billed({ lockApplies: true })
    const stood = billed({ lockApplies: false })

    expect(binds.row).toBe("rescue")
    expect(stood.row).toBe("stood-down")
    expect(binds.row).not.toBe(stood.row)
  })

  /*
   * A ROW WITH NO FIELD CANNOT REFUSE A TYPED VALUE.
   *
   * REACHABLE IN THE RUNNING APP, which is why this is a predicate and not a
   * comment: `draft` lives in component state and survives a refreshed read,
   * so an operator who types two characters into an editable row and then
   * watches the read come back locked leaves a bad draft behind a row that no
   * longer has a box to put it in.
   */
  it("draws no shape refusal on a row with no field", () => {
    expect(billed({ confirmed: false, draft: "K" }).showsShapeRefusal).toBe(
      false
    )
    expect(billed({ confirmed: true, draft: "K" }).showsShapeRefusal).toBe(
      false
    )
  })

  it("draws it on both rows that do have one", () => {
    expect(billed({ lockApplies: false, draft: "K" }).showsShapeRefusal).toBe(
      true
    )
    expect(
      billed({
        statementCount: 0,
        lockApplies: false,
        inUse: "",
        draft: "K",
      }).showsShapeRefusal
    ).toBe(true)
  })

  /*
   * AND A GOOD DRAFT IS NEVER REFUSED, so the assertions above cannot be
   * passing because the flag is simply false everywhere.
   */
  it("stays quiet on a draft of the right shape", () => {
    expect(
      billed({ lockApplies: false, draft: "KASU" }).showsShapeRefusal
    ).toBe(false)
  })

  /*
   * TYPED CONFIRMATION IS THE STOOD-DOWN ROW'S ALONE — B208 Q6. There the
   * school's future references diverge from the ones already sent. The rescue
   * row gets none, "because its references don't diverge".
   */
  it("asks for a typed confirmation only where the references diverge", () => {
    expect(billed({ lockApplies: false }).needsTypedConfirm).toBe(true)
    expect(billed({ confirmed: false }).needsTypedConfirm).toBe(false)
    expect(billed({ confirmed: true }).needsTypedConfirm).toBe(false)
    expect(
      billed({ statementCount: 0, lockApplies: false, inUse: "" })
        .needsTypedConfirm
    ).toBe(false)
  })
})
