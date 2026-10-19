import { describe, expect, it } from "vitest"

import {
  adjustmentLogEntrySchema,
  DISCOUNT_MODES,
  WAIVER_KINDS,
  WAIVER_PERCENTS,
  DELETE_OUTCOMES,
  deleteDiscountCodeResultSchema,
  discountCodeSchema,
  grantWaiverSchema,
  issueDiscountCodeSchema,
  switchDiscountCodeSchema,
  waiverListSchema,
  waiverSchema,
} from "@/modules/platform-adjustments/schemas"

const WAIVER = {
  id: 1,
  matricNumber: "U/2026/001",
  feeTypeId: 3,
  feeName: "Tuition",
  coversEveryFee: false,
  percent: 50,
  kind: "Scholarship",
  reason: "State scholarship board",
  grantedByName: "A. Rivera",
  grantedAt: "2026-10-04T09:12:00+01:00",
  alreadyRegistered: false,
}

const CODE = {
  id: 2,
  code: "EARLYBIRD",
  feeTypeId: null,
  feeName: null,
  coversEveryFee: true,
  mode: "pct",
  value: "10%",
  maxUses: 0,
  timesUsed: 14,
  expiresOn: "2026-12-31",
  isActive: true,
  createdByName: "A. Rivera",
  createdAt: "2026-10-04T09:12:00+01:00",
}

describe("a waiver as the console reads it", () => {
  it("parses one granted against a single fee", () => {
    expect(waiverSchema.parse(WAIVER).percent).toBe(50)
  })

  /**
   * `feeTypeId` null means EVERY fee, and `coversEveryFee` says so in a
   * boolean — so no surface has to infer the meaning of a null.
   */
  it("parses one that covers every fee", () => {
    const parsed = waiverSchema.parse({
      ...WAIVER,
      feeTypeId: null,
      feeName: null,
      coversEveryFee: true,
    })

    expect(parsed.feeTypeId).toBeNull()
    expect(parsed.coversEveryFee).toBe(true)
  })

  /**
   * THE FIELD THE INDEX ADDS AND `row()` DOES NOT.
   *
   * `TenantWaiverService:158-160` folds it onto every row from one read of
   * the registered matrics, because asking per row would be a query per
   * waiver. Reading only `row()` misses it — which is exactly what happened
   * when this schema was first written.
   */
  it("says whether the student has already registered", () => {
    expect(
      waiverSchema.parse({ ...WAIVER, alreadyRegistered: true })
        .alreadyRegistered
    ).toBe(true)
  })

  it("refuses a row that cannot say whether the waiver can still reach an invoice", () => {
    const { alreadyRegistered, ...rest } = WAIVER

    expect(alreadyRegistered).toBe(false)
    expect(() => waiverSchema.parse(rest)).toThrow()
  })

  it("parses one whose granter has no name on the row", () => {
    expect(
      waiverSchema.parse({ ...WAIVER, grantedByName: null }).grantedByName
    ).toBeNull()
  })

  /** The list is WRAPPED, unlike the settlements routes beside it. */
  it("reads the list through its envelope", () => {
    const parsed = waiverListSchema.parse({
      data: [WAIVER],
      meta: { total: 1 },
    })

    expect(parsed.data).toHaveLength(1)
  })

  it("refuses a bare array where the envelope should be", () => {
    // The failure this guards is silent otherwise: a client that read the
    // body as an array would get `undefined` rows and draw an empty card.
    expect(() => waiverListSchema.parse([WAIVER])).toThrow()
  })
})

