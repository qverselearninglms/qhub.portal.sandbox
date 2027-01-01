import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The admission payments' gateway calls.
 *
 * Each initiate names the admission callback page on this portal's origin,
 * so Credo returns the payer to verify-payments/page.tsx. That page verifies
 * every fee type through one call on the reference alone — Credo's callback
 * carries its transRef and no documented amount — and shows what the API
 * answered.
 */
const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get, post },
  createApiQueryOptions: <T>(options: T) => options,
  createApiMutationOptions: <T>(options: T) => options,
}))

import {
  VERIFY_FALLBACK_TITLE,
  VERIFY_NO_REFERENCE_TITLE,
  VERIFY_POLL_MS,
  VERIFY_POLL_SLOW_AFTER_MS,
  VERIFY_POLL_SLOW_MS,
  admissionKeys,
  admissionQueryOptions,
  admissionService,
  feeBySlug,
  initiateFailureLine,
  tuitionCheckout,
  tuitionTerms,
  verifyRefetchInterval,
  verifyTitle,
} from "./admissionService"
import {
  PAYMENT_PENDING_LINE,
  heldPayerLine,
} from "@/modules/fee-management/payment-outcome"
import type {
  AdmissionStudent,
  FeeItem,
  FeeSchedule,
  PaymentVerificationResponse,
  TuitionInvoiceTerms,
} from "../types/admission"

const AUTH = { access_token: true }
const CALLBACK = "https://unilag.qhub.ng/verify-payments"

