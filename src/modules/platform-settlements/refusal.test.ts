import { describe, expect, it } from "vitest"

import { ApiClientError } from "@/lib/clients/apiClient"
import {
  isSettlementRefusalCode,
  settlementRefusal,
} from "@/modules/platform-settlements/refusal"

/**
 * A refusal as it reaches a caller: `apiClient` normalises the response into
 * an `ApiClientError` carrying the whole body on `.data`, and the body's
 * top-level `message` on `.message`.
 */
function refused(status: number, code: string, message: string) {
  return new ApiClientError(message, undefined, status, {
    message,
    error: { code },
  })
}

describe("narrowing a settlement refusal", () => {
  it("returns the code and the server's own sentence", () => {
    const refusal = settlementRefusal(
      refused(
        403,
        "STATEMENT_ISSUER_CANNOT_REMIT",
        "You issued this statement, so somebody else must record the transfer."
      )
    )

    expect(refusal).toEqual({
      code: "STATEMENT_ISSUER_CANNOT_REMIT",
      message:
        "You issued this statement, so somebody else must record the transfer.",
    })
  })

  it("narrows a 409 and a 422 the same way as a 403", () => {
    expect(
      settlementRefusal(refused(409, "STATEMENT_MONTH_NOT_OVER", "Not yet."))
        ?.code
    ).toBe("STATEMENT_MONTH_NOT_OVER")
    expect(
      settlementRefusal(
        refused(422, "STATEMENT_REFERENCE_TOO_LONG", "Too long.")
      )?.code
    ).toBe("STATEMENT_REFERENCE_TOO_LONG")
  })

  it("is null for a code this module does not own", () => {
    expect(settlementRefusal(refused(409, "ROLL_MOVED", "Re-preview."))).toBe(
      null
    )
  })

  it("is null for a failure that carried no envelope at all", () => {
    expect(settlementRefusal(new Error("Network Error"))).toBe(null)
    expect(settlementRefusal(null)).toBe(null)
  })

  it("keeps the code when the refusal carried no words, rather than inventing any", () => {
    const wordless = new ApiClientError("Conflict", undefined, 409, {
      error: { code: "STATEMENT_NOTHING_TO_REMIT" },
    })

    expect(settlementRefusal(wordless)).toEqual({
      code: "STATEMENT_NOTHING_TO_REMIT",
      message: null,
    })
  })

  /**
   * The revenue routes refuse with codes of their own, and they go through
   * this same narrowing rather than a second one — a caller switching on a
   * settlement refusal reaches them exhaustively.
   */
  it("narrows the two revenue refusals", () => {
    expect(
      settlementRefusal(
        refused(
          409,
          "REVENUE_NO_SCHOOL_RESPONDED",
          "No school responded, so there's nothing to export."
        )
      )?.code
    ).toBe("REVENUE_NO_SCHOOL_RESPONDED")
    expect(
      settlementRefusal(
        refused(422, "REVENUE_RANGE_TOO_LONG", "That span is too long.")
      )?.code
    ).toBe("REVENUE_RANGE_TOO_LONG")
  })

  /**
   * The same code the statements routes send as a 404. It arrives here as a
   * 422, and the narrowing does not read the status — which is what lets one
   * union serve both.
   */
  it("narrows STATEMENT_PERIOD_INVALID as a 422 as well as a 404", () => {
    expect(
      settlementRefusal(refused(422, "STATEMENT_PERIOD_INVALID", "Bad month."))
    ).toEqual({ code: "STATEMENT_PERIOD_INVALID", message: "Bad month." })
    expect(
      settlementRefusal(refused(404, "STATEMENT_PERIOD_INVALID", "Bad month."))
        ?.code
    ).toBe("STATEMENT_PERIOD_INVALID")
  })

  it("guards a bare string against the code list", () => {
    // Was `BURSARY_NO_CONTACT`, which the server has never sent. This test
    // was written from the same wrong source as the union it guards, so it
    // pinned the defect rather than catching it — the reason the new
    // assertions in schemas/index.test.ts are written against the strings
    // `rg -o 'BURSARY_[A-Z_]*' app/` returns and not against a ruling.
    expect(isSettlementRefusalCode("BURSARY_CONTACT_REQUIRED")).toBe(true)
    expect(isSettlementRefusalCode("BURSARY_NO_CONTACT")).toBe(false)
    expect(isSettlementRefusalCode("REVENUE_RANGE_TOO_LONG")).toBe(true)
    expect(isSettlementRefusalCode("REVENUE_RANGE_TOO_SHORT")).toBe(false)
    expect(isSettlementRefusalCode(null)).toBe(false)
  })

  /**
   * THE FOUR REFUND REFUSALS ARE RECOGNISED — asserted HERE and not at the
   * panel, because at the panel it is not a discriminating check.
   *
   * The surface renders `settlementRefusal(error)?.message ?? errorMessage(…)`,
   * and for a refusal that carries words BOTH arms produce the same
   * sentence — so a mounted assertion that the sentence appears passes
   * whether or not the code is in the registry. (It did: dropping all four
   * reddened nothing.) What a missing code actually costs is the TYPED
   * narrowing — `settlementRefusal` answers null, and any caller that
   * switches on the code to branch rather than just print is handed
   * nothing. That is what these assert.
   */
  it.each([
    "SETTLEMENT_REFUND_NOT_SETTLED",
    "SETTLEMENT_REFUND_ALREADY_RECORDED",
    "SETTLEMENT_REFUND_AMOUNT_INVALID",
    "SETTLEMENT_REFUND_EXCEEDS_PAYMENT",
  ])("recognises the refund refusal %s", (code) => {
    expect(isSettlementRefusalCode(code)).toBe(true)

    expect(settlementRefusal(refused(409, code, "Nope"))).toEqual({
      code,
      message: "Nope",
    })
  })

  /**
   * AND THE FOUR-EYES ONE, which is the odd name in the family: the server
   * spells it `STATEMENT_`, not `SETTLEMENT_`, and it arrives as a 403
   * where the other four are 409. A registry entry copying its siblings'
   * prefix would match nothing, silently.
   */
  it("recognises the four-eyes refusal under its STATEMENT_ prefix", () => {
    expect(isSettlementRefusalCode("STATEMENT_ISSUER_CANNOT_REFUND")).toBe(true)
    expect(isSettlementRefusalCode("SETTLEMENT_ISSUER_CANNOT_REFUND")).toBe(
      false
    )
  })
})