describe("a discount code as the console reads it", () => {
  it("parses one with no expiry and unlimited uses", () => {
    const parsed = discountCodeSchema.parse({
      ...CODE,
      expiresOn: null,
      maxUses: 0,
    })

    expect(parsed.maxUses).toBe(0)
    expect(parsed.expiresOn).toBeNull()
  })

  /**
   * 0 IS UNLIMITED, SO NULL IS NOT A VALUE THIS FIELD HAS.
   *
   * Asserting a 0 parses does not discriminate — a nullable field takes a
   * number too — so what is asserted is the null being REFUSED. The
   * distinction matters because a surface reading `maxUses ?? "unlimited"`
   * would print "unlimited" for a capped code the day the server started
   * sending null.
   */
  it("has no null between unlimited and capped", () => {
    expect(() => discountCodeSchema.parse({ ...CODE, maxUses: null })).toThrow()

    expect(discountCodeSchema.parse({ ...CODE, maxUses: 25 }).maxUses).toBe(25)
  })

  /**
   * `value` IS A DISPLAY STRING. `displayValue()` composes it server-side so
   * a percentage and a flat amount arrive already spelled correctly; a
   * surface doing arithmetic on it is reading the wrong field.
   */
  it("takes the value as the string the server spelled", () => {
    expect(discountCodeSchema.parse(CODE).value).toBe("10%")
    expect(
      discountCodeSchema.parse({ ...CODE, mode: "flat", value: "₦5,000" }).value
    ).toBe("₦5,000")
  })

  it("keeps a switched-off code", () => {
    expect(
      discountCodeSchema.parse({ ...CODE, isActive: false }).isActive
    ).toBe(false)
  })

  it("expires on a day and not at an instant", () => {
    // A bare Y-m-d: attaching a time would expire the code at a different
    // moment in every zone the console is read from.
    expect(discountCodeSchema.parse(CODE).expiresOn).toBe("2026-12-31")
  })
})

/**
 * ASKING FOR A CODE TO GO IS NOT ASKING FOR A DELETE.
 *
 * A USED code is switched off and kept — the record of who got a discount
 * has to survive — and only an unused one is removed. A surface that
 * assumed the word on the button would tell an operator a code is gone
 * while it sits switched off in the list below it.
 */
describe("what asking for a code to go actually did", () => {
  it("reports the code was switched off, with the count that saved it", () => {
    const parsed = deleteDiscountCodeResultSchema.parse({
      outcome: "switched_off",
      timesUsed: 14,
      code: { ...CODE, isActive: false },
    })

    expect(parsed.outcome).toBe("switched_off")
    expect(parsed.timesUsed).toBe(14)
  })

  it("reports a real delete, which leaves no code behind", () => {
    const parsed = deleteDiscountCodeResultSchema.parse({
      outcome: "deleted",
      timesUsed: 0,
      code: null,
    })

    expect(parsed.outcome).toBe("deleted")
    expect(parsed.code).toBeNull()
  })

  it("names the two outcomes the server can answer with", () => {
    expect([...DELETE_OUTCOMES]).toEqual(["deleted", "switched_off"])
  })

  /**
   * The schema is `.passthrough()`, so reading `outcome` back off a parsed
   * result proves nothing — an unnamed field survives the parse and reads
   * fine. What has to be asserted is the REQUIRED-ness: a body with no
   * outcome is a body a surface cannot act on, and it should throw rather
   * than hand back an object whose `outcome` is undefined.
   */
  it("refuses a result that does not say which path it took", () => {
    expect(() =>
      deleteDiscountCodeResultSchema.parse({ timesUsed: 0, code: null })
    ).toThrow()
  })
})

