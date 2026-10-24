import { describe, expect, it } from "vitest"

import {
  composeCheck,
  drawChecklist,
  naira,
  nothingToFix,
  type WireChecklist,
} from "./feeContractChecks"

/**
 * THE TEN CODES THE SERVER ACTUALLY EMITS.
 *
 * The list is asserted against `FeeContractChecklist`'s constants rather than
 * against the canvas, because the canvas raises ELEVEN — it also has "two
 * active rows cover the same scope", which the server does not emit and which
 * is recorded as deferred. A map written from the canvas would carry a
 * sentence for a code that never arrives and, worse, would read as complete.
 */
const SERVER_CODES = [
  "FEE_HAS_NO_AMOUNT",
  "FEE_IS_FREE",
  "SPLIT_SHARE_OUT_OF_RANGE",
  "RULES_MODE_WITH_NO_RULES",
  "NEEDS_THE_SCHOOLS_GATEWAY",
  "GOES_ON_THE_REMITTANCE_STATEMENT",
  "DUPLICATE_FEE_NAME",
  "COLLECTS_NOTHING",
  "NO_ACCESS_FEE",
  "NO_REGISTRATION_FEE",
] as const

describe("naira", () => {
  it("prints whole naira from kobo", () => {
    expect(naira(2500000)).toBe("₦25,000")
  })

  /**
   * The kobo part is kept when it is not zero. Dropping it would print a
   * different price from the one that will be charged — the ₦0.50-per-save
   * class of bug.
   */
  it("keeps a kobo remainder rather than rounding it away", () => {
    expect(naira(2500050)).toBe("₦25,000.50")
    expect(naira(2500050)).not.toBe("₦25,000")
  })

  it("prints zero as ₦0, which the free-fee sentence relies on", () => {
    expect(naira(0)).toBe("₦0")
  })
})

describe("composeCheck", () => {
  /**
   * EVERY SERVER CODE HAS A SENTENCE. The discriminating part is the second
   * assertion: an unmapped code falls through to printing itself, so "a
   * sentence came back" is true for all of them. What separates a mapped code
   * from an unmapped one is that the text is NOT the code.
   */
  it.each(SERVER_CODES)("writes a sentence for %s", (code) => {
    const drawn = composeCheck(
      {
        code,
        context: {
          name: "Registration fee",
          amountMinor: 1000,
          remitCadence: "monthly",
        },
      },
      "warn",
      "Unilag"
    )

    expect(drawn.text.length).toBeGreaterThan(0)
    expect(drawn.text).not.toBe(code)
  })

  it("names the fee in the sentences that are about one fee", () => {
    for (const code of [
      "FEE_HAS_NO_AMOUNT",
      "FEE_IS_FREE",
      "SPLIT_SHARE_OUT_OF_RANGE",
      "RULES_MODE_WITH_NO_RULES",
      "NEEDS_THE_SCHOOLS_GATEWAY",
      "GOES_ON_THE_REMITTANCE_STATEMENT",
    ]) {
      expect(
        composeCheck(
          { code, context: { name: "Registration fee" } },
          "warn",
          "Unilag"
        ).text
      ).toContain("Registration fee")
    }
  })

  it("names the school in the sentences that are about the school", () => {
    for (const code of [
      "NEEDS_THE_SCHOOLS_GATEWAY",
      "GOES_ON_THE_REMITTANCE_STATEMENT",
      "COLLECTS_NOTHING",
      "NO_ACCESS_FEE",
    ]) {
      expect(
        composeCheck({ code, context: { name: "X" } }, "inform", "Unilag").text
      ).toContain("Unilag")
    }
  })

  it("prints the flat amount a rules-priced fee with no rules falls back to", () => {
    expect(
      composeCheck(
        {
          code: "RULES_MODE_WITH_NO_RULES",
          context: { name: "Tuition", amountMinor: 2500000 },
        },
        "warn",
        "Unilag"
      ).text
    ).toContain("₦25,000")
  })

  it("names the remittance cadence the server sent", () => {
    expect(
      composeCheck(
        {
          code: "GOES_ON_THE_REMITTANCE_STATEMENT",
          context: { name: "Tuition", remitCadence: "monthly" },
        },
        "inform",
        "Unilag"
      ).text
    ).toContain("monthly remittance statement")
  })

  it("uses the canvas's marks, one per severity", () => {
    expect(composeCheck({ code: "X", context: {} }, "block", "U").mark).toBe(
      "✕"
    )
    expect(composeCheck({ code: "X", context: {} }, "warn", "U").mark).toBe("!")
    expect(composeCheck({ code: "X", context: {} }, "inform", "U").mark).toBe(
      "i"
    )
  })

  /**
   * A code this map has never heard of still draws. The server's vocabulary
   * can grow ahead of the client, and a pane that dropped an unrecognised
   * BLOCK would show a clean checklist beside a Publish the API refuses, with
   * nothing on screen saying why.
   */
  it("draws an unknown code rather than dropping it", () => {
    const drawn = composeCheck(
      { code: "TWO_ROWS_COVER_THE_SAME_SCOPE", context: {} },
      "block",
      "Unilag"
    )

    expect(drawn.text).toBe("TWO_ROWS_COVER_THE_SAME_SCOPE")
    expect(drawn.mark).toBe("✕")
  })

  it("survives a context the server sent nothing in", () => {
    expect(() =>
      composeCheck(
        { code: "FEE_HAS_NO_AMOUNT", context: {} },
        "block",
        "Unilag"
      )
    ).not.toThrow()
  })
})

describe("drawChecklist", () => {
  const checklist: WireChecklist = {
    canPublish: false,
    blocks: [{ code: "FEE_HAS_NO_AMOUNT", context: { name: "Tuition" } }],
    warns: [{ code: "FEE_IS_FREE", context: { name: "ID card" } }],
    informs: [{ code: "NO_ACCESS_FEE", context: {} }],
  }

  /**
   * Blocks first. The operator reading this panel is looking for what to fix,
   * and informs first would bury a ✕ under a paragraph about remittance.
   */
  it("draws blocks, then warns, then informs", () => {
    expect(drawChecklist(checklist, "Unilag").map((c) => c.severity)).toEqual([
      "block",
      "warn",
      "inform",
    ])
  })

  it("tolerates a checklist the server sent no arrays on", () => {
    expect(drawChecklist({ canPublish: true }, "Unilag")).toEqual([])
  })
})

describe("nothingToFix", () => {
  it("is true only when every list is empty", () => {
    expect(nothingToFix({ canPublish: true })).toBe(true)
    expect(nothingToFix({ canPublish: true, warns: [], informs: [] })).toBe(
      true
    )
  })

  /**
   * "Nothing to fix" is about EVERYTHING, not about blocks. A contract with
   * three warns can still publish — `canPublish` is true — and printing
   * "Nothing to fix" over them is a lie the operator discovers by publishing.
   */
  it("is false for a publishable contract that still has warnings", () => {
    const checklist: WireChecklist = {
      canPublish: true,
      warns: [{ code: "FEE_IS_FREE", context: { name: "ID card" } }],
    }

    expect(checklist.canPublish).toBe(true)
    expect(nothingToFix(checklist)).toBe(false)
  })

  it("is false when a block is present", () => {
    expect(
      nothingToFix({
        canPublish: false,
        blocks: [{ code: "FEE_HAS_NO_AMOUNT", context: { name: "Tuition" } }],
      })
    ).toBe(false)
  })
})
