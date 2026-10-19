import { describe, expect, it } from "vitest"

import { ApiClientError } from "@/lib/clients/apiClient"
import {
  gatewayRefusal,
  isGatewayRefusalCode,
} from "@/modules/platform-gateway/refusal"

/** A refusal as it reaches a caller, in the shape `apiClient` normalises to. */
function refused(status: number, code: string, message: string) {
  return new ApiClientError(message, undefined, status, {
    message,
    error: { code },
  })
}

describe("narrowing a gateway refusal", () => {
  /**
   * THE CODES ARE READ OFF THE CONTROLLER, not off a ruling or a canvas.
   * A misspelt code here is a NO-OP — the narrowing answers null and the
   * surface shows its generic line — which is exactly how three bursary
   * codes in the settlements module shipped wrong and stayed wrong behind a
   * test that had been written from the same bad source.
   */
  it("knows the two codes these routes answer with", () => {
    expect(isGatewayRefusalCode("INSTITUTION_OWNED_KEY")).toBe(true)
    expect(isGatewayRefusalCode("UNKNOWN_GATEWAY_KEY")).toBe(true)
  })

  it("does not claim codes these routes never send", () => {
    expect(isGatewayRefusalCode("INSTITUTION_OWNED")).toBe(false)
    expect(isGatewayRefusalCode("UNKNOWN_KEY")).toBe(false)
    expect(isGatewayRefusalCode(null)).toBe(false)
  })

  it("returns the code and the server's own sentence", () => {
    const refusal = gatewayRefusal(
      refused(
        422,
        "INSTITUTION_OWNED_KEY",
        "Merchant ID is the institution's own setting."
      )
    )

    expect(refusal?.code).toBe("INSTITUTION_OWNED_KEY")
    expect(refusal?.message).toBe(
      "Merchant ID is the institution's own setting."
    )
  })

  it("answers null for a failure that is not this module's", () => {
    // A 500, a dropped connection, or a refusal from elsewhere in the API.
    // The caller falls through to its generic handling rather than
    // switching on a code it does not have.
    expect(
      gatewayRefusal(refused(409, "STATEMENT_ALREADY_ISSUED", "no"))
    ).toBeNull()
    expect(gatewayRefusal(new Error("Network Error"))).toBeNull()
  })
})
