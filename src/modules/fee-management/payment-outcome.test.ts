import { readFileSync } from "node:fs"
import path from "node:path"

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  GATEWAY_REFUND_REASON,
  REFUNDED_PAYER_LINE_WITHOUT_FIGURE,
  heldPayerLine,
  isGatewayRefund,
  paymentOutcome,
  refundedPayerLine,
} from "@/modules/fee-management/payment-outcome"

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
const held = (status: unknown, heldReason: unknown = ["amount"]) => ({
  status: "success" as const,
  data: {
    paymentId: 7,
    status,
    held: true,
    heldReason,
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
      /if \(\s*verify\.isSuccess &&\s*\(outcome === "confirmed" \|\|\s*outcome === "pending" \|\|\s*outcome === "held" \|\|\s*outcome === "refunded"\)\s*\)/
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

/**
 * Bundle 67 ruling 11 (README:1481-1483): "Gateway refunds: payer state
 * 'Refunded — ₦{n} went back to your card on {date}. The fee is open
 * again.'". It overturns D-34, which ruled that a Credo refund showed the
 * payer the bundle 66 held copy — a sentence that tells the payer of money
 * the gateway has already sent back that their registry is holding it for
 * review and they will hear back.
 */
describe("a hold Credo reports refunded", () => {
  /** A held answer whose reason is the refund, as verifyShape() sends it. */
  const refund = (
    refundedMinor: number | null,
    refundedAt: string | null,
    reason: string[] = [GATEWAY_REFUND_REASON]
  ) => ({
    status: "success" as const,
    data: {
      paymentId: 7,
      status: "PENDING",
      held: true,
      heldReason: reason,
      reference: "PAY-46232-2026-000002",
      refundedMinor,
      refundedAt,
      currency: "NGN",
      invoice: { id: 3, amountPaid: "0.00", status: "PENDING" },
    },
  })

  beforeEach(() => {
    // The date form carries its year only once the year is not the current
    // Lagos one, so "now" is pinned rather than read off the wall.
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-09-22T09:00:00.000Z"))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("is its own outcome, not the held one", () => {
    expect(
      paymentOutcome(refund(4_500_000, "2026-09-22T16:33:41.000000Z"))
    ).toBe("refunded")
  })

  it("is read off the reason, never off the figure", () => {
    // A refund Credo has only QUEUED is a real gateway_refund hold that
    // carries neither fact (PaymentService::gatewayRefundFacts). A
    // truthiness test on the money would put that payer back behind the
    // held sentence, which is the thing ruling 11 forbids.
    expect(paymentOutcome(refund(null, null))).toBe("refunded")
  })

  it("reads the reason by containment, as the server refuses by", () => {
    // PaymentService::refundHeldPayment tests for CONTAINMENT: "a refund
    // alongside anything else is still a refund that has already happened".
    expect(
      paymentOutcome(
        refund(4_500_000, "2026-09-22T16:33:41.000000Z", [
          "currency",
          GATEWAY_REFUND_REASON,
        ])
      )
    ).toBe("refunded")
    expect(isGatewayRefund(["businessRef", GATEWAY_REFUND_REASON])).toBe(true)
    expect(isGatewayRefund([GATEWAY_REFUND_REASON])).toBe(true)
  })

  it("leaves every other hold exactly where it was", () => {
    expect(paymentOutcome(held("PENDING"))).toBe("held")
    expect(paymentOutcome(held("PENDING", ["currency"]))).toBe("held")
    expect(paymentOutcome(held("PENDING", ["overpayment"]))).toBe("held")
    expect(paymentOutcome(held("PENDING", []))).toBe("held")
    expect(paymentOutcome(held("PENDING", undefined))).toBe("held")
    // Nothing shaped like the reason but not it is read as one.
    expect(isGatewayRefund("gateway_refund")).toBe(false)
    expect(isGatewayRefund(["gateway refund"])).toBe(false)
    expect(isGatewayRefund(["GATEWAY_REFUND"])).toBe(false)
    expect(isGatewayRefund(null)).toBe(false)
    expect(isGatewayRefund(undefined)).toBe(false)
    // And the held sentence itself is untouched by this ruling.
    expect(heldPayerLine("PAY-88412")).toBe(
      "We received a payment but the amount doesn't match this fee. Nobody loses money: your registry has it for review and you'll hear back — reference PAY-88412."
    )
  })

  it("says the ruling's sentence, word for word", () => {
    expect(
      refundedPayerLine(4_500_000, "2026-09-22T16:33:41.000000Z", "NGN")
    ).toBe(
      "Refunded — ₦45,000 went back to your card on 22 Sep. The fee is open again."
    )
  })

  it("prints the server's figure to the kobo, and its own currency", () => {
    // A hold exists BECAUSE Credo's figure is not the round one the fee
    // bills, so the refund's is exact (formatExact, the Held payments
    // card's own helper) — rounded it would quote the payer a sum their
    // bank never showed them.
    expect(
      refundedPayerLine(4_499_975, "2026-09-22T16:33:41.000000Z", "NGN")
    ).toBe(
      "Refunded — ₦44,999.75 went back to your card on 22 Sep. The fee is open again."
    )
    // ₦ because the payment was in naira, never because the ruling's
    // example was.
    expect(
      refundedPayerLine(100_050, "2026-09-22T16:33:41.000000Z", "USD")
    ).toBe(
      "Refunded — $1,000.50 went back to your card on 22 Sep. The fee is open again."
    )
  })

  it("dates the refund on the Lagos clock, and carries the year when it is not this one", () => {
    // 23:30Z is already the next day in Lagos (WAT is UTC+1).
    expect(
      refundedPayerLine(4_500_000, "2026-09-22T23:30:41.000000Z", "NGN")
    ).toBe(
      "Refunded — ₦45,000 went back to your card on 23 Sep. The fee is open again."
    )
    expect(
      refundedPayerLine(4_500_000, "2025-10-02T08:00:00.000000Z", "NGN")
    ).toBe(
      "Refunded — ₦45,000 went back to your card on 2 Oct 2025. The fee is open again."
    )
  })

  it("invents no figure and no date where the server sends none", () => {
    // Ruling 11 draws no form for a refund Credo has only queued, or one
    // whose amount cannot be read, so the clause that would carry the
    // missing fact is withheld and the ruling's other two assertions stand.
    expect(REFUNDED_PAYER_LINE_WITHOUT_FIGURE).toBe(
      "Refunded. The fee is open again."
    )
    // Queued: neither fact.
    expect(refundedPayerLine(null, null, "NGN")).toBe(
      REFUNDED_PAYER_LINE_WITHOUT_FIGURE
    )
    // Unreadable amount: a real date, no figure.
    expect(refundedPayerLine(null, "2026-09-22T16:33:41.000000Z", "NGN")).toBe(
      REFUNDED_PAYER_LINE_WITHOUT_FIGURE
    )
    // A figure with no date to place it on.
    expect(refundedPayerLine(4_500_000, null, "NGN")).toBe(
      REFUNDED_PAYER_LINE_WITHOUT_FIGURE
    )
    // A date nothing can read is no date.
    expect(refundedPayerLine(4_500_000, "not a moment", "NGN")).toBe(
      REFUNDED_PAYER_LINE_WITHOUT_FIGURE
    )
    // A figure with no currency to name it in.
    expect(
      refundedPayerLine(4_500_000, "2026-09-22T16:33:41.000000Z", null)
    ).toBe(REFUNDED_PAYER_LINE_WITHOUT_FIGURE)
    // Never 0, never today, and never the amount the payer was BILLED.
    for (const line of [
      refundedPayerLine(null, null, "NGN"),
      refundedPayerLine(null, "2026-09-22T16:33:41.000000Z", "NGN"),
      refundedPayerLine(undefined, undefined, undefined),
    ]) {
      expect(line).not.toContain("₦0")
      expect(line).not.toContain("22 Sep")
      expect(line).not.toContain("₦")
      expect(line).not.toMatch(/\d/)
      expect(line).not.toContain("on .")
      expect(line).not.toContain("—")
    }
  })
})

/**
 * Ruling 11's payer half is rendered on BOTH surfaces a payer comes back
 * from Credo to, off the one helper, so the two cannot drift apart — which
 * is what payment-outcome.ts exists for. Neither surface has a JSX runner
 * (vitest.config.ts), so both are read as source.
 */
describe("the two payer surfaces", () => {
  const strip = (source: string) =>
    source
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

  const panel = strip(
    readFileSync(
      path.resolve(
        process.cwd(),
        "src/modules/fee-management/components/student/payment-status-panel.tsx"
      ),
      "utf8"
    )
  )
  const view = strip(
    readFileSync(
      path.resolve(
        process.cwd(),
        "src/app/(admission)/components/PaymentVerificationView.tsx"
      ),
      "utf8"
    )
  )

  it("gives the refunded payer ruling 11's sentence on the callback panel", () => {
    expect(panel).toContain('const isRefunded = outcome === "refunded"')
    expect(panel).toMatch(
      /refundedPayerLine\(\s*verify\.data\.refundedMinor,\s*verify\.data\.refundedAt,\s*verify\.data\.currency\s*\)/
    )
    // The heading is suppressed for it as it is for a hold: ruling 11 draws
    // a sentence and no heading.
    expect(panel).toContain("{!isHeld && !isRefunded && (")
  })

  it("gives the refunded payer ruling 11's sentence on the verify page", () => {
    expect(view).toContain(
      "const refunded = data?.held === true && isGatewayRefund(data.heldReason)"
    )
    expect(view).toMatch(
      /refundedPayerLine\(\s*data\.refundedMinor,\s*data\.refundedAt,\s*data\.currency\s*\)/
    )
  })

  it("keeps the held sentence for every other hold, on both", () => {
    expect(panel).toContain("heldPayerLine(verify.data.reference ?? reference)")
    expect(view).toContain("heldPayerLine(data.ourReference)")
  })

  it("writes neither sentence out by hand", () => {
    for (const source of [panel, view]) {
      expect(source).not.toContain("went back to your card")
      expect(source).not.toContain("The fee is open again")
      // No surface works out money or a date of its own: both figures are
      // the server's (PaymentService::gatewayRefundFacts).
      expect(source).not.toContain("/ 100")
      expect(source).not.toContain("toLocaleDateString")
    }
  })

  it("never gates the refunded state on a figure being present", () => {
    // A refund Credo has only queued carries no figure; gated on the money,
    // that payer would read the held sentence instead. The branch turns on
    // the reason alone, and the money is mentioned exactly once on each
    // surface — as the argument it is handed to the helper as, which is the
    // only mention that is not a gate.
    expect(panel).toMatch(/\{isRefunded\s*\?\s*refundedPayerLine\(/)
    expect(view).toMatch(/\{refunded\s*\?\s*refundedPayerLine\(/)

    for (const source of [panel, view]) {
      expect(source.match(/refundedMinor/g)).toHaveLength(1)
      expect(source.match(/refundedAt/g)).toHaveLength(1)
      expect(source).not.toMatch(/if\s*\(\s*\w*\.?refundedMinor\s*\)/)
      expect(source).not.toMatch(/refundedMinor\s*(!==|!=)\s*null\s*\?/)
      expect(source).not.toMatch(/refundedMinor\s*&&/)
    }
  })
})