describe("the vocabularies the server will accept", () => {
  it("offers only the four percentages Rule::in allows", () => {
    expect([...WAIVER_PERCENTS]).toEqual([25, 50, 75, 100])
  })

  /**
   * TWO ENUMS IN ONE MODULE WITH OPPOSITE CASING, which is why this asserts
   * the literals rather than a rule about them.
   *
   * `FeeWaiver::KIND_SCHOLARSHIP` IS "Scholarship" — the constant is the
   * capitalised word, the controller validates `Rule::in` against it, and
   * the row comes back carrying the string the card prints. The modes beside
   * it really are lowercase. This file had the kinds lowercase first, by
   * analogy with the modes, which would have sent a value the server 422s —
   * and the test written alongside it asserted the wrong thing in a loop,
   * the same shape as the three bursary codes.
   */
  it("names the two kinds capitalised and the two modes lowercase", () => {
    expect([...WAIVER_KINDS]).toEqual(["Scholarship", "Waiver"])
    expect([...DISCOUNT_MODES]).toEqual(["pct", "flat"])

    // Said as literals AND as the property, so a sweep that "normalised"
    // one of them has to fail twice.
    for (const kind of WAIVER_KINDS) {
      expect(kind).toBe(kind[0]!.toUpperCase() + kind.slice(1))
      expect(kind).not.toBe(kind.toLowerCase())
    }

    for (const mode of DISCOUNT_MODES) {
      expect(mode).toBe(mode.toLowerCase())
    }
  })
})

describe("the outbound payloads", () => {
  it("lets a blank reason through to its designed refusal", () => {
    // The server refuses emptiness with a TYPED code carrying drawn copy. A
    // `min(1)` here would swallow that and show a sentence nobody wrote.
    expect(() =>
      grantWaiverSchema.parse({
        matricNumber: "U/2026/001",
        feeTypeId: null,
        percent: 50,
        kind: "Waiver",
        reason: "",
      })
    ).not.toThrow()
  })

  it("still refuses a waiver with no matric at all", () => {
    expect(() =>
      grantWaiverSchema.parse({
        matricNumber: "",
        feeTypeId: null,
        percent: 50,
        kind: "Waiver",
        reason: "x",
      })
    ).toThrow()
  })

  it("keeps the optional code keys optional", () => {
    expect(
      issueDiscountCodeSchema.parse({
        code: "X",
        feeTypeId: null,
        mode: "pct",
        value: 10,
      })
    ).toEqual({ code: "X", feeTypeId: null, mode: "pct", value: 10 })
  })

  it("switches on a boolean and nothing else", () => {
    expect(switchDiscountCodeSchema.parse({ isActive: false })).toEqual({
      isActive: false,
    })
    expect(() => switchDiscountCodeSchema.parse({})).toThrow()
  })

  describe("an adjustment log entry", () => {
    const ENTRY = {
      id: 91,
      sentence: "Scholarship added · U/2026/001 · 50% Tuition · Board",
      action: "WAIVER_GRANTED",
      by: "A. Rivera",
      at: "2026-10-11T09:12:00+01:00",
    }

    it("takes a row whole", () => {
      expect(adjustmentLogEntrySchema.parse(ENTRY)).toMatchObject(ENTRY)
    })

    /**
     * BOTH NULLS ARE REAL. `by` is null for an act whose operator has since
     * been deleted and `at` for a row with no `created_at` — the service
     * declares them nullable for exactly those, so a schema that refused
     * either would blank the whole card over one old row.
     */
    it("takes a row whose operator is gone and whose moment is missing", () => {
      expect(
        adjustmentLogEntrySchema.parse({ ...ENTRY, by: null, at: null })
      ).toMatchObject({ by: null, at: null })
    })

    /**
     * AND THE SENTENCE IS NOT NULLABLE, asserted as the REFUSAL rather than
     * as a read: the schema passes unknown keys through, so parsing a row
     * that HAS a sentence proves nothing about a row that does not.
     *
     * The server composes it from a registry that answers null only for an
     * action it does not know, and the query asks for none of those — so a
     * null here is a contract break, and a card printing one blank row
     * silently is how it would otherwise arrive.
     */
    it("refuses a row with no sentence", () => {
      expect(
        adjustmentLogEntrySchema.safeParse({ ...ENTRY, sentence: null }).success
      ).toBe(false)

      const { sentence: _dropped, ...without } = ENTRY

      expect(adjustmentLogEntrySchema.safeParse(without).success).toBe(false)
    })
  })
})
