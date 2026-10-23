import { describe, expect, it, vi } from "vitest"

import {
  PAY_METHODS,
  payRefusalSaid,
  payRegistration,
} from "@/modules/registration-form/public/pay-client"

const BASE = "https://kasu.qhub.test/api/v1"

const ok = (data: unknown) =>
  vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({ data }),
  }) as unknown as typeof fetch

const refused = (code: string, status = 422) =>
  vi.fn().mockResolvedValue({
    ok: false,
    status,
    json: async () => ({ error: { code } }),
  }) as unknown as typeof fetch

const started = {
  paymentId: 41,
  referenceNumber: "PAY-2026-000041",
  checkoutUrl: "https://gateway.test/checkout/abc",
  status: "PENDING",
  amount: "7500.00",
  currency: "NGN",
}

const body = {
  reference: "REG-KASU-00001",
  token: "a-capability-the-submit-response-handed-back",
  invoiceNumber: "INV-0001",
  method: "GATEWAY" as const,
}

describe("opening a checkout", () => {
  it("reads back the payment and where to send the payer", async () => {
    const outcome = await payRegistration(BASE, "kasu", body, ok(started))

    expect(outcome).toEqual({
      ok: true,
      paymentId: 41,
      referenceNumber: "PAY-2026-000041",
      checkoutUrl: "https://gateway.test/checkout/abc",
      amount: "7500.00",
      currency: "NGN",
    })
  })

  it("posts the token in the body and never in the address", async () => {
    const fetcher = ok(started)

    await payRegistration(BASE, "kasu", body, fetcher)

    const [url, init] = (fetcher as unknown as ReturnType<typeof vi.fn>).mock
      .calls[0]

    expect(url).toBe(`${BASE}/registration-form/kasu/pay`)

    // THE SECRET IS NOT IN THE URL. A URL lands in browser history, in access
    // logs and in every proxy between here and the server.
    expect(url).not.toContain(body.token)

    const sent = JSON.parse(String(init.body))

    expect(sent.token).toBe(body.token)
    expect(sent.reference).toBe(body.reference)
    expect(sent.invoiceNumber).toBe(body.invoiceNumber)
    expect(sent.method).toBe("GATEWAY")
  })

  it("sends no amount and no invoice id at all", async () => {
    const fetcher = ok(started)

    await payRegistration(BASE, "kasu", body, fetcher)

    const sent = JSON.parse(
      String(
        (fetcher as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1].body
      )
    )

    // THE SERVER CHOOSES BOTH. An amount from this side is a number the
    // server would be trusting for no reason, and an allow_installments fee
    // would take a ₦1 payment against a ₦7,500 registration.
    expect(sent).not.toHaveProperty("amount")
    expect(sent).not.toHaveProperty("invoiceId")
    expect(Object.keys(sent).sort()).toEqual([
      "invoiceNumber",
      "method",
      "reference",
      "token",
    ])
  })

  it("omits the callback unless one was given", async () => {
    const without = ok(started)
    await payRegistration(BASE, "kasu", body, without)

    expect(
      JSON.parse(
        String(
          (without as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1].body
        )
      )
    ).not.toHaveProperty("callbackUrl")

    const with_ = ok(started)
    await payRegistration(
      BASE,
      "kasu",
      { ...body, callbackUrl: "https://kasu.test/done" },
      with_
    )

    expect(
      JSON.parse(
        String(
          (with_ as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1].body
        )
      ).callbackUrl
    ).toBe("https://kasu.test/done")
  })

  it("escapes a slug rather than pasting it into the address", async () => {
    const fetcher = ok(started)

    await payRegistration(BASE, "fed poly/ng", body, fetcher)

    expect(
      (fetcher as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0]
    ).toBe(`${BASE}/registration-form/fed%20poly%2Fng/pay`)
  })

  it("has no checkout to go to for a method that opens none", async () => {
    const outcome = await payRegistration(
      BASE,
      "kasu",
      { ...body, method: "BANK_TRANSFER" },
      ok({ ...started, checkoutUrl: null })
    )

    expect(outcome.ok).toBe(true)
    expect(outcome.ok && outcome.checkoutUrl).toBeNull()
  })

  it("treats an empty checkout url as none, not as somewhere to go", async () => {
    // A caller that sent a student to "" would reload the page they are on and
    // look like a payment that did nothing.
    const outcome = await payRegistration(
      BASE,
      "kasu",
      body,
      ok({ ...started, checkoutUrl: "" })
    )

    expect(outcome.ok && outcome.checkoutUrl).toBeNull()
  })
})

describe("when it does not start", () => {
  it("carries the typed code, and says the same sentence either way", async () => {
    for (const code of ["PAY_NOT_ALLOWED", "NOTHING_TO_PAY"]) {
      const outcome = await payRegistration(BASE, "kasu", body, refused(code))

      expect(outcome).toEqual({
        ok: false,
        kind: "refused",
        code,
        said: payRefusalSaid(),
      })
    }
  })

  it("says nothing was taken, which is true of every refusal here", () => {
    // The canvas draws no failure state at all — its whole payment is a
    // setTimeout — so this is B94 §4's catch-all shape and claims no more
    // than it knows. The specific sentences are open with Design.
    expect(payRefusalSaid()).toContain("Nothing has been taken")
  })

  it("is unreachable when the body carries no typed code", async () => {
    // A 429 from the throttle and a 500 both answer without one, and neither
    // is something to tell a student in the words of a rule.
    const outcome = await payRegistration(
      BASE,
      "kasu",
      body,
      vi.fn().mockResolvedValue({
        ok: false,
        status: 429,
        json: async () => ({ message: "Too Many Attempts." }),
      }) as unknown as typeof fetch
    )

    expect(outcome).toEqual({
      ok: false,
      kind: "unreachable",
      said: payRefusalSaid(),
    })
  })

  it("is unreachable when the network is", async () => {
    const outcome = await payRegistration(
      BASE,
      "kasu",
      body,
      vi.fn().mockRejectedValue(new Error("offline")) as unknown as typeof fetch
    )

    expect(outcome.ok).toBe(false)
    expect(outcome.ok === false && outcome.kind).toBe("unreachable")
  })

  it("is unreachable when a 200 carries no payment", async () => {
    // A payment this client cannot read is not one it may tell a student has
    // started: paymentId is what a later verify is asked about.
    for (const data of [null, {}, { paymentId: "41" }]) {
      const outcome = await payRegistration(BASE, "kasu", body, ok(data))

      expect(outcome.ok).toBe(false)
      expect(outcome.ok === false && outcome.kind).toBe("unreachable")
    }
  })
})

describe("the methods the canvas offers", () => {
  it("is the three chips, and Card is the gateway", () => {
    expect(PAY_METHODS).toEqual([
      { label: "Card", method: "GATEWAY" },
      { label: "Bank transfer", method: "BANK_TRANSFER" },
      { label: "USSD", method: "USSD" },
    ])
  })
})
