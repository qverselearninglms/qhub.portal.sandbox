import { describe, expect, it } from "vitest"

import {
  logSubLine,
  allFeesNote,
  codeFeeOptions,
  codeLine,
  sanitiseAmount,
  sanitiseCode,
  sanitiseWholeNumber,
  studentOption,
  waiverFeeOptions,
  codeSubLine,
  coveredFee,
  waiverLine,
  waiverSubLine,
} from "@/modules/institutions/drawer/SettlementsAdjustments"
import type { DiscountCode, Waiver } from "@/modules/platform-adjustments/types"

const WAIVER: Waiver = {
  id: 1,
  matricNumber: "U/2026/001",
  feeTypeId: 3,
  feeName: "Tuition",
  coversEveryFee: false,
  percent: 50,
  kind: "Scholarship",
  reason: "State scholarship board",
  grantedByName: "A. Rivera",
  grantedAt: "2026-10-11T09:12:00+01:00",
  alreadyRegistered: false,
}

const CODE: DiscountCode = {
  id: 2,
  code: "EARLYBIRD",
  feeTypeId: null,
  feeName: null,
  coversEveryFee: true,
  mode: "pct",
  value: "10%",
  maxUses: 0,
  timesUsed: 14,
  expiresOn: null,
  isActive: true,
  createdByName: "A. Rivera",
  createdAt: "2026-10-11T09:12:00+01:00",
}

describe("§ which fee an adjustment covers", () => {
  it("names the fee when it is one", () => {
    expect(coveredFee(WAIVER)).toBe("Tuition")
  })

  it("says All fees off the server's own boolean", () => {
    // `coversEveryFee` rather than a null check, so no surface has to decide
    // what a null feeTypeId means.
    expect(coveredFee({ coversEveryFee: true, feeName: null })).toBe("All fees")
  })

  it("still says something when the fee has been deleted since", () => {
    // The row keeps its id and the join has no name to give. The same
    // wording the statement line table uses for the same situation.
    expect(coveredFee({ coversEveryFee: false, feeName: null })).toBe(
      "Fee no longer on the schedule"
    )
  })
})

describe("§ a waiver row", () => {
  it("reads the kind, the share and the fee", () => {
    expect(waiverLine(WAIVER)).toBe("Scholarship 50% off Tuition")
  })

  /**
   * The kind is printed as the server sends it — "Scholarship", capitalised
   * — and is not re-cased here. `FeeWaiver::KIND_SCHOLARSHIP` IS the
   * capitalised word, so a `toLowerCase()` anywhere on this path would both
   * misprint the row and, on the write side, send a value the server 422s.
   */
  it("prints the kind as the wire spells it", () => {
    expect(waiverLine({ ...WAIVER, kind: "Waiver" })).toMatch(/^Waiver /)
    expect(waiverLine(WAIVER)).not.toContain("scholarship")
  })

  it("reads the reason, who granted it and when", () => {
    expect(waiverSubLine(WAIVER)).toBe(
      "State scholarship board · A. Rivera · 11 Oct 2026"
    )
  })

  /**
   * THE CLAUSE THAT EXPLAINS A WAIVER WHICH CHANGES NOTHING TODAY.
   *
   * `alreadyRegistered` comes off the index, not `row()`. Without it an
   * operator granting a waiver to a student who has already registered sees
   * a row that looks like every other one and wonders why no invoice moved.
   */
  it("says when the student has already registered", () => {
    expect(waiverSubLine({ ...WAIVER, alreadyRegistered: true })).toBe(
      "State scholarship board · A. Rivera · 11 Oct 2026 · already registered — applies to future invoices only"
    )
  })

  /**
   * EACH SEGMENT IS DROPPED RATHER THAN LEFT EMPTY. The server's own
   * `nameOf` falls back to a username because "an empty '·  ·' reads as a
   * bug rather than as a missing profile field"; a null still arrives on a
   * row written before that column existed.
   */
  it("leaves no empty separators when a part is missing", () => {
    expect(waiverSubLine({ ...WAIVER, grantedByName: null })).toBe(
      "State scholarship board · 11 Oct 2026"
    )

    expect(waiverSubLine({ ...WAIVER, grantedAt: null })).toBe(
      "State scholarship board · A. Rivera"
    )

    expect(
      waiverSubLine({
        ...WAIVER,
        reason: "   ",
        grantedByName: null,
        grantedAt: null,
      })
    ).toBe("")

    for (const line of [
      waiverSubLine({ ...WAIVER, grantedByName: null }),
      waiverSubLine({ ...WAIVER, grantedAt: null }),
    ]) {
      expect(line).not.toContain("·  ·")
      expect(line.endsWith("·")).toBe(false)
    }
  })
})

