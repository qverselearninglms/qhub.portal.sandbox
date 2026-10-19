import { describe, expect, it } from "vitest"

import {
  DISCOUNT_MODES,
  WAIVER_KINDS,
  WAIVER_PERCENTS,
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
  kind: "scholarship",
  reason: "State scholarship board",
  grantedByName: "A. Rivera",
  grantedAt: "2026-10-04T09:12:00+01:00",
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

describe("the vocabularies the server will accept", () => {
  it("offers only the four percentages Rule::in allows", () => {
    expect([...WAIVER_PERCENTS]).toEqual([25, 50, 75, 100])
  })

  it("names the two kinds and the two modes, lowercase", () => {
    expect([...WAIVER_KINDS]).toEqual(["scholarship", "waiver"])
    expect([...DISCOUNT_MODES]).toEqual(["pct", "flat"])

    for (const word of [...WAIVER_KINDS, ...DISCOUNT_MODES]) {
      expect(word).toBe(word.toLowerCase())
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
        kind: "waiver",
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
        kind: "waiver",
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
})
