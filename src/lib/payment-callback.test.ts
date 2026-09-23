import { readFileSync } from "node:fs"
import path from "node:path"

import { afterEach, describe, expect, it, vi } from "vitest"

import {
  ADMISSION_CALLBACK_PATH,
  STUDENT_FEES_CALLBACK_PATH,
  browserCallbackUrl,
  callbackReference,
  gatewayCallbackUrl,
  verifyPaymentPath,
} from "@/lib/payment-callback"

/** The query string of a callback address, as the page reads it. */
const query = (search: string) => new URLSearchParams(search)

/**
 * Credo sends the payer back with its own reference as `transRef`
 * (docs.credocentral.com/docs/developers/accept-payments); a link the portal
 * builds carries `reference`. A page that reads only one of them finds no
 * reference on the other's address, and never verifies the payment.
 */
describe("callbackReference", () => {
  it("reads Credo's transRef", () => {
    expect(callbackReference(query("?transRef=vs_abc123"))).toBe("vs_abc123")
  })

  it("reads our own reference when there is no transRef", () => {
    expect(callbackReference(query("?reference=PAY-2026-000042"))).toBe(
      "PAY-2026-000042"
    )
  })

  it("prefers transRef when both are there", () => {
    expect(
      callbackReference(query("?reference=PAY-2026-000042&transRef=vs_abc123"))
    ).toBe("vs_abc123")
  })

  it("takes a blank parameter for an absent one", () => {
    expect(
      callbackReference(query("?transRef=&reference=PAY-2026-000042"))
    ).toBe("PAY-2026-000042")
    expect(
      callbackReference(query("?transRef=%20%20&reference=PAY-2026-000042"))
    ).toBe("PAY-2026-000042")
    expect(callbackReference(query("?transRef=&reference="))).toBeNull()
  })

  it("finds nothing on an address that carries neither", () => {
    expect(callbackReference(query(""))).toBeNull()
    // The amount Credo's callback was once assumed to carry is not a
    // reference, and is not read at all.
    expect(callbackReference(query("?transAmount=10500"))).toBeNull()
  })
})

/**
 * The callbackUrl the initiate calls send, so the gateway returns the payer
 * to the institution's own portal, on the page that verifies the payment.
 */
describe("gatewayCallbackUrl", () => {
  it("names the page on this portal's origin", () => {
    expect(
      gatewayCallbackUrl("https://unilag.qhub.ng", STUDENT_FEES_CALLBACK_PATH)
    ).toBe("https://unilag.qhub.ng/student/fees/payment/callback")
    expect(
      gatewayCallbackUrl("https://unilag.qhub.ng", ADMISSION_CALLBACK_PATH)
    ).toBe("https://unilag.qhub.ng/verify-payments")
  })

  it("keeps a local origin's scheme and port", () => {
    expect(
      gatewayCallbackUrl("http://localhost:3030", ADMISSION_CALLBACK_PATH)
    ).toBe("http://localhost:3030/verify-payments")
  })

  it("names nothing without a web origin, so the gateway's default applies", () => {
    expect(gatewayCallbackUrl(undefined, ADMISSION_CALLBACK_PATH)).toBe(
      undefined
    )
    expect(gatewayCallbackUrl(null, ADMISSION_CALLBACK_PATH)).toBe(undefined)
    expect(gatewayCallbackUrl("", ADMISSION_CALLBACK_PATH)).toBe(undefined)
    // An opaque origin (a sandboxed frame, a file:// page) reads "null".
    expect(gatewayCallbackUrl("null", ADMISSION_CALLBACK_PATH)).toBe(undefined)
    expect(gatewayCallbackUrl("file://", ADMISSION_CALLBACK_PATH)).toBe(
      undefined
    )
    // Not an origin: it carries a path already.
    expect(
      gatewayCallbackUrl("https://unilag.qhub.ng/x", ADMISSION_CALLBACK_PATH)
    ).toBe(undefined)
  })
})

