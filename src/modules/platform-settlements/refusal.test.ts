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

  it("guards a bare string against the code list", () => {
    expect(isSettlementRefusalCode("BURSARY_NO_CONTACT")).toBe(true)
    expect(isSettlementRefusalCode("BURSARY_NO_CONTACTS")).toBe(false)
    expect(isSettlementRefusalCode(null)).toBe(false)
  })
})
