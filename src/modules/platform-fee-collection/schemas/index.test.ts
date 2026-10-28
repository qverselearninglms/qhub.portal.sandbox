import { describe, expect, it } from "vitest"

import {
  accessRateMinorSchema,
  bankAccountNumberSchema,
  collectionModeSchema,
  updateFeeCollectionSchema,
  wayToPaySchema,
} from "@/modules/platform-fee-collection/schemas"

/**
 * WHAT THE FEE-COLLECTION FORM REFUSES, AND IN WHOSE WORDS.
 *
 * ===================================================================
 * THE SENTENCES ARE WRITTEN OUT HERE AND NOT IMPORTED
 * ===================================================================
 * Asserting `issues[0].message === SAY_ACCOUNT_NUMBER` would pass whatever
 * that constant said, including a "clearer" rewrite or a straight hyphen
 * where the canvas draws an em dash — the assertion and the subject would be
 * the same string. So the drawn copy is spelled out below, once, with its
 * punctuation, and the dash is additionally pinned by codepoint. A copy edit
 * in `../schemas` reddens here.
 *
 * The two spellings come from `Fee Collection.dc.html:39` and are held by
 * `PlatformTenantFeeCollectionController` as `SAY_ACCOUNT_NUMBER` and
 * `SAY_A_WAY_TO_PAY`.
 */
const DRAWN_ACCOUNT_NUMBER =
  "Enter the 10-digit account number — students copy it from their app."

const DRAWN_A_WAY_TO_PAY = "Keep at least one way to pay."

const firstMessage = (result: {
  success: boolean
  error?: unknown
}): string => {
  const error = (result as { error?: { issues: Array<{ message: string }> } })
    .error

  return error === undefined ? "" : error.issues[0].message
}

describe("the bursary account number", () => {
  /** A NUBAN is ten digits. The server takes it as a string, never a number. */
  it("accepts exactly ten digits", () => {
    expect(bankAccountNumberSchema.parse("1012345678")).toBe("1012345678")
  })

  it("accepts ten digits that begin with a zero", () => {
    expect(bankAccountNumberSchema.parse("0012345678")).toBe("0012345678")
  })

  it("refuses nine digits in the drawn words", () => {
    const result = bankAccountNumberSchema.safeParse("101234567")

    expect(result.success).toBe(false)
    expect(firstMessage(result)).toBe(DRAWN_ACCOUNT_NUMBER)
  })

  it("refuses eleven digits in the drawn words", () => {
    const result = bankAccountNumberSchema.safeParse("10123456789")

    expect(result.success).toBe(false)
    expect(firstMessage(result)).toBe(DRAWN_ACCOUNT_NUMBER)
  })

  /**
   * TEN CHARACTERS IS NOT TEN DIGITS, which is the mistake the regex is for:
   * the length check alone would pass this, and the controller carries both
   * rules with the same sentence on each for the same reason.
   */
  it("refuses ten characters that are not all digits, in the drawn words", () => {
    const result = bankAccountNumberSchema.safeParse("10123A5678")

    expect(result.success).toBe(false)
    expect(firstMessage(result)).toBe(DRAWN_ACCOUNT_NUMBER)
  })

  it("refuses a grouped or spaced number, in the drawn words", () => {
    const result = bankAccountNumberSchema.safeParse("101 234 567")

    expect(result.success).toBe(false)
    expect(firstMessage(result)).toBe(DRAWN_ACCOUNT_NUMBER)
  })

  /** The sentence is drawn with an em dash, not a hyphen. */
  it("says it with the drawn em dash", () => {
    expect(firstMessage(bankAccountNumberSchema.safeParse("1"))).toContain("—")
    expect(firstMessage(bankAccountNumberSchema.safeParse("1"))).not.toContain(
      " - "
    )
  })

  /** Clearing the account is sendable; the mode is what requires it. */
  it("lets the whole field be cleared on the PUT", () => {
    const result = updateFeeCollectionSchema.safeParse({
      bankAccountNumber: null,
    })

    expect(result.success).toBe(true)
  })
})

