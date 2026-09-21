import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import { paymentOutcome } from "@/modules/fee-management/payment-outcome"

/** A 200 from POST /fees/payments/verify/{reference}, with this status. */
const answered = (status: unknown) => ({
  status: "success" as const,
  data: {
    paymentId: 7,
    status,
    invoice: { id: 3, amountPaid: "0.00", status: "PENDING" },
  },
})

/** The same, held for a person to decide (PaymentService::verifyShape). */
const held = (status: unknown) => ({
  status: "success" as const,
  data: {
    paymentId: 7,
    status,
    held: true,
    reference: "PAY-46232-2026-000002",
    invoice: { id: 3, amountPaid: "0.00", status: "PENDING" },
  },
})

/**
 * The call rejected, as `apiClient` rejects it: an `ApiClientError` with the
 * HTTP status when the request reached the server, and none when it did not.
 */
const rejected = (error: { message: string; status?: number }) => ({
  status: "error" as const,
  data: undefined,
  error,
})

describe("paymentOutcome", () => {
  it("confirms a COMPLETED payment", () => {
    expect(paymentOutcome(answered("COMPLETED"))).toBe("confirmed")
  })

  it("takes a FAILED payment for a definite decline", () => {
    expect(paymentOutcome(answered("FAILED"))).toBe("failed")
  })

  it("keeps any other answer pending, including one it does not know", () => {
    expect(paymentOutcome(answered("PENDING"))).toBe("pending")
    expect(paymentOutcome(answered("REFUNDED"))).toBe("pending")
    expect(paymentOutcome(answered("SOMETHING_NEW"))).toBe("pending")
    expect(paymentOutcome(answered(undefined))).toBe("pending")
    // Only the exact status decides; a near miss is not a decline.
    expect(paymentOutcome(answered("failed"))).toBe("pending")
    expect(paymentOutcome(answered("completed"))).toBe("pending")
  })

  it("never takes a 4xx for a decline: the check did not complete", () => {
    // A 404 is no payment under this reference, not a failed one.
    expect(
      paymentOutcome(rejected({ message: "Payment not found.", status: 404 }))
    ).toBe("inconclusive")
    expect(
      paymentOutcome(
        rejected({
          message: "This payment does not belong to you.",
          status: 403,
        })
      )
    ).toBe("inconclusive")
    for (const status of [400, 401, 408, 409, 422, 429]) {
      expect(paymentOutcome(rejected({ message: "Refused", status }))).toBe(
        "inconclusive"
      )
    }
  })

  it("never takes a 5xx for a decline", () => {
    for (const status of [500, 502, 503, 504]) {
      expect(
        paymentOutcome(
          rejected({ message: `Server error (${status})`, status })
        )
      ).toBe("inconclusive")
    }
  })

  it("never takes the network or a timeout for a decline", () => {
    expect(paymentOutcome(rejected({ message: "Network Error" }))).toBe(
      "inconclusive"
    )
    expect(
      paymentOutcome(rejected({ message: "timeout of 10000ms exceeded" }))
    ).toBe("inconclusive")
  })

  it("reads a hold before the status it answers under", () => {
    // A held payment is PENDING with `held` true beside it
    // (PaymentService::verifyShape); read status-first it would show the
    // bare "pending" bundle 66 forbids.
    expect(paymentOutcome(held("PENDING"))).toBe("held")
    // Only `held` true is a hold; nothing else is read as one.
    expect(paymentOutcome(answered("PENDING"))).toBe("pending")
    expect(paymentOutcome({ status: "success", data: { held: false } })).toBe(
      "pending"
    )
    expect(paymentOutcome({ status: "success", data: { held: "yes" } })).toBe(
      "pending"
    )
    // An unsettled call still decides nothing, held flag or not.
    expect(paymentOutcome({ status: "pending", data: undefined })).toBe(
      "inconclusive"
    )
  })

  it("decides nothing before the call has settled", () => {
    expect(paymentOutcome({ status: "idle", data: undefined })).toBe(
      "inconclusive"
    )
    expect(paymentOutcome({ status: "pending", data: undefined })).toBe(
      "inconclusive"
    )
  })
})

/**
 * The panel draws each state from paymentOutcome(), and decides nothing on
 * its own. This suite has no JSX runner (vitest.config.ts), so nothing renders
 * the panel; this guards that it still asks the helper, and has not gone back
 * to reading the error's status or the payment's status itself.
 */
describe("the payment callback panel", () => {
  const source = readFileSync(
    path.resolve(
      process.cwd(),
      "src/modules/fee-management/components/student/payment-status-panel.tsx"
    ),
    "utf8"
  )
  const code = source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

  it("asks paymentOutcome() what the check decided", () => {
    expect(code).toContain("const outcome = paymentOutcome(verify)")
    expect(code).toContain('const isCompleted = outcome === "confirmed"')
    expect(code).toContain('const isDefinitelyFailed = outcome === "failed"')
  })

  it("draws the answered states only for an answer that is not a decline", () => {
    expect(code).toMatch(
      /if \(\s*verify\.isSuccess &&\s*\(outcome === "confirmed" \|\| outcome === "pending" \|\| outcome === "held"\)\s*\)/
    )
  })

  it("gives a held payment the ruled sentence, not the pending one", () => {
    // D-36(1): bundle 66's held copy applies to this panel too. "Your
    // balance will update shortly" is not true of a held payment, which is
    // the bare "pending" the ruling forbids.
    expect(code).toContain('const isHeld = outcome === "held"')
    expect(code).toContain("heldPayerLine(verify.data.reference ?? reference)")
  })

  it("reads neither the error's status nor the payment's status itself", () => {
    expect(code).not.toMatch(/\berrorStatus\b/)
    expect(code).not.toMatch(/verify\.error\b/)
    expect(code).not.toMatch(/"COMPLETED"|"FAILED"|"PENDING"/)
    expect(code).not.toMatch(/\bverify\.isError\b/)
    expect(code).not.toMatch(/>=\s*400|<\s*500/)
  })

  it("keeps every state's words as they were", () => {
    for (const words of [
      '"Payment Confirmed"',
      '"Payment Pending"',
      '"Your payment has been verified and applied to your invoice."',
      '"Your payment was received but is still being processed. Your balance will update shortly."',
      '"Payment Failed"',
      '"Verification Inconclusive"',
      '"Your payment was not completed. You have not been charged."',
      "\"We're still confirming your payment. If you were charged, your balance will update shortly. Contact support if this doesn't resolve in a few minutes.\"",
    ]) {
      expect(code).toContain(words)
    }
  })
})