describe("§ a discount-code row", () => {
  /**
   * `value` IS ALREADY SPELLED by `displayValue()`, which is why this does
   * not branch on `mode`. The canvas has to branch because it holds a raw
   * number; a surface that copied that branch would format an
   * already-formatted string.
   */
  it("takes the value as the server spelled it, whatever the mode", () => {
    expect(codeLine(CODE)).toBe("10% off All fees")
    expect(
      codeLine({
        ...CODE,
        mode: "flat",
        value: "₦5,000",
        coversEveryFee: false,
        feeName: "Tuition",
      })
    ).toBe("₦5,000 off Tuition")
  })

  it("drops the cap clause when uses are unlimited", () => {
    // `maxUses` 0 is unlimited, and "14 of 0 used" is nonsense.
    expect(codeSubLine(CODE)).toBe("14 used")
  })

  it("names the cap when there is one", () => {
    expect(codeSubLine({ ...CODE, maxUses: 50 })).toBe("14 of 50 used")
  })

  /**
   * THE EXPIRY IS PUT IN THE HOUSE FORM, which the canvas does not do — its
   * value came straight out of a date input so it prints the bare Y-m-d.
   * Every other date on this surface reads "31 Dec 2026", and one raw ISO
   * among them reads as a field nobody formatted.
   */
  it("spells the expiry the way every other date here is spelled", () => {
    expect(codeSubLine({ ...CODE, expiresOn: "2026-12-31" })).toBe(
      "14 used · expires 31 Dec 2026"
    )
  })

  it("says when a code is switched off", () => {
    expect(codeSubLine({ ...CODE, isActive: false })).toBe(
      "14 used · switched off"
    )
  })

  it("reads all three clauses together, in the drawn order", () => {
    expect(
      codeSubLine({
        ...CODE,
        maxUses: 50,
        expiresOn: "2026-12-31",
        isActive: false,
      })
    ).toBe("14 of 50 used · expires 31 Dec 2026 · switched off")
  })
})

/**
 * S7.8c — the two composers' pure parts (Settlements.dc.html:170-194,
 * :384, :389, :394, :403-405).
 */