describe("the admission initiate calls", () => {
  beforeEach(() => {
    post.mockReset()
    post.mockResolvedValue({
      success: true,
      reference: "PAY-2026-000001",
      gateway_url: "https://pay.credodemo.com/abc",
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  const atPortal = () =>
    vi.stubGlobal("window", { location: { origin: "https://unilag.qhub.ng" } })

  it("the application fee names the admission callback page", async () => {
    atPortal()

    await admissionService.initiateApplicationPayment()

    expect(post).toHaveBeenCalledWith(
      "/fees/payments/application/initiate",
      { method: "GATEWAY", callbackUrl: CALLBACK },
      AUTH
    )
  })

  it("the acceptance fee names the admission callback page", async () => {
    atPortal()

    await admissionService.initiateAcceptanceFeePayment()

    expect(post).toHaveBeenCalledWith(
      "/fees/payments/acceptance/initiate",
      { method: "GATEWAY", callbackUrl: CALLBACK },
      AUTH
    )
  })

  it("tuition names the admission callback page and keeps its amount", async () => {
    atPortal()

    await admissionService.initiateTuitionPayment(97500)

    expect(post).toHaveBeenCalledWith(
      "/fees/payments/tuition/initiate",
      { method: "GATEWAY", amount: 97500, callbackUrl: CALLBACK },
      AUTH
    )
  })

  it("the whole balance sends no amount: the API charges the invoice's", async () => {
    atPortal()

    await admissionService.initiateTuitionPayment()
    await admissionService.initiateTuitionPayment(undefined)

    for (const [, body] of post.mock.calls) {
      expect(body).toEqual({ method: "GATEWAY", callbackUrl: CALLBACK })
      expect(Object.keys(body)).not.toContain("amount")
    }
  })

  it("leaves callbackUrl out when there is no browser origin", async () => {
    await admissionService.initiateApplicationPayment()
    await admissionService.initiateTuitionPayment(97500)

    expect(JSON.parse(JSON.stringify(post.mock.calls[0][1]))).toEqual({
      method: "GATEWAY",
    })
    expect(JSON.parse(JSON.stringify(post.mock.calls[1][1]))).toEqual({
      method: "GATEWAY",
      amount: 97500,
    })
  })

  it("answers with the fields the payment sections read, unrenamed", async () => {
    atPortal()

    await expect(
      admissionService.initiateApplicationPayment()
    ).resolves.toEqual({
      success: true,
      reference: "PAY-2026-000001",
      gateway_url: "https://pay.credodemo.com/abc",
    })
  })
})

/**
 * What POST /fees/payments/verify/{reference} answers with
 * (PaymentService::verifyShape): the three keys it always had, and beside
 * them what bundle 66's verify page shows — the fee and its session for the
 * title, both references, whether the payment is held and what for, and what
 * this payment was charged in minor units.
 */
const apiVerify = (fields: Record<string, unknown> = {}) => ({
  paymentId: 9,
  status: "PENDING",
  reference: "PAY-46232-2026-000002",
  gatewayReference: "vs_abc123",
  held: false,
  heldSince: null,
  heldReason: [],
  fee: { name: "Acceptance Fee" },
  session: { name: "2026/2027" },
  amountMinor: 3_000_000,
  currency: "NGN",
  invoice: { id: 4, amountPaid: "0.00", status: "PENDING" },
  ...fields,
})

describe("admissionService.verifyPayment", () => {
  beforeEach(() => post.mockReset())

  it("verifies Credo's transRef, and shows what the API answered", async () => {
    post.mockResolvedValue(
      apiVerify({
        status: "COMPLETED",
        invoice: { id: 4, amountPaid: 10000, status: "PAID" },
      })
    )

    await expect(admissionService.verifyPayment("vs_abc123")).resolves.toEqual({
      success: true,
      status: "paid",
      apiStatus: "COMPLETED",
      reference: "vs_abc123",
      amount: 10000,
      message: "Payment verified successfully",
      ourReference: "PAY-46232-2026-000002",
      gatewayReference: "vs_abc123",
      held: false,
      heldSince: null,
      heldReason: [],
      fee: { name: "Acceptance Fee" },
      session: { name: "2026/2027" },
      amountMinor: 3_000_000,
      currency: "NGN",
    })
    expect(post).toHaveBeenCalledWith(
      "/fees/payments/verify/vs_abc123",
      undefined,
      AUTH
    )
  })

  it("verifies our own reference the same way", async () => {
    post.mockResolvedValue(apiVerify())

    await expect(
      admissionService.verifyPayment("PAY-46232-2026-000002")
    ).resolves.toMatchObject({ success: false, status: "pending", amount: 0 })
    expect(post).toHaveBeenCalledWith(
      "/fees/payments/verify/PAY-46232-2026-000002",
      undefined,
      AUTH
    )
  })

  it("sends a crafted reference as one encoded path segment", async () => {
    post.mockResolvedValue(apiVerify())

    await admissionService.verifyPayment("../../invoices/resolve")

    expect(post).toHaveBeenCalledWith(
      "/fees/payments/verify/..%2F..%2Finvoices%2Fresolve",
      undefined,
      AUTH
    )
  })

  it("gives a payment still being confirmed the ruled sentence, not its own", async () => {
    post.mockResolvedValue(apiVerify())

    const read = await admissionService.verifyPayment("vs_abc123")

    expect(read.status).toBe("pending")
    expect(read.held).toBe(false)
    expect(read.message).toBe(
      "Payment received — being confirmed. This usually takes a few minutes. You don't need to pay again; this page updates itself."
    )
    // The shipped line the ruling replaces is gone.
    expect(read.message).not.toContain("still pending confirmation")
  })

  it("reads the hold before the status: a held payment answers PENDING", async () => {
    post.mockResolvedValue(
      apiVerify({
        held: true,
        heldSince: "2026-09-18T10:15:00.000000Z",
        heldReason: ["amount"],
      })
    )

    const read = await admissionService.verifyPayment("vs_abc123")

    expect(read.status).toBe("held")
    expect(read.held).toBe(true)
    expect(read.heldSince).toBe("2026-09-18T10:15:00.000000Z")
    expect(read.heldReason).toEqual(["amount"])
    // Never the pending band's promise: nothing updates itself for a hold.
    expect(read.message).not.toBe(PAYMENT_PENDING_LINE)
  })

  it("names OUR reference in the held copy, never Credo's transRef", async () => {
    post.mockResolvedValue(apiVerify({ held: true, heldReason: ["amount"] }))

    const read = await admissionService.verifyPayment("vs_abc123")

    expect(read.message).toBe(
      "We received a payment but the amount doesn't match this fee. Nobody loses money: your registry has it for review and you'll hear back — reference PAY-46232-2026-000002."
    )
    expect(read.message).not.toContain("vs_abc123")
    expect(read.ourReference).toBe("PAY-46232-2026-000002")
  })

  it("holds a Credo refund the same way, and tells the payer nothing was lost", async () => {
    // D-34: the payer sees bundle 66's held copy for a gateway refund too.
    post.mockResolvedValue(
      apiVerify({ held: true, heldReason: ["gateway_refund"] })
    )

    const read = await admissionService.verifyPayment("vs_abc123")

    expect(read.status).toBe("held")
    expect(read.message).toBe(heldPayerLine("PAY-46232-2026-000002"))
    expect(read.message).toContain("Nobody loses money")
  })

  it("keeps an answer it does not know, without calling it still being confirmed", async () => {
    // W2-B66-4 starts writing REFUND_REQUESTED in this same wave, and
    // PaymentService::answeredFromDatabase() already short-circuits both
    // refund statuses, so the verify answers one. It is neither paid nor
    // declined, so it is kept in the unsettled bucket rather than dropped —
    // but the pending promise ("you don't need to pay again; this page
    // updates itself") is not true of a payment whose refund has been asked
    // for, and the status the API gave is carried so nothing says it.
    for (const status of ["REFUNDED", "REFUND_REQUESTED", "SOMETHING_NEW"]) {
      post.mockResolvedValue(apiVerify({ status }))

      const read = await admissionService.verifyPayment("vs_abc123")

      expect(read.success).toBe(false)
      expect(read.status).toBe("pending")
      expect(read.apiStatus).toBe(status)
      expect(read.message).toBeUndefined()
      expect(read.message).not.toBe(PAYMENT_PENDING_LINE)
    }
  })

  it("carries the API's own status beside the one it maps", async () => {
    post.mockResolvedValue(apiVerify())

    const read = await admissionService.verifyPayment("vs_abc123")

    expect(read.status).toBe("pending")
    expect(read.apiStatus).toBe("PENDING")
    expect(read.message).toBe(PAYMENT_PENDING_LINE)
  })

  it("is one query per reference, whatever the fee type", () => {
    const options = admissionQueryOptions.verifyPayment("vs_abc123")

    expect(options.queryKey).toEqual(admissionKeys.verifyPayment("vs_abc123"))
    expect(admissionKeys.verifyPayment("vs_abc123")).toEqual([
      "admission",
      "verify",
      "vs_abc123",
    ])
  })
})

/**
 * The verify page's title (bundle 66 ruling 2, README:1434-1436) with bundle
 * 67 ruling 10's corrections (README:1476-1480): the fee name reads in
 * sentence case, and the missing-reference state no longer borrows the
 * generic "Payment Verification" that D-36(2) had left it. The generic title
 * is kept only where the answer itself names no fee.
 */
describe("a payment the gateway could not confirm", () => {
  beforeEach(() => post.mockReset())

  it("carries the ruled sentence and not the pending promise", async () => {
    post.mockResolvedValue(apiVerify({ status: "PENDING", unconfirmed: true }))

    const answer = await admissionService.verifyPayment("PAY-1")

    /* THE RULED STRING, CHARACTER FOR CHARACTER. chidiagu's ruling of
       31 December; the server ships the same literal, so a drift on either
       side is a drift between what two surfaces tell the same payer. */
    expect(answer.message).toBe(
      "We can't confirm your payment yet. If you've already paid, don't pay again. We're still checking, so please look back in a few minutes."
    )

    /* AND NOT the pending promise, whose first two words are the claim we
       cannot make. */
    expect(answer.message).not.toContain("Payment received")
    expect(answer.unconfirmed).toBe(true)
  })

  it("is still a pending answer, so it is neither a success nor a decline", async () => {
    post.mockResolvedValue(apiVerify({ status: "PENDING", unconfirmed: true }))

    const answer = await admissionService.verifyPayment("PAY-1")

    /* The decline branch keys on status "failed" and the success branch on
       `success`; this answer must miss both, or the payer is shown a red
       "Payment Failed" and a button that sends them back to pay again. */
    expect(answer.success).toBe(false)
    expect(answer.status).toBe("pending")
    expect(answer.apiStatus).toBe("PENDING")
  })

  it("leaves an ordinary pending answer exactly as it was", async () => {
    post.mockResolvedValue(apiVerify({ status: "PENDING" }))

    const answer = await admissionService.verifyPayment("PAY-1")

    /* The flag is absent, not false, so nothing comparing a whole verify
       answer has to learn a key for the case that is not happening. */
    expect(answer.unconfirmed).toBeUndefined()
    expect(answer.message).toContain("Payment received")
  })
})

describe("verifyTitle", () => {
  const answered = (
    fields: Partial<PaymentVerificationResponse> = {}
  ): PaymentVerificationResponse =>
    ({
      success: false,
      status: "pending",
      apiStatus: "PENDING",
      reference: "vs_abc123",
      amount: 0,
      ourReference: "PAY-46232-2026-000002",
      gatewayReference: "vs_abc123",
      held: false,
      heldSince: null,
      heldReason: [],
      fee: { name: "Acceptance Fee" },
      session: { name: "2026/2027" },
      amountMinor: 3_000_000,
      currency: "NGN",
      ...fields,
    }) as PaymentVerificationResponse

  it("names the fee and its session", () => {
    expect(verifyTitle(answered())).toBe(
      "Verifying: Acceptance fee — 2026/2027"
    )
  })

  it("sentence-cases the stored fee name", () => {
    // Ruling 10 (README:1476-1480) overturns D-36(2)'s "fee name as stored":
    // the API stores "Acceptance Fee" and the payer reads "Acceptance fee".
    expect(verifyTitle(answered())).toContain("Acceptance fee")
    expect(verifyTitle(answered())).not.toContain("Acceptance Fee")
  })

  it("leaves a proper noun the registry typed alone", () => {
    // "UNILAG" carries a capital past its first character, so it is the
    // registry's own word and is never lower-cased; only the ordinary words
    // around it move to sentence case.
    const unilag = verifyTitle(
      answered({ fee: { name: "UNILAG Acceptance" }, session: null })
    )

    expect(unilag).toContain("UNILAG")
    expect(unilag).toBe("Verifying: UNILAG acceptance")
  })

  it("raises a fee name the registry stored in lower case", () => {
    expect(
      verifyTitle(answered({ fee: { name: "acceptance fee" }, session: null }))
    ).toBe("Verifying: Acceptance fee")
  })

  it("names the fee alone where no session resolves", () => {
    // The ordinary case for an admission fee: neither the invoice, the fee
    // type nor the payer's admission names a session (D-36(2), which ruling
    // 10 leaves standing).
    expect(verifyTitle(answered({ session: null }))).toBe(
      "Verifying: Acceptance fee"
    )
    expect(verifyTitle(answered({ session: null }))).not.toContain("—")
  })

  it("keeps the generic title only where nothing names a fee", () => {
    expect(verifyTitle(undefined)).toBe(VERIFY_FALLBACK_TITLE)
    expect(verifyTitle(answered({ fee: { name: null } }))).toBe(
      VERIFY_FALLBACK_TITLE
    )
    expect(VERIFY_FALLBACK_TITLE).toBe("Payment Verification")
  })
})

/**
 * Ruling 10 (README:1476-1480) gives the no-reference state a title of its
 * own. D-36(2) had it borrowing "Payment Verification"; the ruling overturns
 * that, and the page must be reading the new constant, not the old one.
 */
describe("the verify page with no reference in the address", () => {
  const page = readFileSync(
    path.resolve(
      process.cwd(),
      "src",
      "app",
      "(admission)",
      "(routes)",
      "verify-payments",
      "page.tsx"
    ),
    "utf8"
  )

  it("carries the ruled title verbatim", () => {
    expect(VERIFY_NO_REFERENCE_TITLE).toBe("We can't find that payment")
  })

  it("shows it on the missing-reference state, not the generic title", () => {
    expect(page).toContain("title={VERIFY_NO_REFERENCE_TITLE}")
    expect(page).not.toContain("title={VERIFY_FALLBACK_TITLE}")
  })

  it("keeps the shipped body sentence, since no body is drawn", () => {
    // Ruling 10 describes the body ("names what to bring to the registry")
    // but no such string exists in the bundle or on any canvas. Owed back to
    // Design; the shipped sentence holds until it is drawn.
    expect(page).toContain(
      "No payment reference found. Please retry your payment."
    )
  })
})

/**
 * Ruling 10 maps the pending/held band to --warn-bg, its icon to --warn and
 * its BODY to --txt. The band and the icon already shipped on the yellow
 * classes those tokens map to; the body paragraph did too, and does not.
 */
describe("the pending band's tokens", () => {
  const view = readFileSync(
    path.resolve(
      process.cwd(),
      "src",
      "app",
      "(admission)",
      "components",
      "PaymentVerificationView.tsx"
    ),
    "utf8"
  )

  it("reads its sentence in the foreground colour", () => {
    expect(view).toContain('<p className="text-sm text-foreground">')
    expect(view).not.toContain(
      '<p className="text-sm text-yellow-600 dark:text-yellow-400">'
    )
  })

  it("leaves the band and the icon on the warn tokens", () => {
    expect(view).toContain("bg-yellow-100")
    expect(view).toContain(
      'className="mt-0.5 shrink-0 text-yellow-600 dark:text-yellow-400"'
    )
  })
})

/**
 * The pending band promises the page updates itself, so the query polls —
 * and stops the moment the answer can no longer change by itself.
 */
describe("verifyRefetchInterval", () => {
  const state = (
    data?: Partial<PaymentVerificationResponse>,
    status: "pending" | "error" | "success" = "success"
  ) => ({
    status,
    data:
      data === undefined
        ? undefined
        : ({
            success: false,
            status: "pending",
            apiStatus: "PENDING",
            reference: "vs_abc123",
            amount: 0,
            ourReference: "PAY-46232-2026-000002",
            gatewayReference: "vs_abc123",
            held: false,
            heldSince: null,
            heldReason: [],
            fee: { name: "Acceptance Fee" },
            session: null,
            amountMinor: 3_000_000,
            currency: "NGN",
            ...data,
          } as PaymentVerificationResponse),
  })

  it("asks again while the payment is still being confirmed", () => {
    expect(verifyRefetchInterval(state({}), 0)).toBe(VERIFY_POLL_MS)
    expect(VERIFY_POLL_MS).toBe(10_000)
  })

  it("stops on a held payment, whose status is still pending", () => {
    // The hold decides, not the status: a held payment answers PENDING, and
    // the API answers it from the database from here on anyway.
    expect(
      verifyRefetchInterval(state({ held: true, status: "held" }), 0)
    ).toBe(false)
    expect(verifyRefetchInterval(state({ held: true }), 0)).toBe(false)
  })

  it("stops once the payment is paid or declined", () => {
    expect(
      verifyRefetchInterval(
        state({ status: "paid", apiStatus: "COMPLETED", success: true }),
        0
      )
    ).toBe(false)
    expect(
      verifyRefetchInterval(state({ status: "failed", apiStatus: "FAILED" }), 0)
    ).toBe(false)
  })

  it("stops on an answer the API gave under any other status", () => {
    // W2-B66-4's REFUND_REQUESTED maps to no status this portal knows, so
    // `status` is the unsettled bucket "pending" — asking again forever
    // about a payment whose refund has been asked for is what the API's own
    // status is carried to prevent.
    for (const apiStatus of ["REFUND_REQUESTED", "REFUNDED", "SOMETHING_NEW"]) {
      expect(verifyRefetchInterval(state({ apiStatus }), 0)).toBe(false)
    }
  })

  it("does not poll before an answer", () => {
    expect(verifyRefetchInterval(state(undefined), 0)).toBe(false)
    expect(verifyRefetchInterval(state(undefined, "pending"), 0)).toBe(false)
    expect(verifyRefetchInterval(state(undefined, "error"), 0)).toBe(false)
  })

  it("keeps asking when a poll fails but the pending answer still stands", () => {
    // react-query keeps `data` and turns `status` to "error" when a
    // BACKGROUND fetch fails, so a token refresh or a mobile blip would
    // otherwise stop the page dead — with the band still up promising the
    // payer it updates itself, and no refetch on focus to rescue it.
    expect(verifyRefetchInterval(state({}, "error"), 0)).toBe(VERIFY_POLL_MS)
    // A failed poll does not restart the cadence either.
    expect(
      verifyRefetchInterval(state({}, "error"), VERIFY_POLL_SLOW_AFTER_MS)
    ).toBe(VERIFY_POLL_SLOW_MS)
    // But a settled answer is still settled, however the last poll went.
    expect(verifyRefetchInterval(state({ held: true }, "error"), 0)).toBe(false)
  })

  it("backs off after ten minutes rather than giving up", () => {
    vi.useFakeTimers()
    try {
      const startedAt = Date.now()
      const now = () => verifyRefetchInterval(state({}), Date.now() - startedAt)

      expect(now()).toBe(VERIFY_POLL_MS)
      vi.advanceTimersByTime(VERIFY_POLL_SLOW_AFTER_MS - 1)
      expect(now()).toBe(VERIFY_POLL_MS)
      vi.advanceTimersByTime(1)
      expect(now()).toBe(VERIFY_POLL_SLOW_MS)
      vi.advanceTimersByTime(60 * 60 * 1000)
      // Still asking an hour later: the copy promises the page updates itself.
      expect(now()).toBe(VERIFY_POLL_SLOW_MS)
    } finally {
      vi.useRealTimers()
    }
    expect(VERIFY_POLL_SLOW_AFTER_MS).toBe(10 * 60 * 1000)
    expect(VERIFY_POLL_SLOW_MS).toBe(60_000)
  })
})

/**
 * What the two payer surfaces render, read from their source: this suite is
 * pure-logic only (vitest.config.ts), so the copy is pinned where it is
 * written rather than by rendering it.
 */
describe("the admission verify page", () => {
  const ADMISSION_DIR = path.resolve(process.cwd(), "src", "app", "(admission)")
  const page = readFileSync(
    path.join(ADMISSION_DIR, "(routes)", "verify-payments", "page.tsx"),
    "utf8"
  )
  const view = readFileSync(
    path.join(ADMISSION_DIR, "components", "PaymentVerificationView.tsx"),
    "utf8"
  )

  it("titles itself from the answer, never with the struck generic title", () => {
    expect(page).toContain("title={verifyTitle(data)}")
    expect(page).not.toContain('title="Payment Verification"')
    expect(page.match(/Payment Verification/g)).toBeNull()
    // The missing-reference state no longer borrows the generic title:
    // bundle 67 ruling 10 (README:1476-1480) gives it one of its own, and
    // the fallback constant is now reached only from verifyTitle().
    expect(page).not.toContain("VERIFY_FALLBACK_TITLE")
    expect(page).toContain("title={VERIFY_NO_REFERENCE_TITLE}")
  })

  it("answers a pending payment with the band and a gateway-ref row, never a bare title", () => {
    expect(view).toContain("PAYMENT_PENDING_LINE")
    expect(view).toContain("data.gatewayReference ?? data.reference")
    // The band is the app's shipped pending treatment (D-36(3)).
    expect(view).toContain("bg-yellow-100")
    expect(view).toContain("text-yellow-600")
    // A tenant-scoped reference is longer than the drawn sample, so the row
    // wraps rather than overflowing the card.
    expect(view).toContain('className="font-mono break-all"')
  })

  it("gives a held payment its own copy, naming our reference", () => {
    expect(view).toContain("heldPayerLine(data.ourReference)")
  })

  it("shows the failure state only where there is no answer to show", () => {
    // A background poll that fails leaves the pending answer in `data` and
    // the query in "error": the destructive "Verification failed. Please
    // try again." plus a retry button over a payment that is in flight is
    // the paying-twice the band exists to prevent.
    expect(view).toMatch(/!isLoading\s*&&\s*error\s*&&\s*data === undefined/)
    // And the answered branch does not stand down for that error.
    expect(view).toMatch(
      /!isLoading\s*&&\s*data !== undefined\s*&&\s*!data\.success/
    )
    expect(view).not.toMatch(/!isLoading\s*&&\s*!error/)
  })

  it("promises a confirmation only for an answer it is true of", () => {
    // The band's sentence says the payer need not pay again and the page
    // updates itself. That is true of a hold and of a payment the API still
    // calls PENDING; it is not true of a refund that has been asked for.
    expect(view).toContain("data.held ||")
    expect(view).toContain("data.apiStatus === VERIFY_API_PENDING")
  })

  it("polls from one rule, and never in a hidden tab", () => {
    const hooks = readFileSync(
      path.join(ADMISSION_DIR, "hooks", "useAdmissionQueries.ts"),
      "utf8"
    )

    expect(hooks).toMatch(/verifyRefetchInterval\(\s*query\.state,/)
    expect(hooks).toContain("refetchIntervalInBackground: false")
    // staleTime: Infinity would freeze the page the copy promises updates.
    expect(hooks).not.toContain("staleTime: Infinity")
  })
})

/**
 * D-36(1): bundle 66's held copy applies to the student fees callback panel
 * too. Its pending line ("your balance will update shortly") is not true of a
 * held payment, and that is the bare "pending" the ruling forbids.
 */
describe("the student fees callback panel", () => {
  const panel = readFileSync(
    path.resolve(
      process.cwd(),
      "src",
      "modules",
      "fee-management",
      "components",
      "student",
      "payment-status-panel.tsx"
    ),
    "utf8"
  )

  it("shows a held payment the ruled copy instead of the pending line", () => {
    expect(panel).toContain('outcome === "held"')
    expect(panel).toContain("heldPayerLine(verify.data.reference ?? reference)")
  })

  it("still tells a genuinely pending payment what it always did", () => {
    // The panel does not poll, so the verify page's "this page updates
    // itself" would be false here; only the held copy is shared.
    expect(panel).toContain(
      "Your payment was received but is still being processed."
    )
    expect(panel).not.toContain("this page updates itself")
  })
})

/**
 * Both payer sentences are written once (payment-outcome.ts) so the two
 * surfaces cannot drift apart, and both are verbatim.
 */
describe("the bundle 66 payer copy", () => {
  it("is the ruling's pending sentence, word for word", () => {
    expect(PAYMENT_PENDING_LINE).toBe(
      "Payment received — being confirmed. This usually takes a few minutes. You don't need to pay again; this page updates itself."
    )
  })

  it("is the ruling's held sentence, word for word", () => {
    expect(heldPayerLine("PAY-88412")).toBe(
      "We received a payment but the amount doesn't match this fee. Nobody loses money: your registry has it for review and you'll hear back — reference PAY-88412."
    )
  })
})

/**
 * What the tuition section shows and asks the API to charge
 * (TuitionPaymentSection.tsx). The fee list names the tuition fee by
 * Laravel's Str::slug of its name and sends its amount as a decimal string,
 * with whether it allows installments.
 */
const tuition = (fee: Partial<Record<string, unknown>> = {}): FeeItem =>
  ({
    id: "3",
    name: "Tuition Fee",
    slug: "tuition-fee",
    amount: "195000.00",
    currency: "NGN",
    allowInstallments: true,
    ...fee,
  }) as unknown as FeeItem

/** The application and acceptance fees as the same list gives them. */
const admissionFee = (fee: Partial<Record<string, unknown>>): FeeItem =>
  ({
    id: "1",
    name: "Application Fee",
    slug: "application-fee",
    amount: "10000.00",
    currency: "NGN",
    ...fee,
  }) as unknown as FeeItem

const schedule = (...fees: FeeItem[]): FeeSchedule => ({
  session: "2026/2027",
  fees,
})

/**
 * The one fee lookup all three admission payment sections read. The API slugs
 * every fee with Laravel's Str::slug of its name, so the hyphen form is what
 * arrives; the amount arrives as a decimal string.
 */
describe("feeBySlug", () => {
  const fees = schedule(
    admissionFee({}),
    admissionFee({
      id: "2",
      name: "Acceptance Fee",
      slug: "acceptance-fee",
      amount: "30000.00",
    }),
    tuition()
  )

  it("finds the fee by the hyphen slug the API sends", () => {
    expect(feeBySlug(fees, "application-fee")).toMatchObject({
      name: "Application Fee",
    })
    expect(feeBySlug(fees, "acceptance-fee")).toMatchObject({
      name: "Acceptance Fee",
    })
    expect(feeBySlug(fees, "tuition-fee")).toMatchObject({
      name: "Tuition Fee",
    })
  })

  it("reads the decimal-string amount as a number, so it renders as money", () => {
    const fee = feeBySlug(fees, "application-fee")

    expect(fee?.amount).toBe(10000)
    expect(typeof fee?.amount).toBe("number")
    // What FeeInfoCard prints: never the raw "10000.00".
    expect(fee?.amount.toLocaleString()).toBe("10,000")
  })

  it("keeps the rest of the fee as listed", () => {
    expect(feeBySlug(fees, "tuition-fee")).toMatchObject({
      slug: "tuition-fee",
      currency: "NGN",
      allowInstallments: true,
    })
  })

  it("reads the spec's underscore slug as the same fee", () => {
    expect(
      feeBySlug(
        schedule(admissionFee({ slug: "application_fee" })),
        "application-fee"
      )
    ).toMatchObject({ amount: 10000 })
  })

  it("has no fee where the institution lists none, and none stands in", () => {
    expect(feeBySlug(schedule(), "application-fee")).toBeNull()
    expect(feeBySlug(fees, "acceptance-fee")).not.toBeNull()
    expect(
      feeBySlug(
        schedule(admissionFee({ slug: "acceptance-fee" })),
        "application-fee"
      )
    ).toBeNull()
  })

  it("has no fee where the listed amount cannot be read", () => {
    expect(
      feeBySlug(schedule(admissionFee({ amount: "TBC" })), "application-fee")
    ).toBeNull()
  })

  /*
   * THE THREE EMPTY AMOUNTS, AND WHY "TBC" ABOVE WAS NOT ENOUGH.
   *
   * "TBC" casts to NaN, so the old `Number()`-then-`isFinite` guard caught it
   * and this suite went green on the one case that was never going to arrive.
   * What arrives is NULL: `fee_types.amount` is nullable for a fee whose price
   * a rule decides, and the API sends null for it deliberately rather than
   * "0.00" because "'0.00' reads perfectly well and is a lie".
   *
   * `Number(null)` is 0 and `Number("")` is 0, and 0 is finite — so both slid
   * past the guard as a PRICE. The acceptance section renders the result with
   * `naira(fee?.amount ?? null)`, which answers "—" only on a strict null, so
   * ₦0 reached the screen and the button read "Pay ₦0 Now". An applicant was
   * told an unpriced fee was free, which is the exact lie both this file's
   * docblock and the API's claimed to prevent.
   *
   * Reachable from production, not just from a fixture: the backend's own
   * `test_a_fee_whose_price_a_rule_decides_is_served_as_null_and_not_as_free`
   * asserts the API sends null for it.
   */
  it.each([
    ["null — a fee priced by a rule", null],
    ["undefined — the key absent from the row", undefined],
    ["a blank string", "   "],
  ])("has no fee where the amount is %s", (_label, amount) => {
    expect(
      feeBySlug(
        schedule(admissionFee({ amount } as Partial<FeeItem>)),
        "application-fee"
      )
    ).toBeNull()
  })

  it("still prices a fee a school really has set to zero", () => {
    /*
     * THE OTHER HALF, and the reason the guard tests the VALUE rather than
     * just rejecting falsy ones. A fee a school has deliberately set to 0.00
     * IS free, arrives as the string "0.00" rather than as null, and must
     * render ₦0. Dropping it would replace one wrong answer with another: the
     * section would show "—" for a fee that costs nothing, and the applicant
     * would be left looking for a figure.
     */
    const fee = feeBySlug(
      schedule(admissionFee({ amount: "0.00" })),
      "application-fee"
    )

    expect(fee).not.toBeNull()
    expect(fee?.amount).toBe(0)
  })
})

describe("tuitionTerms", () => {
  it("reads the tuition fee the API lists, its amount as a number", () => {
    const terms = tuitionTerms(schedule(tuition()), 0)

    expect(terms).toMatchObject({
      total: 195000,
      remaining: 195000,
      minimum: 97500,
      partlyPaid: false,
      allowInstallments: true,
    })
    expect(terms.fee).toMatchObject({ name: "Tuition Fee", amount: 195000 })
  })

  it("reads the configured amount, whatever it is", () => {
    const terms = tuitionTerms(schedule(tuition({ amount: "250000.50" })), 0)

    // Half to the kobo, exactly as PaymentService::requireHalfOrTheBalance
    // rounds it up on minor units. Rounded up in naira this stated ₦125,001
    // and sent ₦125,001 — more than the server would have taken, from a rule
    // that was no longer the server's arithmetic.
    expect(terms).toMatchObject({ total: 250000.5, minimum: 125000.25 })
  })

  it("takes installments only from the fee", () => {
    expect(
      tuitionTerms(schedule(tuition({ allowInstallments: false })), 0)
        .allowInstallments
    ).toBe(false)
    expect(
      tuitionTerms(schedule(tuition({ allowInstallments: undefined })), 0)
        .allowInstallments
    ).toBe(false)
  })

  it("puts no amount in for a tuition fee the institution has not listed", () => {
    const terms = tuitionTerms(schedule(), 0)

    expect(terms).toEqual({
      fee: null,
      total: null,
      paid: 0,
      remaining: null,
      minimum: null,
      partlyPaid: false,
      allowInstallments: false,
    })
  })

  it("knows a part-paid tuition by what is left", () => {
    expect(tuitionTerms(schedule(tuition()), 100000)).toMatchObject({
      remaining: 95000,
      partlyPaid: true,
    })
    expect(tuitionTerms(schedule(tuition()), 195000).partlyPaid).toBe(false)
  })
})

describe("tuitionCheckout", () => {
  const installments = tuitionTerms(schedule(tuition()), 0)
  const whole = tuitionTerms(schedule(tuition({ allowInstallments: false })), 0)
  afterEach(() => vi.unstubAllGlobals())

  it("sends the chosen installment where the fee allows installments", async () => {
    vi.stubGlobal("window", { location: { origin: "https://unilag.qhub.ng" } })
    post.mockReset()
    post.mockResolvedValue({ success: true, reference: "r", gateway_url: "u" })

    const half = tuitionCheckout(installments, "half", 0)
    expect(half).toEqual({
      plan: "half",
      shown: 97500,
      amount: 97500,
      valid: true,
    })

    await admissionService.initiateTuitionPayment(half.amount)
    expect(post).toHaveBeenCalledWith(
      "/fees/payments/tuition/initiate",
      { method: "GATEWAY", amount: 97500, callbackUrl: CALLBACK },
      AUTH
    )
  })

  it("sends a custom amount from half the fee up to the balance", () => {
    expect(tuitionCheckout(installments, "custom", 120000)).toEqual({
      plan: "custom",
      shown: 120000,
      amount: 120000,
      valid: true,
    })
    expect(tuitionCheckout(installments, "custom", 97499).valid).toBe(false)
    expect(tuitionCheckout(installments, "custom", 195001).valid).toBe(false)
  })

  it("the full plan sends no amount and shows the whole fee", () => {
    expect(tuitionCheckout(installments, "full", 0)).toEqual({
      plan: "full",
      shown: 195000,
      amount: undefined,
      valid: true,
    })
  })

  it("never sends half or custom where the fee does not allow installments", () => {
    for (const selected of ["half", "custom"] as const) {
      expect(tuitionCheckout(whole, selected, 120000)).toEqual({
        plan: "full",
        shown: 195000,
        amount: undefined,
        valid: true,
      })
    }
  })

  it("lets a part-paid payer pay a balance smaller than half the fee", () => {
    const terms = tuitionTerms(schedule(tuition()), 100000)

    expect(tuitionCheckout(terms, "half", 0)).toEqual({
      plan: "full",
      shown: 95000,
      amount: undefined,
      valid: true,
    })
  })

  it("leaves an unlisted fee to the API, with no amount shown or sent", () => {
    expect(tuitionCheckout(tuitionTerms(schedule(), 0), "half", 0)).toEqual({
      plan: "full",
      shown: null,
      amount: undefined,
      valid: true,
    })
  })
})

describe("an admission checkout the API refuses", () => {
  // As apiClient rejects: an ApiClientError carrying the body.
  const refusal = (status: number, code: string, message: string) =>
    Object.assign(new Error(message), {
      name: "ApiClientError",
      status,
      data: { message, error: { code } },
    })

  it("gives FEE_NOT_CONFIGURED the ruled payer line", () => {
    // Bundle 67 ruling 12 (README:1484-1485) overturns D-35: an unset fee is
    // not a failure the payer can retry out of, and the line says so.
    expect(
      initiateFailureLine(
        refusal(
          422,
          "FEE_NOT_CONFIGURED",
          "This fee has not been set up by your institution."
        )
      )
    ).toBe(
      "This fee isn't set up for your programme yet — your registry has been told. Nothing was charged."
    )
  })

  it("never shows the payer the API's own words", () => {
    expect(
      initiateFailureLine(
        refusal(
          422,
          "FEE_NOT_CONFIGURED",
          "This fee has not been set up by your institution."
        )
      )
    ).not.toContain("your institution")
  })

  it("keeps the shipped line for every other refusal", () => {
    const generic = "Failed to initiate payment. Please try again."

    expect(
      initiateFailureLine(
        refusal(409, "PAYMENT_HELD", "A payment on this fee is under review.")
      )
    ).toBe(generic)
    expect(
      initiateFailureLine(
        refusal(422, "INVALID_AMOUNT", "The amount is out of range.")
      )
    ).toBe(generic)
    // No envelope at all — a 500, or the network.
    expect(initiateFailureLine(new Error("Network Error"))).toBe(generic)
    expect(initiateFailureLine(undefined)).toBe(generic)
  })
})

/**
 * The payer's own tuition invoice decides, where the API sends it. The
 * admission fee list is scoped to neither their session nor their programme,
 * while the invoice is raised against the fee type whose session matches them
 * (PaymentService::createInvoiceForFeeType), so a fee-list lookup can price a
 * fee they are not being charged for.
 */
describe("tuitionTerms against the payer's own invoice", () => {
  // A second active Tuition Fee is what the fee list happens to answer with.
  // Its id is the listed fee's (tuition() ids it "3"), so the invoice's own
  // fee type id below says which of the two the payer is charged against.
  const listedElsewhere = schedule(
    tuition({ amount: "300000.00", description: "Full-year tuition, 2025/26" })
  )
  const invoiceTerms = (
    fields: Partial<TuitionInvoiceTerms> = {}
  ): TuitionInvoiceTerms => ({
    amount_minor: 19_500_000,
    amount_paid_minor: 0,
    allowInstallments: true,
    fee_type_id: 3,
    ...fields,
  })

  it("prices the invoice, not whatever the fee list answered first", () => {
    const terms = tuitionTerms(listedElsewhere, 0, invoiceTerms())

    expect(terms.total).toBe(195000)
    expect(terms.remaining).toBe(195000)
    expect(terms.minimum).toBe(97500)
    expect(terms.fee?.amount).toBe(195000)
  })

  it("prices it to the kobo, the way the API refuses an amount", () => {
    // ₦195,000.01 is half ₦390,000.02 to the kobo; half rounded up in naira
    // would have stated and sent ₦195,001, which is not the server's rule.
    const terms = tuitionTerms(
      listedElsewhere,
      0,
      invoiceTerms({ amount_minor: 39_000_002 })
    )

    expect(terms.total).toBe(390000.02)
    expect(terms.minimum).toBe(195000.01)
  })

  it("keeps the listed description only where it is the same fee", () => {
    // FeeInfoCard prints name, description and amount together. With two
    // active Tuition Fees the listed one's description would sit above the
    // other one's price, describing a fee the payer is not being charged
    // for; nothing stands in for it. (The NAME is provably the same string:
    // both sides select on the exact name "Tuition Fee".)
    const sameFee = tuitionTerms(listedElsewhere, 0, invoiceTerms())
    const otherFee = tuitionTerms(
      listedElsewhere,
      0,
      invoiceTerms({ fee_type_id: 47 })
    )

    expect(sameFee.fee?.description).toBe("Full-year tuition, 2025/26")
    expect(otherFee.fee?.description).toBeUndefined()
    expect(otherFee.fee?.name).toBe("Tuition Fee")
    expect(otherFee.fee?.amount).toBe(195000)
    // An invoice that names no fee type says nothing either way.
    expect(
      tuitionTerms(listedElsewhere, 0, invoiceTerms({ fee_type_id: null })).fee
        ?.description
    ).toBe("Full-year tuition, 2025/26")
  })

  it("takes what is paid off the invoice too", () => {
    const terms = tuitionTerms(
      listedElsewhere,
      0,
      invoiceTerms({ amount_paid_minor: 10_000_000 })
    )

    expect(terms).toMatchObject({
      paid: 100000,
      remaining: 95000,
      partlyPaid: true,
    })
    // Part-paid: the whole balance, never half the fee.
    expect(tuitionCheckout(terms, "half", 0)).toMatchObject({
      plan: "full",
      shown: 95000,
      amount: undefined,
    })
  })

  it("offers parts only where the invoice's own fee allows them", () => {
    const listed = schedule(tuition({ allowInstallments: true }))

    expect(
      tuitionTerms(listed, 0, invoiceTerms({ allowInstallments: false }))
        .allowInstallments
    ).toBe(false)
    expect(
      tuitionTerms(
        schedule(tuition({ allowInstallments: false })),
        0,
        invoiceTerms({ allowInstallments: true })
      ).allowInstallments
    ).toBe(true)
  })

  it("falls back to the fee list where the payer holds no invoice yet", () => {
    expect(tuitionTerms(schedule(tuition()), 0, null)).toMatchObject({
      total: 195000,
      paid: 0,
      allowInstallments: true,
    })
    expect(tuitionTerms(schedule(tuition()), 0)).toMatchObject({
      total: 195000,
    })
  })

  it("is what the tuition section reads", () => {
    const section = readFileSync(
      path.resolve(
        process.cwd(),
        "src",
        "app",
        "(admission)",
        "components",
        "TuitionPaymentSection.tsx"
      ),
      "utf8"
    )

    expect(section).toContain("student.tuition_terms")
  })
})

describe("the tuition section", () => {
  const ADMISSION = path.resolve(process.cwd(), "src", "app", "(admission)")
  const section = readFileSync(
    path.join(ADMISSION, "components", "TuitionPaymentSection.tsx"),
    "utf8"
  )

  function sources(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) return sources(full)
      return /\.(ts|tsx)$/.test(entry.name) && !entry.name.includes(".test.")
        ? [full]
        : []
    })
  }

  it("prices nothing itself", () => {
    expect(section).not.toMatch(/195_?000/)
  })

  it("imports no fee-amount constant anywhere in the admission section", () => {
    for (const file of sources(ADMISSION)) {
      const source = readFileSync(file, "utf8")
      expect(source, file).not.toMatch(/_FEE_AMOUNT\b/)
      expect(source, file).not.toMatch(/payment_\w+_fee\b/)
    }
  })

  it("sends the plan in force and shows the shipped line on a refusal", () => {
    expect(section).toContain("initPayment.mutateAsync(checkout.amount)")
    expect(section).toContain("toast.error(initiateFailureLine(error))")
    expect(section).toContain(
      '.filter((plan) => plan.id === "full" || terms.allowInstallments)'
    )
  })
})

/**
 * Ruling 12 is not tuition-scoped. Every admission initiate — application,
 * acceptance and tuition — goes through one backend wrapper, and that wrapper
 * is the only caller of the refusal (PaymentService::initiateForFeeType(),
 * qhub_backend_api app/Modules/Fee/Services/PaymentService.php:584 →
 * feeNotConfigured() at :648, `'error' => ['code' => 'FEE_NOT_CONFIGURED']`,
 * 422). So a payer whose institution never set the acceptance or application
 * fee up must be told the same thing as one on tuition — and never invited to
 * retry something retrying cannot fix.
 */
describe("every admission checkout reads the same refusal line", () => {
  const COMPONENTS = path.resolve(
    process.cwd(),
    "src",
    "app",
    "(admission)",
    "components"
  )

  const sectionsThatInitiate = [
    "ApplicationPaymentSection.tsx",
    "AcceptanceFeeSection.tsx",
    "TuitionPaymentSection.tsx",
  ]

  it.each(sectionsThatInitiate)("%s passes the refusal to the line", (file) => {
    const source = readFileSync(path.join(COMPONENTS, file), "utf8")

    expect(source, file).toContain("} catch (error) {")
    expect(source, file).toContain("toast.error(initiateFailureLine(error))")
    expect(source, file).toContain("initiateFailureLine")
  })

  it.each(sectionsThatInitiate)("%s discards no refusal", (file) => {
    const source = readFileSync(path.join(COMPONENTS, file), "utf8")

    // `} catch {` throws the error away before any code can be read, which is
    // what left two of the three sections on the generic line.
    expect(source, file).not.toMatch(/\}\s*catch\s*\{/)
  })

  it.each(sectionsThatInitiate)(
    "%s writes no refusal line of its own",
    (file) => {
      const source = readFileSync(path.join(COMPONENTS, file), "utf8")

      expect(source, file).not.toContain(
        'toast.error("Failed to initiate payment. Please try again.")'
      )
    }
  )
})

/**
 * GET /admission/student answers in a data envelope
 * (AdmissionController::studentAggregate), and apiClient does not unwrap it.
 * Read straight, every payment status and tuition_amount_paid the sections
 * and the step derivation depend on would be undefined.
 */
describe("admissionService.fetchStudentAdmission", () => {
  const payer = (fields: Partial<AdmissionStudent> = {}): AdmissionStudent =>
    ({
      id: "41",
      name: "Adaeze Nwosu",
      email: "adaeze@students.unilag.edu.ng",
      department: "Computer Science",
      faculty: "Science",
      application_payment_status: "paid",
      application_status: "submitted",
      admission_status: "accepted",
      acceptance_payment_status: "paid",
      tuition_payment_status: "partial",
      tuition_amount_paid: 100000,
      has_applied: true,
      is_admitted: true,
      session: "2026/2027",
      offer_expiry_date: null,
      ...fields,
    }) as AdmissionStudent

  beforeEach(() => get.mockReset())

  it("reads the student through the API's data envelope", async () => {
    const student = payer()
    get.mockResolvedValue({ data: student })

    const read = await admissionService.fetchStudentAdmission()

    expect(read).toEqual(student)
    expect(read).not.toHaveProperty("data")
    expect(read.tuition_payment_status).toBe("partial")
    expect(get).toHaveBeenCalledWith("/admission/student", AUTH)
  })

  it("gives the tuition section a part-paid payer, not an undefined one", async () => {
    get.mockResolvedValue({ data: payer({ tuition_amount_paid: 100000 }) })

    const read = await admissionService.fetchStudentAdmission()
    const terms = tuitionTerms(schedule(tuition()), read.tuition_amount_paid)

    expect(read.tuition_amount_paid).toBe(100000)
    expect(terms).toMatchObject({
      paid: 100000,
      remaining: 95000,
      partlyPaid: true,
    })
    // The whole balance, not half the fee: a part-paid payer pays what is left.
    expect(tuitionCheckout(terms, "half", 0)).toMatchObject({
      plan: "full",
      shown: 95000,
      amount: undefined,
    })
  })
})

/**
 * The application and acceptance sections read the same fee list, by the
 * slugs the API sends, and price nothing themselves.
 */
describe("the application and acceptance fee sections", () => {
  const COMPONENTS = path.resolve(
    process.cwd(),
    "src",
    "app",
    "(admission)",
    "components"
  )
  const read = (name: string) =>
    readFileSync(path.join(COMPONENTS, name), "utf8")
  const application = read("ApplicationPaymentSection.tsx")
  const acceptance = read("AcceptanceFeeSection.tsx")

  it("looks each fee up by the hyphen slug, through the one lookup", () => {
    expect(application).toContain('feeBySlug(fees, "application-fee")')
    expect(acceptance).toContain('feeBySlug(fees, "acceptance-fee")')
    for (const source of [application, acceptance]) {
      expect(source).not.toMatch(/_fee"/)
    }
  })

  it("prices nothing itself: no fallback figure is left", () => {
    expect(application).not.toContain('"10,000"')
    expect(acceptance).not.toContain('"30,000"')
    for (const source of [application, acceptance]) {
      expect(source).not.toMatch(/\d{1,3},\d{3}/)
    }
  })

  it("shows '—' where the institution lists no such fee", () => {
    for (const source of [application, acceptance]) {
      expect(source).toContain('amount === null ? "—"')
    }
  })

  it("passes the numeric-amount copy of the fee to FeeInfoCard", () => {
    expect(application).toContain("FeeInfoCard fee={appFee}")
    expect(acceptance).toContain("FeeInfoCard fee={accFee}")
  })
})
