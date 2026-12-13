import { describe, expect, it } from "vitest"

import {
  RESCUE_CHIP,
  divergeBody,
  divergeReady,
  divergeTitle,
  lockedChip,
  rescueLine,
  stoodDownLine,
} from "@/modules/institutions/drawer/short-name-drawn"

/**
 * THE IDENTITY CARD'S DRAWN COPY — B208 ask 6.
 *
 * Every sentence agrees with a count, and the count of ONE is the case the
 * card shipped wrong, so it is asserted first everywhere.
 */

describe("lockedChip", () => {
  /*
   * THE DEFECT. The chip shipped as a fixed "{n} statements use it", so the
   * commonest locked school — one that has issued a single statement — read
   * "1 statements use it".
   */
  it("agrees with a single statement, verb included", () => {
    expect(lockedChip(1)).toBe("🔒 Locked — 1 statement uses it")
  })

  it("agrees with several", () => {
    expect(lockedChip(3)).toBe("🔒 Locked — 3 statements use it")
  })

  /*
   * THE VERB MOVES TOO, which is why a trailing "s" was the wrong fix: it
   * would have produced "1 statement use it".
   */
  it("never says 'statement use it'", () => {
    for (const n of [1, 2, 3, 11, 100]) {
      expect(lockedChip(n)).not.toContain("statement use it")
      expect(lockedChip(n)).not.toContain("statements uses it")
    }
  })
})

describe("the rescue row", () => {
  it("replaces the lock line rather than joining it", () => {
    expect(RESCUE_CHIP).toBe("In use · not confirmed")
    expect(RESCUE_CHIP).not.toContain("Locked")
  })

  it("agrees with a single statement, verb included", () => {
    expect(rescueLine(1, "KSU", "Kaduna State University")).toBe(
      "1 statement already carries KSU. Using it changes nothing already sent, and lets Kaduna State University issue Student IDs and finish go-live."
    )
  })

  it("agrees with several", () => {
    expect(rescueLine(3, "KSU", "Kaduna State University")).toBe(
      "3 statements already carry KSU. Using it changes nothing already sent, and lets Kaduna State University issue Student IDs and finish go-live."
    )
  })

  it("never mismatches the verb", () => {
    for (const n of [1, 2, 7]) {
      const said = rescueLine(n, "KSU", "KASU")
      expect(said).not.toContain("statement already carry")
      expect(said).not.toContain("statements already carries")
    }
  })

  /*
   * IT NAMES WHAT THE PRESS DOES NOT DO, which is the reason Q6 gives it no
   * confirmation: the value being confirmed is the one those documents already
   * carry, so nothing diverges.
   */
  it("says that nothing already sent changes", () => {
    expect(rescueLine(2, "KSU", "KASU")).toContain(
      "changes nothing already sent"
    )
  })
})

describe("the stood-down row", () => {
  it("quotes the reference the statements went out as", () => {
    expect(stoodDownLine(3, "Y")).toContain("RS-Y-…")
  })

  it("agrees with a single statement", () => {
    expect(stoodDownLine(1, "Y")).toBe(
      "Statements went out as RS-Y-…, which isn't a valid short name, so it can't be kept. Choose the name future statements will carry; the 1 statement already sent stays as it is."
    )
  })

  it("agrees with several", () => {
    expect(stoodDownLine(4, "Y")).toBe(
      "Statements went out as RS-Y-…, which isn't a valid short name, so it can't be kept. Choose the name future statements will carry; the 4 statements already sent stay as they are."
    )
  })

  /*
   * IT PROMISES THE PAST IS UNTOUCHED, which is the whole difference between
   * this row and a refusal: the school is being asked to choose a name for
   * FUTURE statements, not to repair the ones it has sent.
   */
  it("says the statements already sent are unchanged", () => {
    expect(stoodDownLine(4, "Y")).toContain("stay as they are")
    expect(stoodDownLine(4, "Y")).toContain("future statements will carry")
  })
})

describe("the typed confirmation", () => {
  it("names the school and the name in its title", () => {
    expect(divergeTitle("KASU", "Kaduna State University")).toBe(
      "Use KASU on Kaduna State University's statements from now on?"
    )
  })

  it("shows the before and the after one month apart", () => {
    const body = divergeBody(3, "Y", "KASU")

    expect(body).toContain("RS-Y-202610")
    expect(body).toContain("RS-KASU-202611")
  })

  it("agrees with a single statement", () => {
    expect(divergeBody(1, "Y", "KASU")).toContain(
      "The 1 statement already sent keeps its reference as issued"
    )
  })

  it("agrees with several", () => {
    expect(divergeBody(5, "Y", "KASU")).toContain(
      "The 5 statements already sent keep their references as issued"
    )
  })

  it("asks for the name to be typed", () => {
    expect(divergeBody(5, "Y", "KASU")).toContain("Type KASU to confirm.")
    expect(divergeBody(5, "Y", "KASU")).toContain(
      "Nothing already sent is changed or reissued"
    )
  })

  /*
   * CASE-INSENSITIVELY, as Q6 says. The field upper-cases as the operator
   * types, so a case-sensitive comparison would pass today and break the
   * moment that sibling control moved — which is exactly the sort of pass this
   * assertion exists to deny.
   */
  describe("divergeReady", () => {
    it.each([
      ["KASU", true],
      ["kasu", true],
      ["Kasu", true],
      ["  kasu  ", true],
      ["KAS", false],
      ["KASUU", false],
      ["", false],
      ["KSU", false],
    ])("takes %p as %p", (typed, ready) => {
      expect(divergeReady(typed, "KASU")).toBe(ready)
    })
  })
})