describe("§ the composers", () => {
  const FEE = {
    id: 3,
    name: "Tuition",
    category: "TUITION",
    isActive: true,
    allowsWaivers: true,
    allowsCodes: true,
  }

  const ACCESS = {
    ...FEE,
    id: 9,
    name: "Access fee",
    allowsWaivers: false,
    allowsCodes: false,
  }

  it("names a student by matric and name", () => {
    expect(
      studentOption({
        matricNumber: "KASU/2026/00001",
        firstName: "Ada",
        surname: "Okafor",
      })
    ).toBe("KASU/2026/00001 · Ada Okafor")
  })

  it("falls back to the matric alone when there is no name", () => {
    expect(
      studentOption({ matricNumber: "KASU/1", firstName: null, surname: null })
    ).toBe("KASU/1")

    // And no dangling separator on a half-named student.
    expect(
      studentOption({ matricNumber: "KASU/1", firstName: "Ada", surname: null })
    ).toBe("KASU/1 · Ada")
  })

  describe("the two fee selects, which are not the same list", () => {
    it("keeps an unwaivable fee on the waiver select and says so", () => {
      expect(waiverFeeOptions([FEE, ACCESS])).toEqual([
        { value: "all", label: "All fees" },
        { value: "3", label: "Tuition" },
        { value: "9", label: "Access fee · can't be waived" },
      ])
    })

    /**
     * THE ASYMMETRY IS NOT A PREFERENCE. The waiver label is DRAWN
     * ("· can't be waived"); the code one is not, and
     * `FeeDiscountCodeRefusal` says so in its own words — "NO DRAWN
     * SENTENCE EXISTS, and none is invented". Offering a fee that cannot
     * take a code would offer a refusal whose only words would be
     * invented ones.
     */
    it("leaves an unusable fee off the code select entirely", () => {
      expect(codeFeeOptions([FEE, ACCESS])).toEqual([
        { value: "all", label: "All fees" },
        { value: "3", label: "Tuition" },
      ])
    })

    it("keeps All fees on both, even when every fee opted out", () => {
      // An all-fees code is granted and skips the fees that opted out —
      // "refusing it would stop an officer issuing an estate-wide code
      // because one incidental fee opted out."
      expect(codeFeeOptions([ACCESS])).toEqual([
        { value: "all", label: "All fees" },
      ])
    })
  })

  describe("the all-fees note", () => {
    it("says nothing when every fee allows waivers", () => {
      expect(allFeesNote([FEE])).toBe("")
    })

    it("names the one fee that will be skipped, in the singular", () => {
      expect(allFeesNote([FEE, ACCESS])).toBe(
        "All fees skips Access fee — it doesn't allow waivers."
      )
    })

    it("turns plural on two", () => {
      expect(
        allFeesNote([FEE, ACCESS, { ...ACCESS, id: 10, name: "Levy" }])
      ).toBe("All fees skips Access fee, Levy — they don't allow waivers.")
    })
  })

  describe("a log entry's sub-line", () => {
    it("joins who and when with the drawn separator", () => {
      expect(
        logSubLine({ by: "A. Rivera", at: "2026-10-11T09:12:00+01:00" })
      ).toBe("A. Rivera · 11 Oct 2026")
    })

    /**
     * EACH SEGMENT GOES WITH ITS SEPARATOR. Both halves can be absent —
     * `by` for an operator deleted since the act, `at` for a row with no
     * stamp — and the canvas's own concatenation would print " · 11 Oct
     * 2026" or "A. Rivera · " for them, which reads as a broken renderer
     * rather than as a missing name.
     */
    it("drops the operator, keeping no separator", () => {
      expect(logSubLine({ by: null, at: "2026-10-11T09:12:00+01:00" })).toBe(
        "11 Oct 2026"
      )
      expect(logSubLine({ by: "   ", at: "2026-10-11T09:12:00+01:00" })).toBe(
        "11 Oct 2026"
      )
    })

    it("drops the moment, keeping no separator", () => {
      expect(logSubLine({ by: "A. Rivera", at: null })).toBe("A. Rivera")
    })

    /** An unreadable stamp is a missing one, not the string "Invalid Date". */
    it("drops a moment it cannot read", () => {
      expect(logSubLine({ by: "A. Rivera", at: "not a date" })).toBe(
        "A. Rivera"
      )
    })

    it("says nothing at all when it has neither", () => {
      expect(logSubLine({ by: null, at: null })).toBe("")
    })
  })

  describe("what the boxes accept", () => {
    it("upper-cases a code and drops everything else", () => {
      expect(sanitiseCode("early bird-26!")).toBe("EARLYBIRD26")
      expect(sanitiseCode("")).toBe("")
    })

    it("keeps a decimal point in an amount and nothing else", () => {
      expect(sanitiseAmount("₦1,250.50x")).toBe("1250.50")
    })

    it("keeps whole numbers whole", () => {
      expect(sanitiseWholeNumber("12.5")).toBe("125")
      expect(sanitiseWholeNumber("∞")).toBe("")
    })
  })
})