describe("the access rate, in minor units", () => {
  /**
   * ZERO IS A REAL ARRANGEMENT — a school Qverse has waived the access charge
   * for — and the ceiling is the controller's `max:100000000`.
   */
  it("accepts zero", () => {
    expect(accessRateMinorSchema.parse(0)).toBe(0)
  })

  it("accepts the drawn default of 750000 kobo", () => {
    expect(accessRateMinorSchema.parse(750_000)).toBe(750_000)
  })

  it("refuses a negative amount", () => {
    expect(accessRateMinorSchema.safeParse(-1).success).toBe(false)
  })

  /**
   * A FRACTION OF A KOBO IS NOT MONEY. The field is the smallest unit there
   * is, so `7500.5` is a naira figure that reached the wrong field — most
   * likely a naira amount that was never multiplied up.
   */
  it("refuses a non-integer", () => {
    expect(accessRateMinorSchema.safeParse(750_000.5).success).toBe(false)
  })

  it("refuses an amount above the controller's ceiling", () => {
    expect(accessRateMinorSchema.safeParse(100_000_001).success).toBe(false)
  })

  it("refuses a numeric string, because the server wants an integer", () => {
    expect(accessRateMinorSchema.safeParse("750000").success).toBe(false)
  })
})

describe("the three closed sets", () => {
  it("takes each drawn mode", () => {
    expect(collectionModeSchema.parse("qverse")).toBe("qverse")
    expect(collectionModeSchema.parse("manual")).toBe("manual")
    expect(collectionModeSchema.parse("api")).toBe("api")
  })

  /**
   * `Rule::in(CollectionModes::ALL)` is a 422 for anything else, so offering
   * one would be offering a refusal. "gateway" is the kind of near-miss a
   * surface invents: it is what the money goes through on `qverse`, and it is
   * not a mode.
   */
  it("refuses a mode the server does not have", () => {
    expect(collectionModeSchema.safeParse("gateway").success).toBe(false)
    expect(
      updateFeeCollectionSchema.safeParse({ mode: "gateway" }).success
    ).toBe(false)
  })

  it("takes each drawn way to pay", () => {
    expect(wayToPaySchema.parse("transfer")).toBe("transfer")
    expect(wayToPaySchema.parse("cash")).toBe("cash")
    expect(wayToPaySchema.parse("pos")).toBe("pos")
  })

  /**
   * `card` is the near-miss here: the bursary takes POS, and `QVCollect`
   * itself grows `api` and `list` as METHOD LABELS for where a payment came
   * from — neither of which is a way a student may be told to pay.
   */
  it("refuses a way to pay the server does not have", () => {
    expect(wayToPaySchema.safeParse("card").success).toBe(false)
    expect(
      updateFeeCollectionSchema.safeParse({ waysToPay: ["transfer", "card"] })
        .success
    ).toBe(false)
  })

  it("takes a full set of ways to pay", () => {
    const result = updateFeeCollectionSchema.parse({
      waysToPay: ["transfer", "cash", "pos"],
    })

    expect(result.waysToPay).toEqual(["transfer", "cash", "pos"])
  })

  /**
   * THE EMPTIED SET, refused in the drawn words before anything is sent —
   * the same refusal the server answers as `COLLECTION_NO_WAY_TO_PAY`.
   */
  it("refuses an emptied set in the drawn words", () => {
    const result = updateFeeCollectionSchema.safeParse({ waysToPay: [] })

    expect(result.success).toBe(false)
    expect(firstMessage(result)).toBe(DRAWN_A_WAY_TO_PAY)
  })
})

describe("the PUT body", () => {
  /** Every rule is `sometimes`: one chip's click sends one key. */
  it("accepts a body carrying one key", () => {
    expect(updateFeeCollectionSchema.parse({ mode: "manual" })).toEqual({
      mode: "manual",
    })
  })

  it("accepts an empty body, as the server does", () => {
    expect(updateFeeCollectionSchema.parse({})).toEqual({})
  })

  it("refuses an access way the server does not have", () => {
    expect(
      updateFeeCollectionSchema.safeParse({ accessVia: "card" }).success
    ).toBe(false)
  })

  it("keeps the bank name within the column", () => {
    expect(
      updateFeeCollectionSchema.safeParse({ bankName: "x".repeat(121) }).success
    ).toBe(false)
    expect(
      updateFeeCollectionSchema.safeParse({ bankAccountName: "x".repeat(161) })
        .success
    ).toBe(false)
  })
})