describe("browserCallbackUrl", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("names the page on the origin the browser is on", () => {
    vi.stubGlobal("window", { location: { origin: "https://lbs.qhub.ng" } })

    expect(browserCallbackUrl(STUDENT_FEES_CALLBACK_PATH)).toBe(
      "https://lbs.qhub.ng/student/fees/payment/callback"
    )
  })

  it("names nothing on the server, where there is no window", () => {
    expect(browserCallbackUrl(STUDENT_FEES_CALLBACK_PATH)).toBe(undefined)
  })
})

describe("verifyPaymentPath", () => {
  it("leaves either kind of reference as it is", () => {
    expect(verifyPaymentPath("PAY-2026-000042")).toBe(
      "/fees/payments/verify/PAY-2026-000042"
    )
    expect(verifyPaymentPath("vs_abc123")).toBe(
      "/fees/payments/verify/vs_abc123"
    )
  })

  it("keeps a crafted reference to one path segment", () => {
    // From the address bar: without encoding, the browser resolves the dots
    // and the request goes to POST /fees/invoices/resolve.
    expect(verifyPaymentPath("../../invoices/resolve")).toBe(
      "/fees/payments/verify/..%2F..%2Finvoices%2Fresolve"
    )
    expect(verifyPaymentPath("x?status=success#y")).toBe(
      "/fees/payments/verify/x%3Fstatus%3Dsuccess%23y"
    )
  })
})

/**
 * The two callback pages. This suite has no JSX runner (vitest.config.ts), so
 * nothing renders them; this guards that each still reads its reference from
 * callbackReference(), and that the admission page decides nothing from an
 * amount on the address.
 */
describe("the callback pages", () => {
  /** The source with its comments removed, so only code is scanned. */
  const code = (rel: string) =>
    readFileSync(path.resolve(process.cwd(), "src", rel), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

  it("the student fees callback reads transRef or reference", () => {
    const page = code("app/(dashboard)/student/fees/payment/callback/page.tsx")

    expect(page).toContain(
      "const reference = callbackReference(useSearchParams())"
    )
    expect(page).toContain("<PaymentStatusPanel reference={reference} />")
    expect(page).not.toMatch(/\.get\(\s*"reference"\s*\)/)
  })

  describe("the admission verify-payments page", () => {
    const page = code("app/(admission)/(routes)/verify-payments/page.tsx")

    it("reads transRef or reference", () => {
      expect(page).toContain(
        "const reference = callbackReference(useSearchParams())"
      )
      expect(page).not.toMatch(/\.get\(\s*"(transRef|reference)"\s*\)/)
    })

    it("does not depend on an amount from the callback address", () => {
      expect(page).not.toMatch(/transAmount/)
      expect(page).not.toMatch(/resolvePaymentType/)
      expect(page).not.toMatch(/_FEE_AMOUNT\b/)
      expect(page).not.toMatch(/Unable to determine payment type/)
    })

    it("verifies every admission fee through the one call, on the reference alone", () => {
      expect(page).toContain(
        "const { data, isLoading, error } = useVerifyAdmissionPayment(reference)"
      )
      expect(page).toContain("return <VerifyPayment reference={reference} />")
      expect(page).not.toMatch(/useVerify(Application|AcceptanceFee|Tuition)/)
    })

    it("keeps the words it already had", () => {
      // The generic "Payment Verification" title is struck wherever the
      // answer names a fee (bundle 66 ruling 2): the page titles itself
      // "Verifying: {fee name} — {session}" from what the verify answered.
      // Where there is no reference — and so no fee to name — bundle 67
      // ruling 10 (README:1476-1480) replaces the generic title D-36(2) had
      // left there with "We can't find that payment".
      expect(page).toContain("title={verifyTitle(data)}")
      expect(page).toContain("title={VERIFY_NO_REFERENCE_TITLE}")
      expect(page).not.toContain('title="Payment Verification"')
      expect(page).toContain(
        '"No payment reference found. Please retry your payment."'
      )
      expect(page).toContain('redirectTo="/process-admission"')
    })
  })
})
